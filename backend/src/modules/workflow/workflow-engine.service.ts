import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';
import { AbacPolicyService } from '../auth/services/abac-policy.service';

/**
 * Движок выполнения конечного автомата (workflow).
 *
 * При попытке перейти в новое состояние:
 *   1. Загружает определение workflow для заявки.
 *   2. Ищет переход (from → to) по eventCode.
 *   3. Проверяет guard (ABAC-условие).
 *   4. Выполняет actions (webhook, notification, etc).
 *   5. Возвращает новый код состояния.
 *
 * Сам движок stateless и detached от Request — это позволяет переиспользовать
 * его в Dispatch, Approval, любой другой сущности с lifecycle.
 */
export interface TransitionContext {
  /** Текущее состояние агрегата. */
  currentState: string;
  /** Триггер. */
  event: string;
  /** Идентификатор тенанта. */
  tenantId: string;
  /** Контекст ABAC. */
  subject: {
    id: string;
    tenantId: string;
    roles: string[];
    permissions: string[];
    scope?: Record<string, unknown>;
  };
  /** Атрибуты ресурса (например, Request). */
  resource?: Record<string, unknown>;
}

export interface TransitionResult {
  toState: string;
  fromState: string;
  actions: unknown[];
}

@Injectable()
export class WorkflowEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abac: AbacPolicyService,
  ) {}

  async transition(workflowId: string, ctx: TransitionContext): Promise<TransitionResult> {
    const wf = await this.prisma.workflowDefinition.findUnique({
      where: { id: workflowId },
      include: {
        states: true,
        transitions: { include: { fromState: true, toState: true } },
      },
    });
    if (!wf) throw new NotFoundException('Workflow not found');
    if (wf.tenantId !== ctx.tenantId) throw new BadRequestException('Cross-tenant workflow');

    const fromState = wf.states.find((s) => s.code === ctx.currentState);
    if (!fromState) throw new BadRequestException(`Unknown current state: ${ctx.currentState}`);

    const candidate = wf.transitions.find(
      (t) => t.fromStateId === fromState.id && t.eventCode === ctx.event,
    );
    if (!candidate) {
      throw new BadRequestException(
        `Transition not allowed: ${ctx.currentState} → ? on event ${ctx.event}`,
      );
    }

    if (candidate.guard) {
      const allowed = this.abac.evaluate(candidate.guard as never, {
        subject: ctx.subject,
        resource: ctx.resource,
      });
      if (!allowed) {
        throw new BadRequestException(
          `Transition guard rejected: ${ctx.currentState} →(${ctx.event}) ${candidate.toState.code}`,
        );
      }
    }

    return {
      fromState: fromState.code,
      toState: candidate.toState.code,
      actions: Array.isArray(candidate.actions) ? (candidate.actions as unknown[]) : [],
    };
  }

  /** Возможные события из текущего состояния (для UI). */
  async availableTransitions(workflowId: string, currentState: string) {
    const wf = await this.prisma.workflowDefinition.findUnique({
      where: { id: workflowId },
      include: {
        states: true,
        transitions: { include: { fromState: true, toState: true } },
      },
    });
    if (!wf) return [];
    return wf.transitions
      .filter((t) => t.fromState.code === currentState)
      .map((t) => ({
        eventCode: t.eventCode,
        toState: { code: t.toState.code, name: t.toState.name, color: t.toState.color },
      }));
  }
}
