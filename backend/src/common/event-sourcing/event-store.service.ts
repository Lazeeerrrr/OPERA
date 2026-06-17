import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';
import { IDomainEvent } from '../domain/domain-event';

/**
 * Журнал доменных событий (Event Sourcing).
 *
 * Все доменные события записываются в таблицу `DomainEvent`,
 * что позволяет:
 *   - реконструировать состояние агрегата;
 *   - аудировать историю изменений;
 *   - реализовывать projections для read-моделей.
 */
@Injectable()
export class EventStoreService {
  private readonly logger = new Logger(EventStoreService.name);

  constructor(private readonly prisma: PrismaService) {}

  async append(tenantId: string | null, event: IDomainEvent): Promise<void> {
    await this.prisma.domainEvent.create({
      data: {
        tenantId: tenantId ?? undefined,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        eventVersion: event.version,
        payload: event.payload as object,
        metadata: (event.metadata as object) ?? undefined,
        occurredAt: event.occurredAt,
      },
    });
    this.logger.debug(`[ES] ${event.aggregateType}/${event.eventType} → ${event.aggregateId}`);
  }

  async appendBatch(tenantId: string | null, events: IDomainEvent[]): Promise<void> {
    if (events.length === 0) return;
    await this.prisma.domainEvent.createMany({
      data: events.map((event) => ({
        tenantId: tenantId ?? undefined,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        eventVersion: event.version,
        payload: event.payload as object,
        metadata: (event.metadata as object) ?? undefined,
        occurredAt: event.occurredAt,
      })),
    });
  }

  async loadStream(aggregateType: string, aggregateId: string): Promise<IDomainEvent[]> {
    const rows = await this.prisma.domainEvent.findMany({
      where: { aggregateType, aggregateId },
      orderBy: { sequence: 'asc' },
    });
    return rows.map<IDomainEvent>((r) => ({
      eventId: r.id,
      eventType: r.eventType,
      aggregateId: r.aggregateId,
      aggregateType: r.aggregateType,
      occurredAt: r.occurredAt,
      version: r.eventVersion,
      payload: r.payload,
      metadata: (r.metadata as Record<string, unknown>) ?? undefined,
    }));
  }
}
