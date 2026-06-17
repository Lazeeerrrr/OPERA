import { Injectable } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class RequestNumberService {
  constructor(private readonly prisma: PrismaService) {}

  async next(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const tpl =
      ((tenant.settings as { numberFormat?: string }).numberFormat ?? 'REQ-{YYYY}-{seq:6}') as string;

    const today = new Date();
    const yyyy = String(today.getUTCFullYear());
    const mm = String(today.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(today.getUTCDate()).padStart(2, '0');

    // Берём MAX seq из существующих номеров, а не COUNT (чтобы удалённые не ломали)
    const prefix = `REQ-${yyyy}-`;
    const rows = await this.prisma.$queryRaw<Array<{ max_num: string | null }>>(
      Prisma.sql`SELECT MAX(number) as max_num FROM "Request"
        WHERE "tenantId" = ${tenantId}::uuid AND number LIKE ${prefix + '%'}`
    );
    let seq = 1;
    const maxNum = rows[0]?.max_num;
    if (maxNum) {
      const lastPart = maxNum.replace(prefix, '');
      const parsed = parseInt(lastPart, 10);
      if (!isNaN(parsed)) seq = parsed + 1;
    }

    return tpl
      .replace('{YYYY}', yyyy)
      .replace('{MM}', mm)
      .replace('{DD}', dd)
      .replace('{tenant}', tenant.slug.toUpperCase())
      .replace(/\{seq:(\d+)\}/, (_, width: string) => String(seq).padStart(Number(width), '0'));
  }
}
