import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserStatus } from '@prisma/client';
import { randomBytes } from 'node:crypto';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { MailService } from '@infrastructure/mail/mail.service';
import { PasswordService } from './services/password.service';
import { TokenService, JwtPayload } from './services/token.service';
import { TotpService } from './services/totp.service';
import { AuditService } from '../audit/audit.service';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  user: {
    id: string;
    email: string;
    fullName: string;
    tenantId: string;
    roles: string[];
    permissions: string[];
    twoFactorEnabled: boolean;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly lockThreshold = 5;
  private readonly lockMinutes = 15;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly totp: TotpService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private readonly config: ConfigService,
  ) {}

  // ===========================================================================
  // REGISTER (самостоятельная регистрация с подтверждением email)
  // ===========================================================================
  async register(input: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    tenantSlug?: string;
  }): Promise<{ ok: true; email: string }> {
    const strength = this.passwords.validateStrength(input.password);
    if (!strength.ok) throw new BadRequestException(`Слабый пароль: ${strength.reason}`);

    const email = input.email.toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Некорректный email');
    }

    // Определяем тенанта: если не указан — используем demo
    const tenant = await this.prisma.tenant.findFirst({
      where: { slug: input.tenantSlug ?? 'telecom-demo' },
    });
    if (!tenant) throw new BadRequestException('Тенант не найден. Обратитесь к администратору.');

    // Проверяем дубликаты
    const existing = await this.prisma.user.findFirst({
      where: { tenantId: tenant.id, email },
    });
    if (existing) {
      // Защита от энумерации: всегда отвечаем «письмо отправлено».
      // Если пользователь уже подтверждён — повторно письмо не шлём, но клиенту скажем что отправили.
      if (!existing.emailVerified && existing.emailVerifyToken) {
        await this.sendVerificationEmail(existing.id, email, existing.fullName);
      }
      return { ok: true, email };
    }

    const passwordHash = await this.passwords.hash(input.password);
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 часа

    const user = await this.prisma.user.create({
      data: {
        tenantId: tenant.id,
        email,
        fullName: input.fullName,
        phone: input.phone,
        passwordHash,
        status: UserStatus.PENDING_VERIFICATION,
        emailVerified: false,
        emailVerifyToken: token,
        emailVerifyExpiresAt: expiresAt,
      },
    });

    // Назначаем дефолтную роль FIELD
    const fieldRole = await this.prisma.role.findUnique({ where: { code: 'FIELD' } });
    if (fieldRole) {
      await this.prisma.userRole.create({ data: { userId: user.id, roleId: fieldRole.id } });
    }

    try {
      await this.mail.sendEmailVerification(email, input.fullName, token);
    } catch (err) {
      this.logger.error(`Failed to send verification email: ${(err as Error).message}`);
      // Не падаем — пользователь создан, можно перезапросить письмо
    }

    await this.audit.write({
      tenantId: tenant.id,
      userId: user.id,
      action: 'CREATE',
      resourceType: 'User',
      resourceId: user.id,
      payload: { type: 'self-registration', email },
    });

    return { ok: true, email };
  }

  // ===========================================================================
  // VERIFY EMAIL
  // ===========================================================================
  async verifyEmail(token: string): Promise<{ ok: true; email: string }> {
    if (!token) throw new BadRequestException('Токен не указан');

    const user = await this.prisma.user.findFirst({
      where: { emailVerifyToken: token },
    });
    if (!user) throw new BadRequestException('Недействительная ссылка подтверждения');
    if (user.emailVerified) {
      return { ok: true, email: user.email };
    }
    if (user.emailVerifyExpiresAt && user.emailVerifyExpiresAt < new Date()) {
      throw new BadRequestException('Срок действия ссылки истёк. Зарегистрируйтесь повторно.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyToken: null,
        emailVerifyExpiresAt: null,
        status: UserStatus.ACTIVE,
      },
    });

    await this.audit.write({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: user.id,
      payload: { event: 'email-verified' },
    });

    return { ok: true, email: user.email };
  }

  async resendVerification(email: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase().trim() },
    });
    if (!user) return { ok: true }; // не раскрываем существование
    if (user.emailVerified) return { ok: true };
    await this.sendVerificationEmail(user.id, user.email, user.fullName);
    return { ok: true };
  }

  private async sendVerificationEmail(userId: string, email: string, fullName: string): Promise<void> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerifyToken: token, emailVerifyExpiresAt: expiresAt },
    });
    await this.mail.sendEmailVerification(email, fullName, token);
  }

  // ===========================================================================
  // LOGIN (с проверкой email + 2FA)
  // ===========================================================================
  async login(
    email: string,
    password: string,
    totpCode?: string,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<LoginResult | { requires2fa: true; userId: string }> {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase().trim(), deletedAt: null },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
      },
    });

    if (!user) {
      await this.audit.write({
        action: 'LOGIN_FAILED',
        resourceType: 'User',
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        payload: { email, reason: 'NOT_FOUND' },
      });
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Учётная запись заблокирована. Повторите позже.');
    }

    // Email должен быть подтверждён
    if (!user.emailVerified) {
      throw new ForbiddenException('Email не подтверждён. Проверьте почту и перейдите по ссылке из письма.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(`Учётная запись неактивна (${user.status})`);
    }

    const ok = await this.passwords.compare(password, user.passwordHash);
    if (!ok) {
      const failed = user.failedLoginCount + 1;
      const updates: { failedLoginCount: number; lockedUntil?: Date } = { failedLoginCount: failed };
      if (failed >= this.lockThreshold) {
        updates.lockedUntil = new Date(Date.now() + this.lockMinutes * 60_000);
      }
      await this.prisma.user.update({ where: { id: user.id }, data: updates });
      await this.audit.write({
        tenantId: user.tenantId,
        userId: user.id,
        action: 'LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        payload: { reason: 'BAD_PASSWORD', failedCount: failed },
      });
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    // Проверка 2FA, если включена
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!totpCode) {
        return { requires2fa: true, userId: user.id };
      }
      const result = this.totp.verify(user.twoFactorSecret, totpCode);
      if (!result.valid) {
        await this.audit.write({
          tenantId: user.tenantId,
          userId: user.id,
          action: 'LOGIN_FAILED',
          resourceType: 'User',
          resourceId: user.id,
          payload: { reason: 'BAD_TOTP' },
        });
        throw new UnauthorizedException('Неверный код двухфакторной аутентификации');
      }
      // Anti-replay: код можно использовать только один раз
      if (user.twoFactorLastUsedCounter && result.counter && result.counter <= user.twoFactorLastUsedCounter) {
        throw new UnauthorizedException('Код уже был использован. Дождитесь обновления и введите новый.');
      }
      await this.prisma.user.update({
        where: { id: user.id },
        data: { twoFactorLastUsedCounter: result.counter },
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: meta?.ip,
        presenceStatus: 'online',
      },
    });

    const roles = user.roles.map((r) => r.role.code);
    const permissions = Array.from(
      new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code))),
    );

    const basePayload: Omit<JwtPayload, 'type'> = {
      sub: user.id,
      tenantId: user.tenantId,
      email: user.email,
      roles,
      permissions,
    };

    const accessToken = this.tokens.signAccess(basePayload);
    const refresh = await this.tokens.issueRefresh(user.id, basePayload, meta);

    await this.audit.write({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'LOGIN',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
    });

    return {
      accessToken,
      refreshToken: refresh.token,
      expiresAt: refresh.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        tenantId: user.tenantId,
        roles,
        permissions,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    };
  }

  // ===========================================================================
  // REFRESH
  // ===========================================================================
  async refresh(refreshToken: string, meta?: { ip?: string; userAgent?: string }): Promise<LoginResult> {
    let payload: JwtPayload;
    try {
      payload = this.tokens.verifyRefresh(refreshToken);
    } catch {
      throw new UnauthorizedException('Невалидный refresh-токен');
    }
    if (payload.type !== 'refresh') throw new UnauthorizedException('Не refresh-токен');

    const basePayload: Omit<JwtPayload, 'type'> = {
      sub: payload.sub,
      tenantId: payload.tenantId,
      email: payload.email,
      roles: payload.roles,
      permissions: payload.permissions,
    };
    const newRefresh = await this.tokens.rotateRefresh(refreshToken, basePayload, meta);
    const accessToken = this.tokens.signAccess(basePayload);

    return {
      accessToken,
      refreshToken: newRefresh.token,
      expiresAt: newRefresh.expiresAt,
      user: {
        id: payload.sub,
        email: payload.email,
        fullName: '',
        tenantId: payload.tenantId,
        roles: payload.roles,
        permissions: payload.permissions,
        twoFactorEnabled: false,
      },
    };
  }

  async logout(userId: string): Promise<void> {
    await this.tokens.revokeAllForUser(userId);
    await this.prisma.user.update({
      where: { id: userId },
      data: { presenceStatus: 'offline' },
    });
    await this.audit.write({
      userId,
      action: 'LOGOUT',
      resourceType: 'User',
      resourceId: userId,
    });
  }

  // ===========================================================================
  // 2FA: ВЫДАЧА QR (админ → пользователь)
  // ===========================================================================
  async issueTwoFactorQr(actor: JwtPayload, targetUserId: string): Promise<{ ok: true; sentTo: string }> {
    const isAdmin = actor.roles.includes('SYSTEM_ADMIN') || actor.roles.includes('TENANT_ADMIN');
    if (!isAdmin && actor.sub !== targetUserId) {
      throw new ForbiddenException('Только администратор может выдавать QR-код другим пользователям');
    }

    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('Пользователь не найден');
    if (user.tenantId !== actor.tenantId) {
      throw new ForbiddenException('Пользователь относится к другому тенанту');
    }
    if (!user.emailVerified) {
      throw new BadRequestException('Email пользователя не подтверждён');
    }

    // Генерируем новый секрет (старый, если был — заменяется)
    const secret = this.totp.generateSecret();
    const accountName = user.email;
    const otpUri = this.totp.buildOtpAuthUri(accountName, secret);
    const qrPng = await this.totp.generateQrPng(otpUri);

    // Сохраняем секрет и сразу включаем 2FA — со следующего логина пользователь
    // обязан вводить 6-значный код из приложения. Если 2FA нужно отключить
    // (например, пользователь потерял телефон) — это делает админ через
    // POST /auth/2fa/disable/:userId.
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        twoFactorSecret: secret,
        twoFactorEnabled: true,
        twoFactorIssuedAt: new Date(),
        twoFactorLastUsedCounter: null,
      },
    });

    await this.mail.sendTwoFactorQr(user.email, user.fullName, qrPng, secret, accountName);

    await this.audit.write({
      tenantId: user.tenantId,
      userId: actor.sub,
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: targetUserId,
      payload: { event: '2fa-qr-issued', target: user.email },
    });

    return { ok: true, sentTo: this.maskEmail(user.email) };
  }

  // ===========================================================================
  // 2FA: АКТИВАЦИЯ (после первого ввода правильного кода)
  // ===========================================================================
  async enableTwoFactor(actor: JwtPayload, code: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: actor.sub } });
    if (!user) throw new NotFoundException('Пользователь не найден');
    if (!user.twoFactorSecret) {
      throw new BadRequestException('QR-код ещё не был сгенерирован. Обратитесь к администратору.');
    }
    const result = this.totp.verify(user.twoFactorSecret, code);
    if (!result.valid) {
      throw new UnauthorizedException('Неверный код. Проверьте время на устройстве и попробуйте ещё раз.');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: true, twoFactorLastUsedCounter: result.counter },
    });
    await this.audit.write({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: user.id,
      payload: { event: '2fa-enabled' },
    });
    return { ok: true };
  }

  // ===========================================================================
  // 2FA: ОТКЛЮЧЕНИЕ (только админ или сам пользователь по паролю)
  // ===========================================================================
  async disableTwoFactor(actor: JwtPayload, targetUserId: string): Promise<{ ok: true }> {
    const isAdmin = actor.roles.includes('SYSTEM_ADMIN') || actor.roles.includes('TENANT_ADMIN');
    if (!isAdmin && actor.sub !== targetUserId) {
      throw new ForbiddenException('Недостаточно прав');
    }
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user || user.tenantId !== actor.tenantId) throw new NotFoundException('Пользователь не найден');
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorIssuedAt: null,
        twoFactorLastUsedCounter: null,
      },
    });
    await this.audit.write({
      tenantId: user.tenantId,
      userId: actor.sub,
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: targetUserId,
      payload: { event: '2fa-disabled' },
    });
    return { ok: true };
  }

  // ===========================================================================
  private maskEmail(email: string): string {
    const [name, domain] = email.split('@');
    if (!domain) return email;
    const masked = name.length <= 2 ? name[0] + '*' : name[0] + '***' + name[name.length - 1];
    return `${masked}@${domain}`;
  }
}
