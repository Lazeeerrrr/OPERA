import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AbacPolicyService } from '../services/abac-policy.service';
import { JwtPayload } from '../services/token.service';

export const ABAC_POLICY_KEY = 'abacPolicy';
/** Декоратор для задания ABAC-политики на эндпоинт. */
export const AbacPolicy = (policy: object | string) => {
  return (_target: object, _key: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata(ABAC_POLICY_KEY, policy, descriptor.value);
    return descriptor;
  };
};

@Injectable()
export class AbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly abac: AbacPolicyService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const policy = this.reflector.get<object | string>(ABAC_POLICY_KEY, context.getHandler());
    if (!policy) return true;

    const req = context.switchToHttp().getRequest<{ user?: JwtPayload; params?: Record<string, string>; body?: Record<string, unknown> }>();
    const user = req.user;
    if (!user) throw new ForbiddenException('Authentication required');

    const allowed = this.abac.evaluate(policy as never, {
      subject: {
        id: user.sub,
        tenantId: user.tenantId,
        roles: user.roles,
        permissions: user.permissions,
      },
      resource: { ...(req.params ?? {}), ...(req.body ?? {}) },
      env: { now: Date.now() },
    });
    if (!allowed) throw new ForbiddenException('ABAC policy denied');
    return true;
  }
}
