import { Injectable, NotFoundException } from '@nestjs/common';
import { TimerKind } from '@prisma/client';
import { PrismaService } from '@infrastructure/database/prisma.service';

@Injectable()
export class TimeTrackingService {
  constructor(private readonly prisma: PrismaService) {}

  async start(input: {
    userId: string;
    kind: TimerKind;
    requestId?: string;
    dispatchId?: string;
    description?: string;
  }) {
    return this.prisma.timeEntry.create({
      data: { ...input, startedAt: new Date() },
    });
  }

  async stop(id: string) {
    const e = await this.prisma.timeEntry.findUniqueOrThrow({ where: { id } });
    if (e.endedAt) return e;
    const endedAt = new Date();
    const durationSec = Math.round((endedAt.getTime() - e.startedAt.getTime()) / 1000);
    return this.prisma.timeEntry.update({
      where: { id },
      data: { endedAt, durationSec },
    });
  }

  async listForUser(userId: string, from?: Date, to?: Date) {
    return this.prisma.timeEntry.findMany({
      where: {
        userId,
        startedAt: { gte: from, lte: to },
      },
      orderBy: { startedAt: 'desc' },
      include: {
        request: { select: { id: true, number: true, title: true } },
        dispatch: { select: { id: true } },
      },
    });
  }

  /** KPI: суммарное время по пользователю за период. */
  async kpi(userId: string, from: Date, to: Date) {
    const rows = await this.prisma.timeEntry.findMany({
      where: { userId, startedAt: { gte: from, lte: to }, endedAt: { not: null } },
      select: { kind: true, durationSec: true },
    });
    const totals: Record<string, number> = {};
    for (const r of rows) totals[r.kind] = (totals[r.kind] ?? 0) + (r.durationSec ?? 0);
    const totalSec = Object.values(totals).reduce((a, b) => a + b, 0);
    return { totalSec, totalHours: +(totalSec / 3600).toFixed(2), byKind: totals };
  }

  /** Контроль нагрузки бригады. */
  async brigadeLoad(brigadeId: string, from: Date, to: Date) {
    const dispatches = await this.prisma.dispatch.findMany({
      where: {
        brigadeId,
        assignedAt: { gte: from, lte: to },
      },
      select: { id: true, status: true, assignedAt: true, completedAt: true },
    });
    const totals = {
      assigned: dispatches.length,
      completed: dispatches.filter((d) => d.status === 'COMPLETED').length,
      cancelled: dispatches.filter((d) => d.status === 'CANCELLED').length,
      avgDurationSec:
        Math.round(
          dispatches
            .filter((d) => d.completedAt)
            .reduce((a, d) => a + (d.completedAt!.getTime() - d.assignedAt.getTime()) / 1000, 0) /
            Math.max(1, dispatches.filter((d) => d.completedAt).length),
        ) || 0,
    };
    return totals;
  }
}
