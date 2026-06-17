import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';
import { Prisma } from '@prisma/client';

interface PolygonGeoJson {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

@Injectable()
export class GeoZonesService {
  private readonly logger = new Logger(GeoZonesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    try {
      const rows = await this.prisma.$queryRaw<
        Array<{ id: string; code: string; name: string; color: string | null; geojson: string }>
      >(
        Prisma.sql`SELECT id::text as id, code, name, color, ST_AsGeoJSON(area::geometry) as geojson
         FROM "GeoZone"
         WHERE "tenantId" = ${tenantId}::uuid
         ORDER BY code`,
      );
      return rows.map((r) => ({ ...r, geojson: JSON.parse(r.geojson) }));
    } catch (err) {
      this.logger.error(`GeoZone list failed: ${(err as Error).message}`);
      return [];
    }
  }

  async byId(tenantId: string, id: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; code: string; name: string; color: string | null; geojson: string }>
    >(
      Prisma.sql`SELECT id::text as id, code, name, color, ST_AsGeoJSON(area::geometry) as geojson
       FROM "GeoZone"
       WHERE id = ${id}::uuid AND "tenantId" = ${tenantId}::uuid`,
    );
    if (rows.length === 0) throw new NotFoundException('GeoZone not found');
    return { ...rows[0], geojson: JSON.parse(rows[0].geojson) };
  }

  async create(input: {
    tenantId: string;
    code: string;
    name: string;
    color?: string;
    geojson: PolygonGeoJson;
  }) {
    const geomText = JSON.stringify(input.geojson);
    const result = await this.prisma.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`INSERT INTO "GeoZone" (id, "tenantId", code, name, color, area, "createdAt", "updatedAt")
       VALUES (gen_random_uuid(), ${input.tenantId}::uuid, ${input.code}, ${input.name}, ${input.color ?? null},
               ST_Multi(ST_GeomFromGeoJSON(${geomText}))::geography, NOW(), NOW())
       RETURNING id::text as id`,
    );
    return this.byId(input.tenantId, result[0].id);
  }

  async update(tenantId: string, id: string, input: { name?: string; color?: string; geojson?: PolygonGeoJson }) {
    const existing = await this.byId(tenantId, id);
    if (input.geojson) {
      const geomText = JSON.stringify(input.geojson);
      await this.prisma.$executeRaw(
        Prisma.sql`UPDATE "GeoZone" SET
          name = ${input.name ?? existing.name},
          color = ${input.color ?? existing.color},
          area = ST_Multi(ST_GeomFromGeoJSON(${geomText}))::geography,
          "updatedAt" = NOW()
        WHERE id = ${id}::uuid AND "tenantId" = ${tenantId}::uuid`,
      );
    } else {
      await this.prisma.$executeRaw(
        Prisma.sql`UPDATE "GeoZone" SET
          name = ${input.name ?? existing.name},
          color = ${input.color ?? existing.color},
          "updatedAt" = NOW()
        WHERE id = ${id}::uuid AND "tenantId" = ${tenantId}::uuid`,
      );
    }
    return this.byId(tenantId, id);
  }

  async remove(tenantId: string, id: string) {
    await this.prisma.$executeRaw(
      Prisma.sql`DELETE FROM "GeoZone" WHERE id = ${id}::uuid AND "tenantId" = ${tenantId}::uuid`,
    );
  }

  async findZoneContaining(tenantId: string, lng: number, lat: number) {
    const rows = await this.prisma.$queryRaw<Array<{ id: string; code: string; name: string }>>(
      Prisma.sql`SELECT id::text as id, code, name
       FROM "GeoZone"
       WHERE "tenantId" = ${tenantId}::uuid
         AND ST_Contains(area::geometry, ST_SetSRID(ST_MakePoint(${lng}::float, ${lat}::float), 4326))
       LIMIT 1`,
    );
    return rows[0] ?? null;
  }
}
