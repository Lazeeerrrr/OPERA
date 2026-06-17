import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

@ApiTags('analytics')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Сводка KPI для дашборда' })
  dashboard(@CurrentUser() user: JwtPayload) {
    return this.analytics.dashboard(user.tenantId);
  }

  @Get('kpi-summary')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Сводные KPI: время реакции, SLA, нарушения' })
  kpiSummary(@CurrentUser() user: JwtPayload) {
    return this.analytics.kpiSummary(user.tenantId);
  }

  @Get('top-types')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Топ типов заявок' })
  topTypes(@CurrentUser() user: JwtPayload, @Query('limit') limit = '10') {
    return this.analytics.topRequestTypes(user.tenantId, Number(limit));
  }

  @Get('brigade-utilization')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Загрузка бригад' })
  brigadeUtilization(@CurrentUser() user: JwtPayload) {
    return this.analytics.brigadeUtilization(user.tenantId);
  }

  @Get('heatmap')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Точки тепловой карты заявок за период' })
  heatmap(
    @CurrentUser() user: JwtPayload,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.analytics.heatmap(user.tenantId, new Date(from), new Date(to));
  }

  @Get('timeseries')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Динамика created/closed заявок' })
  series(
    @CurrentUser() user: JwtPayload,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.analytics.timeSeries(user.tenantId, new Date(from), new Date(to));
  }

  @Get('workflow-counts/:workflowId')
  @RequirePermissions('analytics:dashboard:read')
  @ApiOperation({ summary: 'Подсчёт заявок по состояниям workflow' })
  workflowCounts(
    @CurrentUser() user: JwtPayload,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
  ) {
    return this.analytics.workflowStateCounts(user.tenantId, workflowId);
  }
}
