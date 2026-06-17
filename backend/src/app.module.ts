import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { TerminusModule } from '@nestjs/terminus';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { validateEnv } from './common/config/env.validation';

import { PrismaModule } from './infrastructure/database/prisma.module';
import { RedisModule } from './infrastructure/cache/redis.module';
import { MessagingModule } from './infrastructure/messaging/messaging.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { MetricsModule } from './infrastructure/metrics/metrics.module';
import { MailModule } from './infrastructure/mail/mail.module';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { RequestsModule } from './modules/requests/requests.module';
import { WorkflowModule } from './modules/workflow/workflow.module';
import { BrigadesModule } from './modules/brigades/brigades.module';
import { DispatchesModule } from './modules/dispatches/dispatches.module';
import { GeoZonesModule } from './modules/geozones/geozones.module';
import { TimeTrackingModule } from './modules/time-tracking/time-tracking.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { FilesModule } from './modules/files/files.module';
import { AuditModule } from './modules/audit/audit.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.BACKEND_LOG_LEVEL ?? 'info',
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: true, colorize: true } }
            : undefined,
        redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
      },
    }),
    CqrsModule.forRoot(),
    EventEmitterModule.forRoot({ wildcard: true, delimiter: '.' }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 600 }], // 10 req/sec
      skipIf: (ctx) => {
        const req = ctx.switchToHttp().getRequest();
        const url: string = req.originalUrl ?? req.url ?? '';
        // Системные endpoint-ы Prometheus / health-check / Socket.IO
        return (
          url.startsWith('/api/health') ||
          url.startsWith('/api/metrics') ||
          url.startsWith('/ws') ||
          url.startsWith('/socket.io')
        );
      },
    }),
    TerminusModule,

    // Инфраструктура
    PrismaModule,
    RedisModule,
    MessagingModule,
    StorageModule,
    MetricsModule,
    MailModule,

    // Доменные модули
    AuthModule,
    UsersModule,
    TenantsModule,
    RequestsModule,
    WorkflowModule,
    BrigadesModule,
    DispatchesModule,
    GeoZonesModule,
    TimeTrackingModule,
    ReportsModule,
    AnalyticsModule,
    NotificationsModule,
    FilesModule,
    AuditModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
