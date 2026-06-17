import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from '../services/token.service';

export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext): unknown => {
    const req = ctx.switchToHttp().getRequest<{ user: JwtPayload }>();
    return data ? req.user?.[data] : req.user;
  },
);
