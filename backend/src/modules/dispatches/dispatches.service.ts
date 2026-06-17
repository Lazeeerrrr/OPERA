import { Injectable, NotFoundException } from '@nestjs/common';
import { DispatchStatus } from '@prisma/client';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { JwtPayload } from '../auth/services/token.service';

@Injectable()
export class DispatchesService {
  constructor(private readonly prisma: PrismaService) {}

  async listForBrigade(tenantId: string, brigadeId: string) {
    return this.prisma.dispatch.findMany({
      where: { brigade: { tenantId }, brigadeId },
      orderBy: { assignedAt: 'desc' },
      include: { request: true, executor: true },
    });
  }

  async byId(tenantId: string, id: string) {
    const d = await this.prisma.dispatch.findFirst({
      where: { id, request: { tenantId } },
      include: {
        request: true,
        brigade: true,
        executor: true,
        timeline: { orderBy: { occurredAt: 'asc' } },
      },
    });
    if (!d) throw new NotFoundException('Dispatch not found');
    return d;
  }

  async create(input: { requestId: string; brigadeId: string; executorId?: string }) {
    const d = await this.prisma.dispatch.create({ data: { ...input } });
    await this.prisma.dispatchTimeline.create({
      data: { dispatchId: d.id, eventCode: 'ASSIGNED' },
    });
    return d;
  }

  /** Универсальная смена статуса выезда + timeline. */
  async transition(actor: JwtPayload, id: string, status: DispatchStatus, payload?: object) {
    const d = await this.byId(actor.tenantId, id);
    const now = new Date();
    const data: any = { status };
    if (status === DispatchStatus.ACCEPTED) data.acceptedAt = now;
    if (status === DispatchStatus.EN_ROUTE) data.enRouteAt = now;
    if (status === DispatchStatus.ARRIVED) data.arrivedAt = now;
    if (status === DispatchStatus.IN_PROGRESS) data.startedAt = now;
    if (status === DispatchStatus.PAUSED) data.pausedAt = now;
    if (status === DispatchStatus.COMPLETED) data.completedAt = now;
    if (status === DispatchStatus.CANCELLED) data.cancelledAt = now;
    await this.prisma.dispatch.update({ where: { id: d.id }, data });
    await this.prisma.dispatchTimeline.create({
      data: { dispatchId: d.id, eventCode: status, payload: (payload as any) ?? undefined },
    });
    return this.byId(actor.tenantId, id);
  }

  /**
   * Расчёт ETA выезда по простой Haversine-формуле для MVP.
   * В реальной системе вызывается внешний routing-engine (OSRM/GraphHopper).
   */
  async computeEta(brigadeLng: number, brigadeLat: number, targetLng: number, targetLat: number, kmh = 35) {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const R = 6371; // km
    const dLat = toRad(targetLat - brigadeLat);
    const dLng = toRad(targetLng - brigadeLng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(brigadeLat)) * Math.cos(toRad(targetLat)) * Math.sin(dLng / 2) ** 2;
    const distanceKm = 2 * R * Math.asin(Math.sqrt(a));
    const etaSec = Math.round((distanceKm / kmh) * 3600);
    return { distanceKm: +distanceKm.toFixed(2), etaSec };
  }
}
