import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserStatus } from '@prisma/client';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { PasswordService } from '../auth/services/password.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async list(tenantId: string, opts: { take?: number; skip?: number; search?: string }) {
    const where: Prisma.UserWhereInput = {
      tenantId,
      deletedAt: null,
      ...(opts.search
        ? {
            OR: [
              { email: { contains: opts.search, mode: 'insensitive' } },
              { fullName: { contains: opts.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: opts.take ?? 25,
        skip: opts.skip ?? 0,
        include: { roles: { include: { role: true } } },
      }),
    ]);
    return { total, items: items.map((u) => this.toDto(u)) };
  }

  async byId(tenantId: string, id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, tenantId, deletedAt: null },
      select: {
        id: true, email: true, fullName: true, phone: true, position: true,
        status: true, emailVerified: true, twoFactorEnabled: true, twoFactorIssuedAt: true,
        presenceStatus: true, bio: true, avatarKey: true,
        lastLoginAt: true, createdAt: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.toDto(user);
  }

  async create(input: {
    tenantId: string;
    email: string;
    fullName: string;
    phone?: string;
    position?: string;
    roleCodes: string[];
    initialPassword: string;
  }) {
    const strength = this.passwords.validateStrength(input.initialPassword);
    if (!strength.ok) {
      throw new BadRequestException(`Слабый пароль: ${strength.reason}`);
    }

    const exists = await this.prisma.user.findFirst({
      where: { tenantId: input.tenantId, email: input.email.toLowerCase() },
    });
    if (exists) throw new BadRequestException('Email уже зарегистрирован');

    const passwordHash = await this.passwords.hash(input.initialPassword);
    const user = await this.prisma.user.create({
      data: {
        tenantId: input.tenantId,
        email: input.email.toLowerCase(),
        fullName: input.fullName,
        phone: input.phone,
        position: input.position,
        passwordHash,
        status: UserStatus.ACTIVE,
      },
    });
    await this.syncRoles(user.id, input.roleCodes);
    return this.byId(input.tenantId, user.id);
  }

  /**
   * Полное редактирование пользователя:
   *  - изменение email/имени/телефона/должности
   *  - смена ролей (полное замещение списка)
   *  - сброс пароля (если передан newPassword)
   *  - смена статуса
   */
  async update(
    tenantId: string,
    id: string,
    input: {
      email?: string;
      fullName?: string;
      phone?: string | null;
      position?: string | null;
      status?: UserStatus;
      roleCodes?: string[];
      newPassword?: string;
      presenceStatus?: string;
      bio?: string | null;
    },
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('User not found');

    const data: Prisma.UserUpdateInput = {};

    if (input.email && input.email.toLowerCase() !== existing.email) {
      const dup = await this.prisma.user.findFirst({
        where: { tenantId, email: input.email.toLowerCase(), NOT: { id } },
      });
      if (dup) throw new BadRequestException('Email уже занят');
      data.email = input.email.toLowerCase();
    }
    if (input.fullName !== undefined) data.fullName = input.fullName;
    if (input.phone !== undefined) data.phone = input.phone;
    if (input.position !== undefined) data.position = input.position;
    if (input.status !== undefined) data.status = input.status;
    if (input.presenceStatus !== undefined) data.presenceStatus = input.presenceStatus;
    if (input.bio !== undefined) data.bio = input.bio;

    if (input.newPassword) {
      const strength = this.passwords.validateStrength(input.newPassword);
      if (!strength.ok) throw new BadRequestException(`Слабый пароль: ${strength.reason}`);
      data.passwordHash = await this.passwords.hash(input.newPassword);
      data.failedLoginCount = 0;
      data.lockedUntil = null;
    }

    if (Object.keys(data).length > 0) {
      await this.prisma.user.update({ where: { id }, data });
    }

    if (input.roleCodes) {
      await this.syncRoles(id, input.roleCodes);
    }

    return this.byId(tenantId, id);
  }

  async softDelete(tenantId: string, id: string) {
    await this.prisma.user.updateMany({
      where: { id, tenantId },
      data: { deletedAt: new Date(), status: UserStatus.DISMISSED },
    });
  }

  /** Полная замена списка ролей пользователя. */
  private async syncRoles(userId: string, roleCodes: string[]) {
    const roles = await this.prisma.role.findMany({ where: { code: { in: roleCodes } } });
    if (roles.length !== roleCodes.length) {
      throw new BadRequestException(
        `Неизвестные роли: ${roleCodes.filter((c) => !roles.find((r) => r.code === c)).join(', ')}`,
      );
    }
    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId } }),
      this.prisma.userRole.createMany({
        data: roles.map((r) => ({ userId, roleId: r.id })),
        skipDuplicates: true,
      }),
    ]);
  }

  // ---------------------------------------------------------------------------
  private toDto(u: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    position: string | null;
    status: UserStatus;
    emailVerified?: boolean;
    twoFactorEnabled?: boolean;
    twoFactorIssuedAt?: Date | null;
    presenceStatus?: string;
    bio?: string | null;
    avatarKey?: string | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    roles?: Array<{ role: { code: string } }>;
  }) {
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      position: u.position,
      status: u.status,
      emailVerified: u.emailVerified ?? false,
      twoFactorEnabled: u.twoFactorEnabled ?? false,
      twoFactorIssuedAt: u.twoFactorIssuedAt ?? null,
      presenceStatus: u.presenceStatus ?? 'offline',
      bio: u.bio ?? null,
      avatarKey: u.avatarKey ?? null,
      lastLoginAt: u.lastLoginAt,
      roles: u.roles?.map((r) => r.role.code) ?? [],
      createdAt: u.createdAt,
    };
  }
}
