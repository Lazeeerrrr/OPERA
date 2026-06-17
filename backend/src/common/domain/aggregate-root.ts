import { randomUUID } from 'node:crypto';
import { IDomainEvent } from './domain-event';

/**
 * Базовый класс агрегата (DDD).
 *
 * Накапливает доменные события, которые публикуются через EventBus
 * после успешной фиксации транзакции.
 */
export abstract class AggregateRoot<TId = string> {
  protected readonly _id: TId;
  private _domainEvents: IDomainEvent[] = [];
  private _version = 0;

  constructor(id?: TId) {
    this._id = (id ?? (randomUUID() as unknown as TId)) as TId;
  }

  get id(): TId {
    return this._id;
  }

  get version(): number {
    return this._version;
  }

  /** Применить событие и инкрементировать версию (Event Sourcing replay). */
  protected apply(event: IDomainEvent, isFromHistory = false): void {
    const handler = (this as unknown as Record<string, (e: IDomainEvent) => void>)[
      `on${event.eventType}`
    ];
    if (typeof handler === 'function') {
      handler.call(this, event);
    }
    this._version += 1;
    if (!isFromHistory) {
      this._domainEvents.push(event);
    }
  }

  /** Возвращает и очищает не опубликованные события. */
  pullDomainEvents(): IDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents = [];
    return events;
  }

  /** Восстановить состояние из истории событий. */
  loadFromHistory(events: IDomainEvent[]): void {
    events.forEach((e) => this.apply(e, true));
  }
}
