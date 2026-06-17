import { Injectable } from '@nestjs/common';

/**
 * Сервис ABAC: Attribute-Based Access Control.
 *
 * Использует mini-DSL в формате JSON для оценки условий. Пример выражения:
 *
 *   {
 *     "and": [
 *       { "subject": "role", "op": "in", "value": ["DISPATCHER","TENANT_ADMIN"] },
 *       { "resource": "geoZoneId", "op": "in_subject_scope", "value": "geoZones" }
 *     ]
 *   }
 *
 * subject — атрибут пользователя (роль, тенант, scope),
 * resource — атрибут запрашиваемого ресурса (id, owner, geoZone и т.д.),
 * env — атрибут окружения (время, ip, geo).
 *
 * Алгоритм: short-circuit AND/OR/NOT + сравнение операторов.
 */
export interface AbacContext {
  subject: {
    id: string;
    tenantId: string;
    roles: string[];
    permissions: string[];
    scope?: Record<string, unknown>;
  };
  resource?: Record<string, unknown>;
  env?: Record<string, unknown>;
}

type AbacRule =
  | { and: AbacRule[] }
  | { or: AbacRule[] }
  | { not: AbacRule }
  | { subject: string; op: AbacOp; value: unknown }
  | { resource: string; op: AbacOp; value: unknown }
  | { env: string; op: AbacOp; value: unknown };

type AbacOp =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'nin'
  | 'in_subject_scope'
  | 'matches';

@Injectable()
export class AbacPolicyService {
  evaluate(rule: AbacRule | string | null | undefined, ctx: AbacContext): boolean {
    if (!rule) return true;
    const parsed: AbacRule = typeof rule === 'string' ? (JSON.parse(rule) as AbacRule) : rule;
    return this.evalRule(parsed, ctx);
  }

  private evalRule(rule: AbacRule, ctx: AbacContext): boolean {
    if ('and' in rule) return rule.and.every((r) => this.evalRule(r, ctx));
    if ('or' in rule) return rule.or.some((r) => this.evalRule(r, ctx));
    if ('not' in rule) return !this.evalRule(rule.not, ctx);

    let attr: unknown;
    if ('subject' in rule) attr = this.getPath(ctx.subject, rule.subject);
    else if ('resource' in rule) attr = this.getPath(ctx.resource ?? {}, rule.resource);
    else if ('env' in rule) attr = this.getPath(ctx.env ?? {}, rule.env);

    const value = (rule as { value: unknown }).value;
    return this.cmp((rule as { op: AbacOp }).op, attr, value, ctx);
  }

  private cmp(op: AbacOp, a: unknown, b: unknown, ctx: AbacContext): boolean {
    switch (op) {
      case 'eq': return a === b;
      case 'neq': return a !== b;
      case 'gt': return (a as number) > (b as number);
      case 'gte': return (a as number) >= (b as number);
      case 'lt': return (a as number) < (b as number);
      case 'lte': return (a as number) <= (b as number);
      case 'in':
        return Array.isArray(b) && (b as unknown[]).includes(a);
      case 'nin':
        return Array.isArray(b) && !(b as unknown[]).includes(a);
      case 'matches':
        return typeof a === 'string' && new RegExp(b as string).test(a);
      case 'in_subject_scope': {
        const scopeKey = b as string;
        const scopeValues = (ctx.subject.scope?.[scopeKey] as unknown[]) ?? [];
        return scopeValues.includes(a);
      }
      default:
        return false;
    }
  }

  private getPath(obj: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, p) => {
      if (acc && typeof acc === 'object' && p in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[p];
      }
      return undefined;
    }, obj);
  }
}
