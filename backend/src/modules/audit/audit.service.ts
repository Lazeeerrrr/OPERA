import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { createHmac } from 'node:crypto';

import { PrismaService } from '@infrastructure/database/prisma.service';

interface AuditEntry {
  tenantId?: string;
  userId?: string;
  action: keyof typeof AuditAction;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  userAgent?: string;
  payload?: Record<string, unknown>;
}

/**
 * Сервис аудита (ФЗ-152, ГОСТ Р 56939-2016).
 *
 * Каждая запись содержит HMAC-цепочку: hash(prevHash || JSON(entry)),
 * что обеспечивает обнаружение фальсификации журнала.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private readonly hmacKey: string;

  constructor(private readonly prisma: PrismaService) {
    this.hmacKey = process.env.PII_ENCRYPTION_KEY ?? 'change_me_dev_only_dev_only_dev_only';
  }

  async write(entry: AuditEntry): Promise<void> {
    try {
      const prev = await this.prisma.auditEvent.findFirst({
        orderBy: { occurredAt: 'desc' },
        select: { hash: true },
      });
      const prevHash: string | null = prev?.hash ?? null;
      const canonical: string = JSON.stringify({ ...entry, prevHash });
      const hash: string = createHmac('sha256', this.hmacKey).update(canonical).digest('hex');

      await this.prisma.auditEvent.create({
        data: {
          tenantId: entry.tenantId,
          userId: entry.userId,
          action: entry.action as AuditAction,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
          payload: (entry.payload ?? {}) as Prisma.InputJsonValue,
          prevHash,
          hash,
        },
      });
    } catch (err) {
      this.logger.error(`Failed to write audit entry: ${(err as Error).message}`);
    }
  }

  /** Проверка целостности журнала (для регулятора). */
  async verifyIntegrity(): Promise<{ ok: boolean; brokenAt?: string }> {
    const rows = await this.prisma.auditEvent.findMany({
      orderBy: { occurredAt: 'asc' },
    });
    let prevHash: string | null = null;
    for (const r of rows) {
      const canonical: string = JSON.stringify({
        tenantId: r.tenantId ?? undefined,
        userId: r.userId ?? undefined,
        action: r.action,
        resourceType: r.resourceType,
        resourceId: r.resourceId ?? undefined,
        ipAddress: r.ipAddress ?? undefined,
        userAgent: r.userAgent ?? undefined,
        payload: r.payload,
        prevHash,
      });
      const expected: string = createHmac('sha256', this.hmacKey).update(canonical).digest('hex');
      if (expected !== r.hash) return { ok: false, brokenAt: r.id };
      prevHash = r.hash;
    }
    return { ok: true };
  }
}
