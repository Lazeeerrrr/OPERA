# Threat model (STRIDE) — OPERA

## Scope
Защищаем API + БД + WebSocket-канал. Внешний трафик — TLS.

## DFD

```mermaid
flowchart LR
    user((Пользователь))
    api[API NestJS]
    db[(PostgreSQL)]
    redis[(Redis)]
    mq[(RabbitMQ)]
    s3[(MinIO)]

    user -- TLS --> api
    api -- TLS --> db
    api -- TLS --> redis
    api -- TLS --> mq
    api -- TLS --> s3
```

## Угрозы по STRIDE

| Категория | Угроза | Уязвимость | Меры защиты |
|-----------|--------|------------|-------------|
| **Spoofing** | Подмена пользователя | Кража JWT | TLS, short TTL, refresh rotation, optional 2FA |
| **Tampering** | Подделка журнала аудита | Запись в БД | HMAC-цепочка, append-only, проверка integrity |
| **Repudiation** | Отрицание действия | Нет следов | AuditEvent с user/IP/UA + WORKFLOW_TRANSITION |
| **Information disclosure** | Утечка ПДн | SQL-инъекция, IDOR | Prisma (param queries), RBAC+ABAC, RLS (опц.) |
| **Denial of Service** | DoS API | Rate limit отсутствует | `@nestjs/throttler` + WAF + ingress rate limits |
| **Elevation of privilege** | Повышение до админа | Bug в guard | RBAC+ABAC, тесты `TC-RBAC-*`, code review |
