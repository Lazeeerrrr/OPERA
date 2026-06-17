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

import { RequestsService } from './requests.service';
import {
  AddCommentDto,
  AssignRequestDto,
  CalendarQueryDto,
  CreateRequestDto,
  ListRequestsQueryDto,
  ScheduleRequestDto,
  TransitionRequestDto,
} from './dto/request.dto';
import { WorkflowEngineService } from '../workflow/workflow-engine.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

@ApiTags('requests')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly requests: RequestsService,
    private readonly workflowEngine: WorkflowEngineService,
  ) {}

  @Get()
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Список заявок с фильтрами и пагинацией' })
  list(@CurrentUser() user: JwtPayload, @Query() q: ListRequestsQueryDto) {
    return this.requests.list(user.tenantId, q, user);
  }

  @Get('calendar')
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Заявки с запланированным выездом в диапазоне дат (календарь)' })
  calendar(@CurrentUser() user: JwtPayload, @Query() q: CalendarQueryDto) {
    return this.requests.calendar(user.tenantId, q, user);
  }

  @Get(':id')
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Карточка заявки целиком' })
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.byId(user.tenantId, id);
  }

  @Get(':id/transitions')
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Доступные переходы workflow для текущего состояния' })
  async transitions(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.requests.byId(user.tenantId, id);
    return this.workflowEngine.availableTransitions(r.workflowId, r.currentStateCode);
  }

  @Post()
  @RequirePermissions('requests:request:create')
  @ApiOperation({ summary: 'Создать заявку' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateRequestDto) {
    return this.requests.create(user, dto);
  }

  @Patch(':id/transition')
  @RequirePermissions('requests:request:transition')
  @ApiOperation({ summary: 'Перевести заявку в новое состояние (event)' })
  transition(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionRequestDto,
  ) {
    return this.requests.transition(user, id, dto);
  }

  @Patch(':id/assign')
  @RequirePermissions('dispatch:assign')
  @ApiOperation({ summary: 'Назначить заявку на бригаду/исполнителя' })
  assign(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRequestDto,
  ) {
    return this.requests.assign(user, id, dto);
  }

  @Patch(':id/schedule')
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Назначить/перенести дату выезда и крайний срок' })
  schedule(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScheduleRequestDto,
  ) {
    return this.requests.schedule(user, id, dto);
  }

  @Post(':id/comments')
  @RequirePermissions('requests:comment:write')
  @ApiOperation({ summary: 'Добавить комментарий к заявке' })
  comment(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCommentDto,
  ) {
    return this.requests.addComment(user, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('requests:request:delete')
  remove(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.softDelete(user, id);
  }
}
