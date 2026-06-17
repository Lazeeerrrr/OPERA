import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BrigadeStatus } from '@prisma/client';

import { BrigadesService } from './brigades.service';
import {
  AddBrigadeMemberDto,
  CreateBrigadeDto,
  UpdateBrigadeLocationDto,
  UpdateBrigadeStatusDto,
} from './dto/brigade.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

@ApiTags('brigades')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('brigades')
export class BrigadesController {
  constructor(private readonly brigades: BrigadesService) {}

  @Get()
  @RequirePermissions('dispatch:brigade:read')
  @ApiOperation({ summary: 'Список бригад' })
  list(@CurrentUser() user: JwtPayload, @Query('status') status?: BrigadeStatus) {
    return this.brigades.list(user.tenantId, status);
  }

  @Get(':id')
  @RequirePermissions('dispatch:brigade:read')
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.brigades.byId(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('dispatch:brigade:write')
  @ApiOperation({ summary: 'Создать бригаду' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateBrigadeDto) {
    return this.brigades.create({ tenantId: user.tenantId, ...dto });
  }

  @Patch(':id/status')
  @RequirePermissions('dispatch:brigade:write')
  @ApiOperation({ summary: 'Сменить статус бригады' })
  setStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrigadeStatusDto,
  ) {
    return this.brigades.setStatus(user.tenantId, id, dto.status);
  }

  @Patch(':id/location')
  @RequirePermissions('dispatch:brigade:write')
  @ApiOperation({ summary: 'Обновить координаты бригады (mobile-app)' })
  updateLocation(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrigadeLocationDto,
  ) {
    return this.brigades.updateLocation(user.tenantId, id, dto.lng, dto.lat);
  }

  @Post(':id/members')
  @RequirePermissions('dispatch:brigade:write')
  @ApiOperation({ summary: 'Добавить участника в бригаду' })
  addMember(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddBrigadeMemberDto) {
    return this.brigades.addMember(id, dto.userId, dto.role);
  }

  @Delete(':id/members/:userId')
  @RequirePermissions('dispatch:brigade:write')
  removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.brigades.removeMember(id, userId);
  }
}
