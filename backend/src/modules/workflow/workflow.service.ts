import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@infrastructure/database/prisma.service';

@Injectable()
export class WorkflowService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    return this.prisma.workflowDefinition.findMany({
      where: { tenantId },
      include: { states: true, transitions: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async byId(tenantId: string, id: string) {
    const wf = await this.prisma.workflowDefinition.findFirst({
      where: { id, tenantId },
      include: {
        states: true,
        transitions: { include: { fromState: true, toState: true } },
      },
    });
    if (!wf) throw new NotFoundException('Workflow not found');
    return wf;
  }

  /**
   * Создание/обновление workflow целиком (states + transitions).
   * Используется визуальным редактором.
   */
  async upsertFromDefinition(input: {
    tenantId: string;
    code: string;
    name: string;
    initialStateCode: string;
    states: Array<{
      code: string;
      name: string;
      color?: string;
      icon?: string;
      isFinal?: boolean;
      onEnter?: unknown;
      onExit?: unknown;
    }>;
    transitions: Array<{
      from: string;
      to: string;
      event: string;
      guard?: unknown;
      actions?: unknown;
    }>;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const wf = await tx.workflowDefinition.upsert({
        where: { tenantId_code_version: { tenantId: input.tenantId, code: input.code, version: 1 } },
        update: {
          name: input.name,
          initialStateCode: input.initialStateCode,
          definition: { engine: 'xstate', version: 1 },
        },
        create: {
          tenantId: input.tenantId,
          code: input.code,
          name: input.name,
          initialStateCode: input.initialStateCode,
          definition: { engine: 'xstate', version: 1 },
        },
      });

      await tx.workflowTransition.deleteMany({ where: { workflowId: wf.id } });
      await tx.workflowState.deleteMany({ where: { workflowId: wf.id } });

      const stateIdByCode: Record<string, string> = {};
      for (const s of input.states) {
        const created = await tx.workflowState.create({
          data: {
            workflowId: wf.id,
            code: s.code,
            name: s.name,
            color: s.color,
            icon: s.icon,
            isFinal: !!s.isFinal,
            onEnter: (s.onEnter as object) ?? undefined,
            onExit: (s.onExit as object) ?? undefined,
          },
        });
        stateIdByCode[s.code] = created.id;
      }
      for (const t of input.transitions) {
        await tx.workflowTransition.create({
          data: {
            workflowId: wf.id,
            fromStateId: stateIdByCode[t.from],
            toStateId: stateIdByCode[t.to],
            eventCode: t.event,
            guard: (t.guard as object) ?? undefined,
            actions: (t.actions as object) ?? undefined,
          },
        });
      }

      return tx.workflowDefinition.findUniqueOrThrow({
        where: { id: wf.id },
        include: {
          states: true,
          transitions: { include: { fromState: true, toState: true } },
        },
      });
    });
  }
}
