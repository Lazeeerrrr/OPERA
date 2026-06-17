import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { WorkflowService } from './workflow.service';
import { UpsertWorkflowDto } from './dto/workflow.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

@ApiTags('workflow')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('workflows')
export class WorkflowController {
  constructor(private readonly workflows: WorkflowService) {}

  @Get()
  @RequirePermissions('workflow:definition:write')
  @ApiOperation({ summary: 'Список workflow-определений тенанта' })
  list(@CurrentUser() user: JwtPayload) {
    return this.workflows.list(user.tenantId);
  }

  @Get(':id')
  @RequirePermissions('workflow:definition:write')
  @ApiOperation({ summary: 'Получить определение workflow целиком' })
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflows.byId(user.tenantId, id);
  }

  @Post()
  @Put('upsert')
  @RequirePermissions('workflow:definition:write')
  @ApiOperation({ summary: 'Создать или обновить workflow по описанию' })
  upsert(@CurrentUser() user: JwtPayload, @Body() dto: UpsertWorkflowDto) {
    return this.workflows.upsertFromDefinition({ tenantId: user.tenantId, ...dto });
  }
}
