import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@infrastructure/database/prisma.service';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_TERMINOLOGY,
  INDUSTRY_TEMPLATES,
  IndustryTemplate,
} from './industry-templates';

interface TenantSettings {
  timezone?: string;
  numberFormat?: string;
  /** Отрасль выбрана администратором — онбординг пройден. */
  onboardingCompleted?: boolean;
  /** Расширенная конфигурация активной отрасли (применяется к UI). */
  industryConfig?: {
    code: string;
    accentColor: string;
    secondaryColor: string;
    terminology: typeof DEFAULT_TERMINOLOGY;
    customFields: IndustryTemplate['defaultCustomFields'];
    suggestedRoles: IndustryTemplate['suggestedRoles'];
    appliedAt: string;
  };
  [key: string]: unknown;
}

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  // ===========================================================================
  // List / get
  // ===========================================================================
  async list() {
    return this.prisma.tenant.findMany({
      orderBy: { createdAt: 'asc' },
      select: { id: true, slug: true, name: true, industryTemplate: true, createdAt: true },
    });
  }

  async getById(id: string) {
    const t = await this.prisma.tenant.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Tenant not found');
    return t;
  }

  // ===========================================================================
  // Создание тенанта
  // ===========================================================================
  /** Создание тенанта и автоматическая инициализация по шаблону отрасли. */
  async create(input: { slug: string; name: string; industry: string }) {
    const template = INDUSTRY_TEMPLATES[input.industry];
    if (!template) throw new BadRequestException(`Unknown industry: ${input.industry}`);

    const tenant = await this.prisma.tenant.create({
      data: {
        slug: input.slug,
        name: input.name,
        industryTemplate: template.code,
        settings: this.buildSettings(template, true) as unknown as Prisma.InputJsonValue,
      },
    });

    await this.applyTemplateToTenant(tenant.id, template);
    return tenant;
  }

  // ===========================================================================
  // Список доступных отраслевых шаблонов (для онбординга)
  // ===========================================================================
  listIndustries() {
    return Object.values(INDUSTRY_TEMPLATES).map((t) => ({
      code: t.code,
      name: t.name,
      icon: t.icon,
      description: t.description,
      longDescription: t.longDescription,
      accentColor: t.accentColor,
      secondaryColor: t.secondaryColor,
      terminology: t.terminology,
      suggestedRoles: t.suggestedRoles.map((r) => ({ code: r.code, name: r.name, description: r.description })),
      requestTypes: t.defaultRequestTypes.map((r) => ({ code: r.code, name: r.name, color: r.color })),
      workflowStates: t.defaultWorkflowStates.map((s) => ({ code: s.code, name: s.name, color: s.color })),
      customFields: t.defaultCustomFields,
    }));
  }

  // ===========================================================================
  // Текущая конфигурация арендатора (для онбординга и адаптации UI)
  // ===========================================================================
  async getMyConfiguration(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const settings = (tenant.settings ?? {}) as TenantSettings;
    const config = settings.industryConfig;
    const onboardingCompleted = !!settings.onboardingCompleted;

    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      industryCode: tenant.industryTemplate ?? null,
      onboardingCompleted,
      accentColor: config?.accentColor ?? DEFAULT_ACCENT_COLOR,
      secondaryColor: config?.secondaryColor ?? DEFAULT_SECONDARY_COLOR,
      terminology: config?.terminology ?? DEFAULT_TERMINOLOGY,
      customFields: config?.customFields ?? [],
      suggestedRoles: config?.suggestedRoles ?? [],
      appliedAt: config?.appliedAt ?? null,
    };
  }

  // ===========================================================================
  // Применение / переключение отраслевого шаблона
  // ===========================================================================
  async applyIndustryTemplate(tenantId: string, industryCode: string) {
    const template = INDUSTRY_TEMPLATES[industryCode];
    if (!template) throw new BadRequestException(`Unknown industry: ${industryCode}`);

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');

    // Если отрасль действительно меняется (а не первый онбординг или повторное
    // применение того же шаблона) — чистим операционные данные предыдущей
    // конфигурации: заявки, типы, workflow. Иначе в новой отрасли будут
    // висеть «авария ВОЛС» и старые исполнители из предыдущей.
    const settingsRaw = (tenant.settings ?? {}) as TenantSettings;
    const previousCode = settingsRaw.industryConfig?.code ?? tenant.industryTemplate;
    const isSwitching = !!previousCode && previousCode !== template.code;

    if (isSwitching) {
      await this.purgeTenantOperationalData(tenantId);
    }

    // Обновляем tenant: industryTemplate + settings
    const newSettings = this.buildSettings(template, true, settingsRaw);
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        industryTemplate: template.code,
        settings: newSettings as unknown as Prisma.InputJsonValue,
      },
    });

    // Идемпотентно докатываем состояния, переходы и типы заявок.
    await this.applyTemplateToTenant(tenantId, template);

    return this.getMyConfiguration(tenantId);
  }

  /**
   * Полная очистка операционных данных арендатора перед применением новой
   * отрасли. Соблюдается порядок удаления, заданный внешними ключами схемы.
   * Заявки удаляются вместе со связанной историей, исполнителями, комментариями
   * и вложениями (через onDelete: Cascade).
   */
  private async purgeTenantOperationalData(tenantId: string) {
    await this.prisma.request.deleteMany({ where: { tenantId } });
    await this.prisma.requestType.deleteMany({ where: { tenantId } });
    const workflows = await this.prisma.workflowDefinition.findMany({
      where: { tenantId },
      select: { id: true },
    });
    for (const w of workflows) {
      await this.prisma.workflowTransition.deleteMany({ where: { workflowId: w.id } });
      await this.prisma.workflowState.deleteMany({ where: { workflowId: w.id } });
    }
    await this.prisma.workflowDefinition.deleteMany({ where: { tenantId } });
  }

  /** Закрыть онбординг без смены отрасли (на случай повторного входа). */
  async completeOnboarding(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const settings = (tenant.settings ?? {}) as TenantSettings;
    settings.onboardingCompleted = true;
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { settings: settings as unknown as Prisma.InputJsonValue },
    });
    return this.getMyConfiguration(tenantId);
  }

  // ===========================================================================
  // Типы заявок (для админ-панели и динамической формы)
  // ===========================================================================
  async listRequestTypes(tenantId: string) {
    return this.prisma.requestType.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, color: true, icon: true,
        slaResponseMin: true, slaResolveMin: true },
    });
  }

  async createRequestType(tenantId: string, input: {
    code: string; name: string; color?: string; icon?: string;
    slaResponseMin?: number; slaResolveMin?: number;
  }) {
    const workflow = await this.prisma.workflowDefinition.findFirst({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    return this.prisma.requestType.create({
      data: {
        tenantId,
        code: input.code,
        name: input.name,
        color: input.color,
        icon: input.icon,
        slaResponseMin: input.slaResponseMin,
        slaResolveMin: input.slaResolveMin,
        workflowId: workflow?.id,
      },
    });
  }

  async deleteRequestType(tenantId: string, id: string) {
    await this.prisma.requestType.deleteMany({ where: { id, tenantId } });
  }

  // ===========================================================================
  // Внутренние методы
  // ===========================================================================
  private buildSettings(
    template: IndustryTemplate,
    onboardingCompleted: boolean,
    previous?: TenantSettings | null,
  ): TenantSettings {
    const base: TenantSettings = {
      timezone: previous?.timezone ?? 'Europe/Moscow',
      numberFormat: previous?.numberFormat ?? 'REQ-{YYYY}-{seq:6}',
      onboardingCompleted,
      industryConfig: {
        code: template.code,
        accentColor: template.accentColor,
        secondaryColor: template.secondaryColor,
        terminology: template.terminology,
        customFields: template.defaultCustomFields,
        suggestedRoles: template.suggestedRoles,
        appliedAt: new Date().toISOString(),
      },
    };
    return base;
  }

  /**
   * Идемпотентное применение шаблона: создаются только те состояния, переходы
   * и типы заявок, которых ещё нет у арендатора. Это позволяет повторно
   * применять шаблон или переключаться между отраслями без нарушения
   * уникальных ограничений базы данных.
   */
  private async applyTemplateToTenant(tenantId: string, template: IndustryTemplate) {
    // 1. Workflow: один на арендатора, с code='default'.
    let workflow = await this.prisma.workflowDefinition.findFirst({
      where: { tenantId, code: 'default' },
    });
    if (!workflow) {
      workflow = await this.prisma.workflowDefinition.create({
        data: {
          tenantId,
          code: 'default',
          name: 'Стандартный жизненный цикл',
          initialStateCode: template.defaultWorkflowStates[0].code,
          definition: { engine: 'xstate', version: 1, industry: template.code },
        },
      });
    }

    // 2. Состояния — добавляем только новые.
    const existingStates = await this.prisma.workflowState.findMany({
      where: { workflowId: workflow.id },
      select: { id: true, code: true },
    });
    const stateIdByCode: Record<string, string> = {};
    for (const s of existingStates) stateIdByCode[s.code] = s.id;

    for (const s of template.defaultWorkflowStates) {
      if (stateIdByCode[s.code]) continue;
      const created = await this.prisma.workflowState.create({
        data: {
          workflowId: workflow.id,
          code: s.code,
          name: s.name,
          color: s.color,
          isFinal: !!s.isFinal,
        },
      });
      stateIdByCode[s.code] = created.id;
    }

    // 3. Переходы — добавляем только отсутствующие комбинации (from, to, event).
    for (const tr of template.defaultWorkflowTransitions) {
      const fromId = stateIdByCode[tr.fromState];
      const toId = stateIdByCode[tr.toState];
      if (!fromId || !toId) continue;
      const exists = await this.prisma.workflowTransition.findFirst({
        where: {
          workflowId: workflow.id,
          fromStateId: fromId,
          toStateId: toId,
          eventCode: tr.event,
        },
      });
      if (exists) continue;
      await this.prisma.workflowTransition.create({
        data: {
          workflowId: workflow.id,
          fromStateId: fromId,
          toStateId: toId,
          eventCode: tr.event,
          guard: tr.requiredRoles && tr.requiredRoles.length > 0
            ? ({ roles: tr.requiredRoles } as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });
    }

    // 4. Типы заявок — добавляем недостающие.
    const existingTypes = await this.prisma.requestType.findMany({
      where: { tenantId },
      select: { code: true },
    });
    const existingTypeCodes = new Set(existingTypes.map((t) => t.code));
    for (const rt of template.defaultRequestTypes) {
      if (existingTypeCodes.has(rt.code)) continue;
      await this.prisma.requestType.create({
        data: {
          tenantId,
          code: rt.code,
          name: rt.name,
          color: rt.color,
          workflowId: workflow.id,
          slaResponseMin: rt.slaResponseMin,
          slaResolveMin: rt.slaResolveMin,
        },
      });
    }
  }
}
