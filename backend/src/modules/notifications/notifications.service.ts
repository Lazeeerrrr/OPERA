import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotificationChannelKind, NotificationStatus } from '@prisma/client';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { MessagingService } from '@infrastructure/messaging/messaging.service';
import { NotificationsGateway } from './notifications.gateway';

interface SendInput {
  tenantId: string;
  recipientId: string;
  requestId?: string;
  channel?: NotificationChannelKind;
  subject: string;
  body: string;
  payload?: Record<string, unknown>;
}

/**
 * Сервис уведомлений: пишет запись в БД и публикует через шлюз WebSocket.
 *
 * Также подписывается на события шины RabbitMQ (`requests.*`)
 * и рассылает соответствующие нотификации.
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
    private readonly messaging: MessagingService,
  ) {}

  async onModuleInit(): Promise<void> {
    // Подписка на доменные события для генерации нотификаций.
    await this.messaging.subscribeEvents(
      'requests.#',
      'opera.notifications.requests',
      async (payload, routingKey) => {
        await this.dispatchFromBusEvent(routingKey, payload as Record<string, unknown>);
      },
    );
  }

  async send(input: SendInput) {
    const n = await this.prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        recipientId: input.recipientId,
        requestId: input.requestId,
        channel: input.channel ?? NotificationChannelKind.WEBSOCKET,
        status: NotificationStatus.PENDING,
        subject: input.subject,
        body: input.body,
        payload: (input.payload as object) ?? undefined,
      },
    });

    this.gateway.emitToUser(input.recipientId, 'notification:new', {
      id: n.id,
      subject: n.subject,
      body: n.body,
      requestId: n.requestId,
      payload: n.payload,
      createdAt: n.createdAt,
    });

    await this.prisma.notification.update({
      where: { id: n.id },
      data: { status: NotificationStatus.SENT, sentAt: new Date() },
    });
    return n;
  }

  async listForUser(userId: string, take = 50) {
    return this.prisma.notification.findMany({
      where: { recipientId: userId },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  async markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({
      where: { id, recipientId: userId },
      data: { status: NotificationStatus.READ, readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { recipientId: userId, status: { not: NotificationStatus.READ } },
      data: { status: NotificationStatus.READ, readAt: new Date() },
    });
  }

  async unreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { recipientId: userId, status: { not: NotificationStatus.READ } },
    });
  }

  // ---------------------------------------------------------------------------
  private async dispatchFromBusEvent(routingKey: string, payload: Record<string, unknown>) {
    try {
      const tenantId = payload.tenantId as string;
      const aggregateId = payload.aggregateId as string;

      if (routingKey === 'requests.created') {
        // Лайв-обновление списков у всех активных сессий тенанта
        this.gateway.emitToTenant(tenantId, 'request:created', payload);

        // Загружаем заявку для получения brigadeId и assignees
        const req = await this.prisma.request.findUnique({
          where: { id: aggregateId },
          include: {
            brigade: { include: { members: true } },
            assignees: true,
          },
        });
        if (!req) return;

        const recipients = new Set<string>();
        // Все члены подразделения
        if (req.brigade) {
          for (const m of req.brigade.members) recipients.add(m.userId);
        }
        // Назначенные исполнители
        for (const a of req.assignees) recipients.add(a.userId);

        for (const userId of recipients) {
          await this.send({
            tenantId, recipientId: userId, requestId: aggregateId,
            subject: 'Новая заявка на ваше подразделение',
            body: `Создана заявка ${req.number}: ${req.title}`,
            payload,
          });
        }
      } else if (routingKey === 'requests.assigned') {
        const p = payload.payload as { brigadeId: string; assigneeId?: string | null } | undefined;
        const brigadeId = (p?.brigadeId ?? (payload.brigadeId as string | undefined)) as string | undefined;
        const assigneeIds = (payload.assigneeIds as string[] | undefined) ?? [];

        // Лайв-обновление списков у всех в тенанте + конкретно бригаде
        this.gateway.emitToTenant(tenantId, 'request:assigned', payload);
        if (brigadeId) this.gateway.emitToBrigade(brigadeId, 'request:assigned', payload);

        // Получаем заявку для уведомления членов подразделения
        const req = await this.prisma.request.findUnique({
          where: { id: aggregateId },
          include: { brigade: { include: { members: true } } },
        });
        if (!req) return;

        const recipients = new Set<string>();
        if (req.brigade) {
          for (const m of req.brigade.members) recipients.add(m.userId);
        }
        for (const aid of assigneeIds) recipients.add(aid);

        for (const userId of recipients) {
          await this.send({
            tenantId, recipientId: userId, requestId: aggregateId,
            subject: 'Назначение на заявку',
            body: `Вашему подразделению назначена заявка ${req.number}: ${req.title}`,
            payload,
          });
        }
      } else if (routingKey === 'requests.state_changed') {
        // Лайв-обновление и страницы заявки, и всех списков (Dashboard, RequestsList, Map)
        this.gateway.emitToRequest(aggregateId, 'request:state_changed', payload);
        this.gateway.emitToTenant(tenantId, 'request:state_changed', payload);

        // Уведомления участникам
        const req = await this.prisma.request.findUnique({
          where: { id: aggregateId },
          include: {
            brigade: { include: { members: true } },
            assignees: true,
          },
        });
        if (!req) return;

        const p = payload.payload as { fromState: string; toState: string; by: string };
        const recipients = new Set<string>();
        if (req.brigade) for (const m of req.brigade.members) recipients.add(m.userId);
        for (const a of req.assignees) recipients.add(a.userId);
        if (req.reporterId) recipients.add(req.reporterId);
        recipients.delete(p.by);

        for (const userId of recipients) {
          await this.send({
            tenantId, recipientId: userId, requestId: aggregateId,
            subject: 'Статус заявки изменён',
            body: `Заявка ${req.number} переведена: ${p.fromState} → ${p.toState}`,
            payload,
          });
        }
      } else if (routingKey === 'requests.comment_added') {
        // Лайв-обновление страницы заявки + индикаторов
        this.gateway.emitToRequest(aggregateId, 'request:comment_added', payload);
        this.gateway.emitToTenant(tenantId, 'request:comment_added', payload);

        const req = await this.prisma.request.findUnique({
          where: { id: aggregateId },
          include: {
            brigade: { include: { members: true } },
            assignees: true,
          },
        });
        if (!req) return;

        const p = payload.payload as { authorId: string; commentId: string };
        const recipients = new Set<string>();
        if (req.brigade) for (const m of req.brigade.members) recipients.add(m.userId);
        for (const a of req.assignees) recipients.add(a.userId);
        if (req.reporterId) recipients.add(req.reporterId);
        recipients.delete(p.authorId);

        for (const userId of recipients) {
          await this.send({
            tenantId, recipientId: userId, requestId: aggregateId,
            subject: 'Новый комментарий к заявке',
            body: `Заявка ${req.number}: добавлен комментарий`,
            payload,
          });
        }
      } else if (routingKey === 'requests.schedule_changed') {
        this.gateway.emitToRequest(aggregateId, 'request:schedule_changed', payload);
        this.gateway.emitToTenant(tenantId, 'request:schedule_changed', payload);

        const req = await this.prisma.request.findUnique({
          where: { id: aggregateId },
          include: {
            brigade: { include: { members: true } },
            assignees: true,
          },
        });
        if (!req) return;

        const p = payload.payload as { by: string; scheduledAt?: string | null; reason?: string };
        const recipients = new Set<string>();
        if (req.brigade) for (const m of req.brigade.members) recipients.add(m.userId);
        for (const a of req.assignees) recipients.add(a.userId);
        if (req.reporterId) recipients.add(req.reporterId);
        recipients.delete(p.by);

        const when = p.scheduledAt
          ? new Date(p.scheduledAt).toLocaleString('ru-RU')
          : 'дата снята';

        for (const userId of recipients) {
          await this.send({
            tenantId, recipientId: userId, requestId: aggregateId,
            subject: 'Изменена дата выезда',
            body: `Заявка ${req.number}: выезд ${when}${p.reason ? ` (${p.reason})` : ''}`,
            payload,
          });
        }
      }
    } catch (err) {
      this.logger.error(`dispatchFromBusEvent: ${(err as Error).message}`);
    }
  }
}
