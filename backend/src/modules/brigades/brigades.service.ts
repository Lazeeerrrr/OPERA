import { Injectable, NotFoundException } from '@nestjs/common';
import { BrigadeStatus, Prisma } from '@prisma/client';
import { PrismaService } from '@infrastructure/database/prisma.service';

@Injectable()
export class BrigadesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, status?: BrigadeStatus) {
    const where: Prisma.BrigadeWhereInput = { tenantId, ...(status ? { status } : {}) };
    return this.prisma.brigade.findMany({
      where,
      include: {
        members: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        homeZone: { select: { id: true, code: true, name: true } },
      },
      orderBy: { code: 'asc' },
    });
  }

  async byId(tenantId: string, id: string) {
    const b = await this.prisma.brigade.findFirst({
      where: { id, tenantId },
      include: {
        members: { include: { user: true } },
        homeZone: true,
      },
    });
    if (!b) throw new NotFoundException('Brigade not found');
    return b;
  }

  async create(input: { tenantId: string; code: string; name: string; homeZoneId?: string; capacity?: number }) {
    return this.prisma.brigade.create({ data: { ...input, status: BrigadeStatus.AVAILABLE } });
  }

  async setStatus(tenantId: string, id: string, status: BrigadeStatus) {
    await this.prisma.brigade.updateMany({ where: { id, tenantId }, data: { status } });
    return this.byId(tenantId, id);
  }

  async updateLocation(tenantId: string, id: string, lng: number, lat: number) {
    await this.prisma.$executeRaw(
      Prisma.sql`UPDATE "Brigade"
        SET location = ST_SetSRID(ST_MakePoint(${lng}::float, ${lat}::float), 4326)::geography,
            "updatedAt" = NOW()
        WHERE id = ${id}::uuid AND "tenantId" = ${tenantId}::uuid`,
    );
    return { ok: true };
  }

  async addMember(brigadeId: string, userId: string, role = 'MEMBER') {
    return this.prisma.brigadeMember.upsert({
      where: { brigadeId_userId: { brigadeId, userId } },
      update: { role },
      create: { brigadeId, userId, role },
    });
  }

  async removeMember(brigadeId: string, userId: string) {
    await this.prisma.brigadeMember.deleteMany({ where: { brigadeId, userId } });
  }
}
