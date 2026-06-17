import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { GeoZonesService } from './geozones.service';
import { CreateGeoZoneDto } from './dto/create-geozone.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';
import { IsObject, IsOptional, IsString } from 'class-validator';

class UpdateGeoZoneDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsObject() geojson?: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };
}

@ApiTags('geozones')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('geozones')
export class GeoZonesController {
  constructor(private readonly zones: GeoZonesService) {}

  @Get()
  @RequirePermissions('dispatch:brigade:read')
  @ApiOperation({ summary: 'Список геозон с GeoJSON-границами' })
  list(@CurrentUser() user: JwtPayload) {
    return this.zones.list(user.tenantId);
  }

  @Get(':id')
  @RequirePermissions('dispatch:brigade:read')
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.zones.byId(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('gis:zone:write')
  @ApiOperation({ summary: 'Создать геозону' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateGeoZoneDto) {
    return this.zones.create({
      tenantId: user.tenantId,
      code: dto.code,
      name: dto.name,
      color: dto.color,
      geojson: dto.geojson as never,
    });
  }

  @Patch(':id')
  @RequirePermissions('gis:zone:write')
  @ApiOperation({ summary: 'Обновить геозону' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGeoZoneDto,
  ) {
    return this.zones.update(user.tenantId, id, dto as never);
  }

  @Delete(':id')
  @RequirePermissions('gis:zone:write')
  @ApiOperation({ summary: 'Удалить геозону' })
  async remove(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    await this.zones.remove(user.tenantId, id);
    return { ok: true };
  }
}
