import { DomainEvent } from '@common/domain/domain-event';
import { RequestPriority } from '@prisma/client';

export interface RequestCreatedPayload {
  number: string;
  title: string;
  typeId: string;
  priority: RequestPriority;
  reporterId?: string | null;
  geoZoneId?: string | null;
}

export class RequestCreatedEvent extends DomainEvent<RequestCreatedPayload> {
  readonly eventType = 'RequestCreated';
  readonly aggregateType = 'Request';
}

export interface RequestAssignedPayload {
  brigadeId: string;
  assigneeId?: string | null;
  by: string;
}

export class RequestAssignedEvent extends DomainEvent<RequestAssignedPayload> {
  readonly eventType = 'RequestAssigned';
  readonly aggregateType = 'Request';
}

export interface RequestStateChangedPayload {
  fromState: string;
  toState: string;
  eventCode: string;
  by: string;
  reason?: string;
}

export class RequestStateChangedEvent extends DomainEvent<RequestStateChangedPayload> {
  readonly eventType = 'RequestStateChanged';
  readonly aggregateType = 'Request';
}

export interface RequestCommentAddedPayload {
  commentId: string;
  authorId: string;
  isInternal: boolean;
}

export class RequestCommentAddedEvent extends DomainEvent<RequestCommentAddedPayload> {
  readonly eventType = 'RequestCommentAdded';
  readonly aggregateType = 'Request';
}

export interface RequestScheduleChangedPayload {
  scheduledAt?: string | null;
  deadlineAt?: string | null;
  previousScheduledAt?: string | null;
  previousDeadlineAt?: string | null;
  by: string;
  reason?: string;
}

export class RequestScheduleChangedEvent extends DomainEvent<RequestScheduleChangedPayload> {
  readonly eventType = 'RequestScheduleChanged';
  readonly aggregateType = 'Request';
}
