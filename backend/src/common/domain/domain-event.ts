import { randomUUID } from 'node:crypto';

/**
 * Базовый интерфейс доменного события для Event Sourcing.
 */
export interface IDomainEvent<TPayload = unknown> {
  readonly eventId: string;
  readonly eventType: string;
  readonly aggregateId: string;
  readonly aggregateType: string;
  readonly occurredAt: Date;
  readonly version: number;
  readonly payload: TPayload;
  readonly metadata?: Record<string, unknown>;
}

export abstract class DomainEvent<TPayload = unknown> implements IDomainEvent<TPayload> {
  readonly eventId: string;
  readonly occurredAt: Date;
  readonly version: number;

  abstract readonly eventType: string;
  abstract readonly aggregateType: string;

  constructor(
    readonly aggregateId: string,
    readonly payload: TPayload,
    readonly metadata?: Record<string, unknown>,
    version = 1,
  ) {
    this.eventId = randomUUID();
    this.occurredAt = new Date();
    this.version = version;
  }
}
