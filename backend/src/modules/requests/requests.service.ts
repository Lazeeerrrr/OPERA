import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RequestPriority } from '@prisma/client';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { EventStoreService } from '@common/event-sourcing/event-store.service';
import { MessagingService } from '@infrastructure/messaging/messaging.service';

import { WorkflowEngineService } from '../workflow/workflow-engine.service';
import { AuditService } from '../audit/audit.service';
import { GeoZonesService } from '../geozones/geozones.service';
import { RequestNumberService } from './domain/request-number.service';
import { SlaService } from './domain/sla.service';
import {
  RequestAssignedEvent,
  RequestCommentAddedEvent,
  RequestCreatedEvent,
  RequestScheduleChangedEvent,
  RequestStateChangedEvent,
} from './events/request.events';
import {
  AddCommentDto,
  AssignRequestDto,
  CalendarQueryDto,
  CreateRequestDto,
  ListRequestsQueryDto,
  ScheduleRequestDto,
  TransitionRequestDto,
} from './dto/request.dto';
import { JwtPayload } from '../auth/services/token.service';

export interface ListResult<T> {
  total: number;
  items: T[];
}

@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventStoreService,
    private readonly messaging: MessagingService,
    private readonly workflowEngine: WorkflowEngineService,
    private readonly audit: AuditService,
    private readonly zones: GeoZonesService,
    private readonly numbers: RequestNumberService,
    private readonly sla: SlaService,
  ) {}

  // ===========================================================================
  // READ
  // ===========================================================================

  async list(tenantId: string, q: ListRequestsQueryDto, actor?: JwtPayload): Promise<ListResult<unknown>> {
    // Для роли FIELD — показывать только заявки подразделений, в которых состоит сотрудник
    let brigadeFilter: Prisma.RequestWhereInput = {};
    if (actor && actor.roles.includes('FIELD') && !actor.roles.includes('SYSTEM_ADMIN') &&
        !actor.roles.includes('TENANT_ADMIN') && !actor.roles.includes('DISPATCHER') &&
        !actor.roles.includes('BRIGADIER')) {
      const memberships = await this.prisma.brigadeMember.findMany({
        where: { userId: actor.sub },
        select: { brigadeId: true },
      });
      const brigadeIds = memberships.map((m) => m.brigadeId);
      if (brigadeIds.length > 0) {
        brigadeFilter = { brigadeId: { in: brigadeIds } };
      } else {
        brigadeFilter = { brigadeId: 'none' };
      }
    }

    const where: Prisma.RequestWhereInput = {
      tenantId,
      deletedAt: null,
      ...brigadeFilter,
      ...(q.search
        ? {
            OR: [
              { title: { contains: q.search, mode: 'insensitive' } },
              { number: { contains: q.search, mode: 'insensitive' } },
              { description: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(q.state ? { currentStateCode: q.state } : {}),
      ...(q.priority ? { priority: q.priority } : {}),
      ...(q.typeId ? { typeId: q.typeId } : {}),
      ...(q.brigadeId ? { brigadeId: q.brigadeId } : {}),
      ...(q.geoZoneId ? { geoZoneId: q.geoZoneId } : {}),
      ...(q.scheduledFrom || q.scheduledTo
        ? {
            scheduledAt: {
              ...(q.scheduledFrom ? { gte: new Date(q.scheduledFrom) } : {}),
              ...(q.scheduledTo ? { lte: new Date(q.scheduledTo) } : {}),
            },
          }
        : {}),
    };

    const take = q.take ? Number(q.take) : 25;
    const skip = q.skip ? Number(q.skip) : 0;

    const [total, items] = await this.prisma.$transaction([
      this.prisma.request.count({ where }),
      this.prisma.request.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        take,
        skip,
        include: {
          type: { select: { id: true, code: true, name: true, color: true, icon: true } },
          assignee: { select: { id: true, fullName: true } },
          assignees: { include: { user: { select: { id: true, fullName: true } } } },
          brigade: { include: { members: { include: { user: { select: { id: true, fullName: true } } } } } },
          geoZone: { select: { id: true, code: true, name: true } },
        },
      }),
    ]);

    return { total, items };
  }

  /** Заявки с запланированным выездом в диапазоне дат — для календаря. */
  async calendar(tenantId: string, q: CalendarQueryDto, actor?: JwtPayload) {
    let brigadeFilter: Prisma.RequestWhereInput = {};
    if (actor && actor.roles.includes('FIELD') && !actor.roles.includes('SYSTEM_ADMIN') &&
        !actor.roles.includes('TENANT_ADMIN') && !actor.roles.includes('DISPATCHER') &&
        !actor.roles.includes('BRIGADIER')) {
      const memberships = await this.prisma.brigadeMember.findMany({
        where: { userId: actor.sub },
        select: { brigadeId: true },
      });
      const brigadeIds = memberships.map((m) => m.brigadeId);
      brigadeFilter = brigadeIds.length > 0 ? { brigadeId: { in: brigadeIds } } : { brigadeId: 'none' };
    }

    const from = new Date(q.from);
    const to = new Date(q.to);

    const items = await this.prisma.request.findMany({
      where: {
        tenantId,
        deletedAt: null,
        scheduledAt: { gte: from, lte: to },
        ...brigadeFilter,
        ...(q.brigadeId ? { brigadeId: q.brigadeId } : {}),
      },
      orderBy: [{ scheduledAt: 'asc' }, { priority: 'desc' }],
      include: {
        type: { select: { id: true, code: true, name: true, color: true } },
        brigade: { select: { id: true, name: true } },
        assignees: { include: { user: { select: { id: true, fullName: true } } } },
        geoZone: { select: { id: true, name: true } },
      },
    });

    return { total: items.length, items };
  }

  async byId(tenantId: string, id: string) {
    const r = await this.prisma.request.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        type: true,
        reporter: { select: { id: true, fullName: true, email: true } },
        assignee: { select: { id: true, fullName: true, email: true } },
        assignees: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        brigade: { include: { members: { include: { user: { select: { id: true, fullName: true } } } } } },
        geoZone: true,
        comments: {
          include: { author: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'asc' },
        },
        attachments: true,
        history: { orderBy: { occurredAt: 'asc' }, include: { actor: { select: { id: true, fullName: true } } } },
        children: { select: { id: true, number: true, title: true, currentStateCode: true } },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    return r;
  }

  // ===========================================================================
  // WRITE
  // ===========================================================================

  async create(actor: JwtPayload, dto: CreateRequestDto) {
    const type = await this.prisma.requestType.findFirst({
      where: { id: dto.typeId, tenantId: actor.tenantId },
    });
    if (!type) throw new BadRequestException('Unknown RequestType');
    if (!type.workflowId) throw new BadRequestException('RequestType has no workflow');

    const workflow = await this.prisma.workflowDefinition.findUniqueOrThrow({
      where: { id: type.workflowId },
    });

    const number = await this.numbers.next(actor.tenantId);
    const now = new Date();
    const deadlines = this.sla.computeDeadlines({
      createdAt: now,
      slaResponseMin: type.slaResponseMin,
      slaResolveMin: type.slaResolveMin,
    });

    let geoZoneId: string | undefined;
    if (dto.location) {
      const z = await this.zones.findZoneContaining(actor.tenantId, dto.location.lng, dto.location.lat);
      if (z) geoZoneId = z.id;
    }

    // Если при создании уже задана бригада или конкретные исполнители —
    // нет смысла оставлять заявку в "CREATED" и заставлять менеджера лишний раз
    // жать "Назначить". Сразу переводим в ASSIGNED — исполнитель видит её и
    // может принять в работу (ACCEPT).
    const hasAssignment = Boolean(dto.brigadeId) || (dto.assigneeIds && dto.assigneeIds.length > 0);
    const initialState = hasAssignment ? 'ASSIGNED' : workflow.initialStateCode;

    const created = await this.prisma.$transaction(async (tx) => {
      const r = await tx.request.create({
        data: {
          tenantId: actor.tenantId,
          number,
          title: dto.title,
          description: dto.description,
          typeId: dto.typeId,
          priority: dto.priority ?? RequestPriority.NORMAL,
          workflowId: workflow.id,
          currentStateCode: initialState,
          reporterId: actor.sub,
          brigadeId: dto.brigadeId,
          assigneeId: dto.assigneeIds && dto.assigneeIds.length > 0 ? dto.assigneeIds[0] : null,
          geoZoneId,
          clientName: dto.clientName,
          clientPhone: dto.clientPhone,
          clientObject: dto.clientObject,
          addressText: dto.addressText,
          slaResponseDue: deadlines.responseDue,
          slaResolveDue: deadlines.resolveDue,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          deadlineAt: dto.deadlineAt ? new Date(dto.deadlineAt) : null,
          customData: (dto.customData as object) ?? {},
          parentId: dto.parentId,
        },
      });

      if (dto.location) {
        await tx.$executeRaw(
          Prisma.sql`UPDATE "Request"
            SET location = ST_SetSRID(ST_MakePoint(${dto.location.lng}::float, ${dto.location.lat}::float), 4326)::geography
            WHERE id = ${r.id}::uuid`,
        );
      }

      await tx.requestStatusHistory.create({
        data: {
          requestId: r.id,
          fromState: null,
          toState: workflow.initialStateCode,
          eventCode: 'CREATE',
          actorId: actor.sub,
        },
      });
      // Если стартовали сразу в ASSIGNED — пишем явный шаг авто-назначения
      if (initialState !== workflow.initialStateCode) {
        await tx.requestStatusHistory.create({
          data: {
            requestId: r.id,
            fromState: workflow.initialStateCode,
            toState: initialState,
            eventCode: 'ASSIGN',
            actorId: actor.sub,
            reason: 'Назначение задано при создании',
          },
        });
      }

      // Многочисленные исполнители
      if (dto.assigneeIds && dto.assigneeIds.length > 0) {
        await tx.requestAssignee.createMany({
          data: dto.assigneeIds.map((userId) => ({
            requestId: r.id,
            userId,
            assignedBy: actor.sub,
          })),
          skipDuplicates: true,
        });
      }

      return r;
    });

    const ev = new RequestCreatedEvent(created.id, {
      number,
      title: created.title,
      typeId: created.typeId,
      priority: created.priority,
      reporterId: created.reporterId,
      geoZoneId: created.geoZoneId,
    });
    await this.events.append(actor.tenantId, ev);
    await this.messaging.publishEvent('requests.created', { ...ev, tenantId: actor.tenantId });

    await this.audit.write({
      tenantId: actor.tenantId,
      userId: actor.sub,
      action: 'CREATE',
      resourceType: 'Request',
      resourceId: created.id,
      payload: { number, title: created.title },
    });

    return this.byId(actor.tenantId, created.id);
  }

  // ----------------------------- Transitions ---------------------------------
  /**
   * События, доступные только управленческим ролям (manager/dispatcher/brigadier/admin).
   * Исполнитель (FIELD) видит и нажимает только то, что относится к его работе.
   * REOPEN из CLOSED удалён — CLOSED финальное состояние.
   */
  private static readonly MANAGER_ONLY_EVENTS = new Set([
    'ASSIGN',
    'CANCEL',
    'APPROVE_CLOSE',
    'REJECT_RESULT',
  ]);

  /** Состояния, после входа в которые заявка считается "закрытой" (terminal). */
  private static readonly TERMINAL_STATES = new Set(['CLOSED', 'CANCELLED']);

  /** Parking-состояния — RESUME из них возвращает в Request.statePausedFrom. */
  private static readonly PARKING_STATES = new Set(['PAUSED', 'WAITING_CLIENT']);

  async transition(actor: JwtPayload, id: string, dto: TransitionRequestDto) {
    const isFieldOnly =
      actor.roles.includes('FIELD') &&
      !actor.roles.some((r) =>
        ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER'].includes(r),
      );
    if (isFieldOnly && RequestsService.MANAGER_ONLY_EVENTS.has(dto.event)) {
      throw new ForbiddenException(
        `Действие "${dto.event}" доступно только руководителю, менеджеру или администратору`,
      );
    }

    const req = await this.byId(actor.tenantId, id);

    // ---- Сначала прогоняем через FSM-движок ---------------------------------
    const baseResult = await this.workflowEngine.transition(req.workflowId, {
      currentState: req.currentStateCode,
      event: dto.event,
      tenantId: actor.tenantId,
      subject: {
        id: actor.sub,
        tenantId: actor.tenantId,
        roles: actor.roles,
        permissions: actor.permissions,
      },
      resource: { ...req, ...dto.payload },
    });

    // ---- History-state: RESUME должен возвращать в statePausedFrom ---------
    let targetState = baseResult.toState;
    if (dto.event === 'RESUME' && req.statePausedFrom) {
      targetState = req.statePausedFrom;
    }

    const now = new Date();
    const enteringTerminal = RequestsService.TERMINAL_STATES.has(targetState);
    const enteringParking = RequestsService.PARKING_STATES.has(targetState);
    const leavingParking = RequestsService.PARKING_STATES.has(req.currentStateCode);

    // ---- Подготовка изменений Request ---------------------------------------
    const updateData: Prisma.RequestUpdateInput = {
      currentStateCode: targetState,
      respondedAt: req.respondedAt ?? (targetState !== req.currentStateCode ? now : null),
      resolvedAt: req.resolvedAt ?? (targetState === 'CLOSED' ? now : null),
      closedAt: req.closedAt ?? (enteringTerminal ? now : null),
    };

    // Запоминаем «откуда» при уходе в parking, обнуляем при возврате
    if (enteringParking && !leavingParking) updateData.statePausedFrom = req.currentStateCode;
    if (!enteringParking && leavingParking) updateData.statePausedFrom = null;

    // ---- ASSIGN — это переход + опциональная установка bregadeId/assignees из payload.
    // REASSIGN как переход workflow удалён; для смены бригады/исполнителей у активной
    // заявки используйте отдельный endpoint /requests/:id/assign (без смены state).
    const payload = (dto.payload ?? {}) as { brigadeId?: string; assigneeIds?: string[] };
    const isAssignmentEvent = dto.event === 'ASSIGN';
    if (isAssignmentEvent) {
      if (payload.brigadeId !== undefined) {
        updateData.brigade = payload.brigadeId
          ? { connect: { id: payload.brigadeId } }
          : { disconnect: true };
      }
      if (payload.assigneeIds !== undefined) {
        updateData.assignee = payload.assigneeIds.length > 0
          ? { connect: { id: payload.assigneeIds[0] } }
          : { disconnect: true };
      }
      updateData.statePausedFrom = null;
    }

    // ---- Транзакция: апдейт Request + история + список исполнителей
    await this.prisma.$transaction(async (tx) => {
      await tx.request.update({ where: { id: req.id }, data: updateData });

      if (isAssignmentEvent && payload.assigneeIds !== undefined) {
        await tx.requestAssignee.deleteMany({ where: { requestId: req.id } });
        if (payload.assigneeIds.length > 0) {
          await tx.requestAssignee.createMany({
            data: payload.assigneeIds.map((userId) => ({
              requestId: req.id,
              userId,
              assignedBy: actor.sub,
            })),
            skipDuplicates: true,
          });
        }
      }

      await tx.requestStatusHistory.create({
        data: {
          requestId: req.id,
          fromState: baseResult.fromState,
          toState: targetState,
          eventCode: dto.event,
          actorId: actor.sub,
          reason: dto.reason,
          metadata: (dto.payload as object) ?? undefined,
        },
      });
    });

    const ev = new RequestStateChangedEvent(req.id, {
      fromState: baseResult.fromState,
      toState: targetState,
      eventCode: dto.event,
      by: actor.sub,
      reason: dto.reason,
    });
    await this.events.append(actor.tenantId, ev);
    await this.messaging.publishEvent('requests.state_changed', {
      ...ev,
      tenantId: actor.tenantId,
    });

    if (isAssignmentEvent) {
      await this.messaging.publishEvent('requests.assigned', {
        requestId: req.id,
        brigadeId: payload.brigadeId ?? null,
        assigneeIds: payload.assigneeIds ?? [],
        by: actor.sub,
        tenantId: actor.tenantId,
        reason: dto.reason,
      });
    }

    await this.audit.write({
      tenantId: actor.tenantId,
      userId: actor.sub,
      action: 'WORKFLOW_TRANSITION',
      resourceType: 'Request',
      resourceId: req.id,
      payload: {
        from: baseResult.fromState,
        to: targetState,
        event: dto.event,
        ...(isAssignmentEvent ? { brigadeId: payload.brigadeId, assigneeIds: payload.assigneeIds } : {}),
      },
    });

    return this.byId(actor.tenantId, req.id);
  }

  // ----------------------------- Assign / Reassign ---------------------------
  /**
   * Назначение бригады/исполнителей.
   *   - CREATED  → выполняет переход ASSIGN (CREATED → ASSIGNED).
   *   - ASSIGNED и далее — просто обновляет brigadeId/assigneeIds без смены состояния
   *     (для случаев, когда менеджеру нужно поменять состав бригады уже в работе).
   *   - CLOSED / CANCELLED — запрет.
   */
  async assign(actor: JwtPayload, id: string, dto: AssignRequestDto) {
    const allowedRoles = ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER'];
    if (!actor.roles.some((r) => allowedRoles.includes(r))) {
      throw new ForbiddenException(
        'Только руководитель, менеджер или администратор могут менять назначения',
      );
    }

    const req = await this.byId(actor.tenantId, id);
    if (RequestsService.TERMINAL_STATES.has(req.currentStateCode)) {
      throw new BadRequestException('Нельзя переназначить закрытую или отменённую заявку');
    }

    if (req.currentStateCode === 'CREATED') {
      // Первичное назначение — проводим через workflow
      return this.transition(actor, id, {
        event: 'ASSIGN',
        reason: dto.reason,
        payload: { brigadeId: dto.brigadeId, assigneeIds: dto.assigneeIds ?? [] },
      } as TransitionRequestDto);
    }

    // Переназначение в активном состоянии — без смены state, только данные
    await this.prisma.$transaction(async (tx) => {
      await tx.request.update({
        where: { id: req.id },
        data: {
          brigade: dto.brigadeId
            ? { connect: { id: dto.brigadeId } }
            : { disconnect: true },
          assignee: dto.assigneeIds && dto.assigneeIds.length > 0
            ? { connect: { id: dto.assigneeIds[0] } }
            : { disconnect: true },
        },
      });
      await tx.requestAssignee.deleteMany({ where: { requestId: req.id } });
      if (dto.assigneeIds && dto.assigneeIds.length > 0) {
        await tx.requestAssignee.createMany({
          data: dto.assigneeIds.map((userId) => ({
            requestId: req.id,
            userId,
            assignedBy: actor.sub,
          })),
          skipDuplicates: true,
        });
      }
      await tx.requestStatusHistory.create({
        data: {
          requestId: req.id,
          fromState: req.currentStateCode,
          toState: req.currentStateCode,
          eventCode: 'REASSIGN',
          actorId: actor.sub,
          reason: dto.reason,
          metadata: { brigadeId: dto.brigadeId, assigneeIds: dto.assigneeIds },
        },
      });
    });

    await this.messaging.publishEvent('requests.assigned', {
      aggregateId: req.id,
      requestId: req.id,
      brigadeId: dto.brigadeId,
      assigneeIds: dto.assigneeIds ?? [],
      by: actor.sub,
      tenantId: actor.tenantId,
      reason: dto.reason,
    });

    await this.audit.write({
      tenantId: actor.tenantId,
      userId: actor.sub,
      action: 'UPDATE',
      resourceType: 'Request',
      resourceId: req.id,
      payload: { event: 'REASSIGN', brigadeId: dto.brigadeId, assigneeIds: dto.assigneeIds },
    });

    return this.byId(actor.tenantId, req.id);
  }

  // ----------------------------- Schedule / reschedule -----------------------
  /**
   * Назначение или перенос даты выезда и опционального крайнего срока.
   * Менеджеры — полный доступ; исполнитель — только scheduledAt на своих заявках.
   */
  async schedule(actor: JwtPayload, id: string, dto: ScheduleRequestDto) {
    const managerRoles = ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER'];
    const isManager = actor.roles.some((r) => managerRoles.includes(r));

    const req = await this.byId(actor.tenantId, id);
    if (RequestsService.TERMINAL_STATES.has(req.currentStateCode)) {
      throw new BadRequestException('Нельзя менять даты закрытой или отменённой заявки');
    }

    if (!isManager) {
      if (dto.deadlineAt !== undefined) {
        throw new ForbiddenException('Крайний срок может задавать только руководитель или менеджер');
      }
      const memberships = await this.prisma.brigadeMember.findMany({
        where: { userId: actor.sub },
        select: { brigadeId: true },
      });
      const brigadeIds = new Set(memberships.map((m) => m.brigadeId));
      const isAssignee = (req.assignees ?? []).some((a) => a.user.id === actor.sub);
      if (!isAssignee && (!req.brigadeId || !brigadeIds.has(req.brigadeId))) {
        throw new ForbiddenException('Нет доступа к изменению даты выезда по этой заявке');
      }
    }

    if (dto.scheduledAt === undefined && dto.deadlineAt === undefined) {
      throw new BadRequestException('Укажите scheduledAt и/или deadlineAt');
    }

    const prevScheduled = req.scheduledAt ? new Date(req.scheduledAt as Date).toISOString() : null;
    const prevDeadline = req.deadlineAt ? new Date(req.deadlineAt as Date).toISOString() : null;

    const nextScheduled = dto.scheduledAt !== undefined
      ? (dto.scheduledAt ? new Date(dto.scheduledAt) : null)
      : (req.scheduledAt ? new Date(req.scheduledAt as Date) : null);
    const nextDeadline = dto.deadlineAt !== undefined
      ? (dto.deadlineAt ? new Date(dto.deadlineAt) : null)
      : (req.deadlineAt ? new Date(req.deadlineAt as Date) : null);

    await this.prisma.$transaction(async (tx) => {
      await tx.request.update({
        where: { id: req.id },
        data: {
          ...(dto.scheduledAt !== undefined ? { scheduledAt: nextScheduled } : {}),
          ...(dto.deadlineAt !== undefined ? { deadlineAt: nextDeadline } : {}),
        },
      });

      const scheduleChanged = dto.scheduledAt !== undefined &&
        (prevScheduled ?? null) !== (nextScheduled ? nextScheduled.toISOString() : null);
      const deadlineChanged = dto.deadlineAt !== undefined &&
        (prevDeadline ?? null) !== (nextDeadline ? nextDeadline.toISOString() : null);

      if (scheduleChanged || deadlineChanged) {
        const parts: string[] = [];
        if (scheduleChanged) {
          parts.push(
            nextScheduled
              ? `Выезд: ${nextScheduled.toLocaleString('ru-RU')}`
              : 'Дата выезда снята',
          );
        }
        if (deadlineChanged) {
          parts.push(
            nextDeadline
              ? `Крайний срок: ${nextDeadline.toLocaleString('ru-RU')}`
              : 'Крайний срок снят',
          );
        }
        await tx.requestStatusHistory.create({
          data: {
            requestId: req.id,
            fromState: req.currentStateCode,
            toState: req.currentStateCode,
            eventCode: scheduleChanged ? 'RESCHEDULE' : 'DEADLINE_SET',
            actorId: actor.sub,
            reason: dto.reason ?? parts.join('; '),
            metadata: {
              scheduledAt: nextScheduled?.toISOString() ?? null,
              deadlineAt: nextDeadline?.toISOString() ?? null,
              previousScheduledAt: prevScheduled,
              previousDeadlineAt: prevDeadline,
            },
          },
        });
      }
    });

    const ev = new RequestScheduleChangedEvent(req.id, {
      scheduledAt: nextScheduled?.toISOString() ?? null,
      deadlineAt: nextDeadline?.toISOString() ?? null,
      previousScheduledAt: prevScheduled,
      previousDeadlineAt: prevDeadline,
      by: actor.sub,
      reason: dto.reason,
    });
    await this.events.append(actor.tenantId, ev);
    await this.messaging.publishEvent('requests.schedule_changed', { ...ev, tenantId: actor.tenantId });

    await this.audit.write({
      tenantId: actor.tenantId,
      userId: actor.sub,
      action: 'UPDATE',
      resourceType: 'Request',
      resourceId: req.id,
      payload: {
        event: 'SCHEDULE',
        scheduledAt: nextScheduled?.toISOString() ?? null,
        deadlineAt: nextDeadline?.toISOString() ?? null,
        reason: dto.reason,
      },
    });

    return this.byId(actor.tenantId, req.id);
  }

  // ----------------------------- Comments ------------------------------------
  async addComment(actor: JwtPayload, id: string, dto: AddCommentDto) {
    const req = await this.prisma.request.findFirst({
      where: { id, tenantId: actor.tenantId, deletedAt: null },
      select: { id: true, tenantId: true },
    });
    if (!req) throw new NotFoundException('Request not found');

    const c = await this.prisma.comment.create({
      data: {
        requestId: req.id,
        authorId: actor.sub,
        body: dto.body,
        isInternal: !!dto.isInternal,
      },
    });

    const ev = new RequestCommentAddedEvent(req.id, {
      commentId: c.id,
      authorId: actor.sub,
      isInternal: c.isInternal,
    });
    await this.events.append(actor.tenantId, ev);
    await this.messaging.publishEvent('requests.comment_added', { ...ev, tenantId: actor.tenantId });

    return c;
  }

  // ----------------------------- Soft delete ---------------------------------
  async softDelete(actor: JwtPayload, id: string) {
    const r = await this.prisma.request.findFirst({
      where: { id, tenantId: actor.tenantId },
    });
    if (!r) throw new NotFoundException('Request not found');
    if (r.closedAt) throw new ForbiddenException('Cannot delete closed request');
    await this.prisma.request.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.write({
      tenantId: actor.tenantId,
      userId: actor.sub,
      action: 'DELETE',
      resourceType: 'Request',
      resourceId: id,
    });
    return { ok: true };
  }
}
