import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ===========================================================================
  // OVERVIEW DASHBOARD
  // ===========================================================================
  async dashboard(tenantId: string) {
    const dayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [total, byPriority, byState, slaBreaches, todayCreated, weekCreated, weekClosed, openCount] =
      await Promise.all([
        this.prisma.request.count({ where: { tenantId, deletedAt: null } }),
        this.prisma.request.groupBy({
          by: ['priority'],
          where: { tenantId, deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.request.groupBy({
          by: ['currentStateCode'],
          where: { tenantId, deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.request.count({
          where: {
            tenantId,
            deletedAt: null,
            slaResolveDue: { lt: new Date() },
            closedAt: null,
          },
        }),
        this.prisma.request.count({
          where: { tenantId, deletedAt: null, createdAt: { gte: dayStart } },
        }),
        this.prisma.request.count({
          where: { tenantId, deletedAt: null, createdAt: { gte: weekAgo } },
        }),
        this.prisma.request.count({
          where: { tenantId, deletedAt: null, closedAt: { gte: weekAgo } },
        }),
        this.prisma.request.count({
          where: { tenantId, deletedAt: null, closedAt: null },
        }),
      ]);

    return {
      total,
      todayCreated,
      weekCreated,
      weekClosed,
      openCount,
      slaBreaches,
      byPriority: byPriority.map((p) => ({ priority: p.priority, count: p._count._all })),
      byState: byState.map((s) => ({ state: s.currentStateCode, count: s._count._all })),
    };
  }

  // ===========================================================================
  // KPI SUMMARY: avg response/resolve time, SLA %, brigade utilization
  // ===========================================================================
  async kpiSummary(tenantId: string) {
    try {
      const rows = await this.prisma.$queryRaw<
        Array<{
          avg_response_min: number | null;
          avg_resolve_min: number | null;
          total: bigint;
          sla_response_breached: bigint;
          sla_resolve_breached: bigint;
        }>
      >(Prisma.sql`
        SELECT
          AVG(EXTRACT(EPOCH FROM ("respondedAt" - "createdAt")) / 60)::float AS avg_response_min,
          AVG(EXTRACT(EPOCH FROM ("resolvedAt"  - "createdAt")) / 60)::float AS avg_resolve_min,
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE "slaResponseDue" IS NOT NULL AND ("respondedAt" IS NULL OR "respondedAt" > "slaResponseDue")) AS sla_response_breached,
          COUNT(*) FILTER (WHERE "slaResolveDue"  IS NOT NULL AND ("resolvedAt"  IS NULL OR "resolvedAt"  > "slaResolveDue")) AS sla_resolve_breached
        FROM "Request"
        WHERE "tenantId" = ${tenantId}::uuid AND "deletedAt" IS NULL
      `);

      const r = rows[0];
      const total = Number(r.total);
      return {
        avgResponseMin: r.avg_response_min ? Math.round(r.avg_response_min) : null,
        avgResolveMin: r.avg_resolve_min ? Math.round(r.avg_resolve_min) : null,
        total,
        slaResponseBreached: Number(r.sla_response_breached),
        slaResolveBreached: Number(r.sla_resolve_breached),
        slaCompliancePercent:
          total > 0 ? Math.round(((total - Number(r.sla_resolve_breached)) / total) * 100) : 100,
      };
    } catch (e) {
      this.logger.error(`kpiSummary failed: ${(e as Error).message}`);
      return {
        avgResponseMin: null,
        avgResolveMin: null,
        total: 0,
        slaResponseBreached: 0,
        slaResolveBreached: 0,
        slaCompliancePercent: 100,
      };
    }
  }

  // ===========================================================================
  // TOP TYPES — какие типы заявок чаще всего
  // ===========================================================================
  async topRequestTypes(tenantId: string, limit = 10) {
    try {
      const rows = await this.prisma.$queryRaw<
        Array<{ name: string; color: string | null; cnt: bigint }>
      >(Prisma.sql`
        SELECT rt.name AS name, rt.color AS color, COUNT(r.id) AS cnt
        FROM "Request" r
        JOIN "RequestType" rt ON rt.id = r."typeId"
        WHERE r."tenantId" = ${tenantId}::uuid AND r."deletedAt" IS NULL
        GROUP BY rt.id, rt.name, rt.color
        ORDER BY cnt DESC
        LIMIT ${limit}
      `);
      return rows.map((r) => ({ name: r.name, color: r.color, count: Number(r.cnt) }));
    } catch (e) {
      this.logger.error(`topRequestTypes failed: ${(e as Error).message}`);
      return [];
    }
  }

  // ===========================================================================
  // BRIGADE UTILIZATION — сколько выездов на бригаду
  // ===========================================================================
  async brigadeUtilization(tenantId: string) {
    try {
      const rows = await this.prisma.$queryRaw<
        Array<{ code: string; name: string; status: string; active: bigint; completed: bigint }>
      >(Prisma.sql`
        SELECT b.code, b.name, b.status::text AS status,
          COUNT(DISTINCT r.id) FILTER (WHERE r."closedAt" IS NULL AND r."deletedAt" IS NULL) AS active,
          COUNT(DISTINCT r.id) FILTER (WHERE r."closedAt" IS NOT NULL) AS completed
        FROM "Brigade" b
        LEFT JOIN "Request" r ON r."brigadeId" = b.id
        WHERE b."tenantId" = ${tenantId}::uuid
        GROUP BY b.id, b.code, b.name, b.status
        ORDER BY active DESC, b.code
      `);
      return rows.map((r) => ({
        code: r.code,
        name: r.name,
        status: r.status,
        active: Number(r.active),
        completed: Number(r.completed),
      }));
    } catch (e) {
      this.logger.error(`brigadeUtilization failed: ${(e as Error).message}`);
      return [];
    }
  }

  // ===========================================================================
  // HEATMAP POINTS
  // ===========================================================================
  async heatmap(tenantId: string, from: Date, to: Date) {
    try {
      return await this.prisma.$queryRaw<Array<{ lng: number; lat: number; weight: number }>>(
        Prisma.sql`
        SELECT ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat,
               CASE priority WHEN 'EMERGENCY' THEN 5 WHEN 'CRITICAL' THEN 4 WHEN 'HIGH' THEN 3
                             WHEN 'NORMAL' THEN 2 WHEN 'LOW' THEN 1 END::int AS weight
        FROM "Request"
        WHERE "tenantId" = ${tenantId}::uuid
          AND location IS NOT NULL
          AND "createdAt" BETWEEN ${from} AND ${to}
          AND "deletedAt" IS NULL
      `,
      );
    } catch (e) {
      this.logger.error(`heatmap failed: ${(e as Error).message}`);
      return [];
    }
  }

  // ===========================================================================
  // TIME SERIES — created / closed по дням
  // ===========================================================================
  async timeSeries(tenantId: string, from: Date, to: Date) {
    try {
      const created = await this.prisma.$queryRaw<Array<{ d: Date; cnt: bigint }>>(Prisma.sql`
        SELECT date_trunc('day', "createdAt") AS d, COUNT(*) AS cnt
        FROM "Request"
        WHERE "tenantId" = ${tenantId}::uuid
          AND "createdAt" BETWEEN ${from} AND ${to}
          AND "deletedAt" IS NULL
        GROUP BY 1 ORDER BY 1
      `);
      const closed = await this.prisma.$queryRaw<Array<{ d: Date; cnt: bigint }>>(Prisma.sql`
        SELECT date_trunc('day', "closedAt") AS d, COUNT(*) AS cnt
        FROM "Request"
        WHERE "tenantId" = ${tenantId}::uuid
          AND "closedAt" BETWEEN ${from} AND ${to}
          AND "deletedAt" IS NULL
        GROUP BY 1 ORDER BY 1
      `);

      const map = new Map<string, { d: string; created: number; closed: number }>();
      for (const row of created) {
        const k = row.d.toISOString().slice(0, 10);
        map.set(k, { d: k, created: Number(row.cnt), closed: 0 });
      }
      for (const row of closed) {
        const k = row.d.toISOString().slice(0, 10);
        const cur = map.get(k) ?? { d: k, created: 0, closed: 0 };
        cur.closed = Number(row.cnt);
        map.set(k, cur);
      }
      return Array.from(map.values()).sort((a, b) => a.d.localeCompare(b.d));
    } catch (e) {
      this.logger.error(`timeSeries failed: ${(e as Error).message}`);
      return [];
    }
  }

  // ===========================================================================
  // WORKFLOW STATE COUNTS — сколько заявок в каком состоянии
  // ===========================================================================
  async workflowStateCounts(tenantId: string, workflowId: string) {
    return this.prisma.request.groupBy({
      by: ['currentStateCode'],
      where: { tenantId, workflowId, deletedAt: null },
      _count: { _all: true },
    });
  }
}
