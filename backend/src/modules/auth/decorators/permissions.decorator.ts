import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Декоратор для требований RBAC-разрешений.
 *
 * @example
 *   @RequirePermissions('requests:request:create')
 *   @Post()
 *   create(...) {}
 */
export const RequirePermissions = (
  ...permissions: string[]
): MethodDecorator & ClassDecorator => SetMetadata(PERMISSIONS_KEY, permissions);
