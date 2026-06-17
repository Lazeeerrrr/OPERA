import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './services/token.service';
import { PasswordService } from './services/password.service';
import { AbacPolicyService } from './services/abac-policy.service';
import { TotpService } from './services/totp.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RbacGuard } from './guards/rbac.guard';
import { AbacGuard } from './guards/abac.guard';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: { expiresIn: cfg.get<string>('JWT_ACCESS_TTL') ?? '15m' },
      }),
    }),
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    PasswordService,
    AbacPolicyService,
    TotpService,
    JwtStrategy,
    RbacGuard,
    AbacGuard,
  ],
  exports: [AuthService, TokenService, PasswordService, AbacPolicyService, TotpService, RbacGuard, AbacGuard],
})
export class AuthModule {}
