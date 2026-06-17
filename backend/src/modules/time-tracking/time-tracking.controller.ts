import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { TimerKind } from '@prisma/client';

import { TimeTrackingService } from './time-tracking.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

class StartTimerDto {
  @IsEnum(TimerKind) kind!: TimerKind;
  @IsOptional() @IsUUID() requestId?: string;
  @IsOptional() @IsUUID() dispatchId?: string;
  @IsOptional() @IsString() description?: string;
}

@ApiTags('time-tracking')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('time-entries')
export class TimeTrackingController {
  constructor(private readonly tt: TimeTrackingService) {}

  @Post('start')
  @RequirePermissions('timing:entry:write')
  @ApiOperation({ summary: 'Запустить таймер' })
  start(@CurrentUser() user: JwtPayload, @Body() dto: StartTimerDto) {
    return this.tt.start({ userId: user.sub, ...dto });
  }

  @Post(':id/stop')
  @RequirePermissions('timing:entry:write')
  stop(@Param('id', ParseUUIDPipe) id: string) {
    return this.tt.stop(id);
  }

  @Get('mine')
  @RequirePermissions('timing:entry:write')
  mine(
    @CurrentUser() user: JwtPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.tt.listForUser(user.sub, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
  }

  @Get('kpi/me')
  @RequirePermissions('timing:entry:write')
  myKpi(@CurrentUser() user: JwtPayload, @Query('from') from: string, @Query('to') to: string) {
    return this.tt.kpi(user.sub, new Date(from), new Date(to));
  }

  @Get('brigade/:brigadeId/load')
  @RequirePermissions('analytics:dashboard:read')
  brigadeLoad(
    @Param('brigadeId', ParseUUIDPipe) brigadeId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.tt.brigadeLoad(brigadeId, new Date(from), new Date(to));
  }
}
