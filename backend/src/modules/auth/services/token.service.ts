import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';

import { PrismaService } from '@infrastructure/database/prisma.service';

export interface JwtPayload {
  sub: string;
  tenantId: string;
  email: string;
  roles: string[];
  permissions: string[];
  type: 'access' | 'refresh';
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  signAccess(payload: Omit<JwtPayload, 'type'>): string {
    return this.jwt.sign(
      { ...payload, type: 'access' },
      {
        secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get('JWT_ACCESS_TTL') ?? '15m',
      },
    );
  }

  async issueRefresh(
    userId: string,
    payload: Omit<JwtPayload, 'type'>,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<{ token: string; expiresAt: Date }> {
    const ttl = this.config.get<string>('JWT_REFRESH_TTL') ?? '30d';
    const token = this.jwt.sign(
      { ...payload, type: 'refresh' },
      { secret: this.config.getOrThrow('JWT_REFRESH_SECRET'), expiresIn: ttl, jwtid: randomBytes(16).toString('hex') },
    );
    const tokenHash = this.hashToken(token);
    const expiresAt = new Date(Date.now() + this.parseTtlMs(ttl));
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
      },
    });
    return { token, expiresAt };
  }

  async rotateRefresh(
    oldToken: string,
    payload: Omit<JwtPayload, 'type'>,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<{ token: string; expiresAt: Date }> {
    const oldHash = this.hashToken(oldToken);
    const existing = await this.prisma.refreshToken.findUnique({ where: { tokenHash: oldHash } });
    if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
      throw new Error('Invalid refresh token');
    }
    const issued = await this.issueRefresh(payload.sub, payload, meta);
    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), replacedById: existing.id },
    });
    return issued;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  verifyRefresh(token: string): JwtPayload {
    return this.jwt.verify(token, {
      secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
    });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseTtlMs(ttl: string): number {
    const m = /^(\d+)([smhd])$/.exec(ttl);
    if (!m) return 0;
    const n = Number(m[1]);
    const unit = m[2];
    const map: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
    return n * map[unit];
  }
}
