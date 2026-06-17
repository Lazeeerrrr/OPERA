import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';
import { AuditService } from './audit.service';

@ApiTags('audit')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('audit')
export class AuditController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('security:audit:read')
  @ApiOperation({ summary: 'Просмотр журнала аудита' })
  async list(
    @CurrentUser() user: JwtPayload,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: string,
    @Query('take') take = '50',
    @Query('skip') skip = '0',
  ) {
    return this.prisma.auditEvent.findMany({
      where: {
        tenantId: user.tenantId,
        resourceType: resourceType ?? undefined,
        resourceId: resourceId ?? undefined,
      },
      orderBy: { occurredAt: 'desc' },
      take: Number(take),
      skip: Number(skip),
    });
  }

  @Get('integrity')
  @RequirePermissions('security:audit:read')
  @ApiOperation({ summary: 'Проверка целостности журнала (HMAC-цепочка)' })
  async integrity() {
    return this.audit.verifyIntegrity();
  }
}
