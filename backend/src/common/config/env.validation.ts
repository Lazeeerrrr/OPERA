import * as Joi from 'joi';

/**
 * Валидация переменных окружения.
 * Запускается ConfigModule.forRoot({ validate: validateEnv }).
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const schema = Joi.object({
    NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
    TZ: Joi.string().default('Europe/Moscow'),

    BACKEND_PORT: Joi.number().port().default(3000),
    BACKEND_HOST: Joi.string().default('0.0.0.0'),
    BACKEND_GLOBAL_PREFIX: Joi.string().default('api'),
    BACKEND_LOG_LEVEL: Joi.string()
      .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace')
      .default('info'),
    BACKEND_CORS_ORIGINS: Joi.string().default('http://localhost:5173'),

    DATABASE_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).required(),
    REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).required(),
    RABBITMQ_URL: Joi.string().uri({ scheme: ['amqp', 'amqps'] }).required(),

    MINIO_ENDPOINT: Joi.string().required(),
    MINIO_PORT: Joi.number().port().default(9000),
    MINIO_ROOT_USER: Joi.string().required(),
    MINIO_ROOT_PASSWORD: Joi.string().min(8).required(),
    MINIO_REGION: Joi.string().default('us-east-1'),
    MINIO_BUCKET_FILES: Joi.string().default('opera-files'),
    MINIO_BUCKET_REPORTS: Joi.string().default('opera-reports'),
    MINIO_USE_SSL: Joi.boolean().default(false),

    JWT_ACCESS_SECRET: Joi.string().min(32).required(),
    JWT_REFRESH_SECRET: Joi.string().min(32).required(),
    JWT_ACCESS_TTL: Joi.string().default('15m'),
    JWT_REFRESH_TTL: Joi.string().default('30d'),
    PASSWORD_SALT_ROUNDS: Joi.number().integer().min(8).max(15).default(12),
    ENABLE_2FA: Joi.boolean().default(false),

    AUDIT_LOG_RETENTION_DAYS: Joi.number().integer().min(30).default(365),
    PII_ENCRYPTION_KEY: Joi.string().min(16).required(),
    ANONYMIZE_AFTER_DAYS: Joi.number().integer().min(180).default(1825),
  }).unknown(true);

  const { value, error } = schema.validate(config, { abortEarly: false, convert: true });
  if (error) {
    throw new Error(`Invalid environment configuration:\n${error.message}`);
  }
  return value;
}
