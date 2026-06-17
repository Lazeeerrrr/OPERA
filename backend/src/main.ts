/**
 * OPERA — точка входа Backend.
 */
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import compression from 'compression';

import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const prefix = process.env.BACKEND_GLOBAL_PREFIX ?? 'api';
  app.setGlobalPrefix(prefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(compression());

  app.enableCors({
    origin: (process.env.BACKEND_CORS_ORIGINS ?? '*')
      .split(',')
      .map((s) => s.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformResponseInterceptor());

  // ---- OpenAPI / Swagger ----------------------------------------------------
  const swaggerConfig = new DocumentBuilder()
    .setTitle('OPERA API')
    .setDescription(
      'Многоотраслевая платформа оперативного планирования, выездов, ' +
        'управления задачами, аналитики и контроля нагрузки. ' +
        'REST API соответствует спецификации OpenAPI 3.1.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .addTag('auth', 'Аутентификация и токены')
    .addTag('tenants', 'Арендаторы и отраслевые шаблоны')
    .addTag('users', 'Пользователи и роли')
    .addTag('requests', 'Заявки и их жизненный цикл')
    .addTag('workflow', 'Конструктор конечных автоматов')
    .addTag('dispatch', 'Выезды и бригады')
    .addTag('brigades', 'Бригады')
    .addTag('geozones', 'Геозоны и GIS')
    .addTag('time-tracking', 'Учёт рабочего времени')
    .addTag('reports', 'Отчёты PDF/Excel')
    .addTag('analytics', 'Аналитика и KPI')
    .addTag('notifications', 'Уведомления')
    .addTag('files', 'Вложения и хранилище')
    .addTag('audit', 'Журнал аудита (ФЗ-152)')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${prefix}/docs`, app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = Number(process.env.BACKEND_PORT ?? 3000);
  const host = process.env.BACKEND_HOST ?? '0.0.0.0';
  await app.listen(port, host);

  // eslint-disable-next-line no-console
  console.log(`🚀 OPERA backend up on http://${host}:${port}/${prefix}`);
}

void bootstrap();
