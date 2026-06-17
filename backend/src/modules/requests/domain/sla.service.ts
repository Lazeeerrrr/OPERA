import { Injectable } from '@nestjs/common';

/**
 * SLA-калькулятор: вычисляет дедлайны "ответа" и "решения" по типу заявки.
 *
 * Календарь рабочего времени намеренно опущен в MVP, но архитектура
 * предусматривает плагин WorkCalendarService (для отрасли construction).
 */
@Injectable()
export class SlaService {
  computeDeadlines(input: {
    createdAt: Date;
    slaResponseMin?: number | null;
    slaResolveMin?: number | null;
  }): { responseDue?: Date; resolveDue?: Date } {
    const result: { responseDue?: Date; resolveDue?: Date } = {};
    if (input.slaResponseMin) {
      result.responseDue = new Date(input.createdAt.getTime() + input.slaResponseMin * 60_000);
    }
    if (input.slaResolveMin) {
      result.resolveDue = new Date(input.createdAt.getTime() + input.slaResolveMin * 60_000);
    }
    return result;
  }

  isBreached(deadline?: Date | null, now: Date = new Date()): boolean {
    return !!deadline && deadline < now;
  }
}
