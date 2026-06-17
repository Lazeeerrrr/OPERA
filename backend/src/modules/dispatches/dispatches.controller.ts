import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DispatchStatus } from '@prisma/client';

import { DispatchesService } from './dispatches.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';
import { IsEnum, IsObject, IsOptional, IsUUID } from 'class-validator';

class CreateDispatchDto {
  @IsUUID() requestId!: string;
  @IsUUID() brigadeId!: string;
  @IsOptional() @IsUUID() executorId?: string;
}

class TransitionDispatchDto {
  @IsEnum(DispatchStatus) status!: DispatchStatus;
  @IsOptional() @IsObject() payload?: Record<string, unknown>;
}

@ApiTags('dispatch')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('dispatches')
export class DispatchesController {
  constructor(private readonly dispatches: DispatchesService) {}

  @Get(':id')
  @RequirePermissions('dispatch:brigade:read')
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.dispatches.byId(user.tenantId, id);
  }

  @Get()
  @RequirePermissions('dispatch:brigade:read')
  @ApiOperation({ summary: 'Список выездов бригады' })
  byBrigade(@CurrentUser() user: JwtPayload, @Query('brigadeId', ParseUUIDPipe) brigadeId: string) {
    return this.dispatches.listForBrigade(user.tenantId, brigadeId);
  }

  @Post()
  @RequirePermissions('dispatch:assign')
  @ApiOperation({ summary: 'Создать выезд (привязать бригаду к заявке)' })
  create(@Body() dto: CreateDispatchDto) {
    return this.dispatches.create(dto);
  }

  @Patch(':id/transition')
  @RequirePermissions('dispatch:assign')
  @ApiOperation({ summary: 'Сменить статус выезда' })
  transition(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionDispatchDto,
  ) {
    return this.dispatches.transition(user, id, dto.status, dto.payload);
  }

  @Get('eta/compute')
  @RequirePermissions('dispatch:brigade:read')
  @ApiOperation({ summary: 'Быстрый расчёт ETA Haversine (для MVP)' })
  eta(
    @Query('brigadeLng') bLng: string,
    @Query('brigadeLat') bLat: string,
    @Query('targetLng') tLng: string,
    @Query('targetLat') tLat: string,
  ) {
    return this.dispatches.computeEta(+bLng, +bLat, +tLng, +tLat);
  }
}
