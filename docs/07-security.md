# 07. Информационная безопасность OPERA

> Документ описывает меры защиты информации в системе OPERA с учётом
> требований **ФЗ-152** «О персональных данных», **ГОСТ Р 56939-2016**
> «Защита информации. Разработка безопасного программного обеспечения»,
> рекомендаций **Приказа ФСТЭК России № 17**.

## 1. Контур безопасности

```mermaid
flowchart LR
    subgraph Internet
      U[Пользователь]
    end
    subgraph DMZ
      WAF[WAF / Reverse proxy<br/>NGINX + ModSecurity]
    end
    subgraph App[Контур приложения]
      API[API NestJS]
      WORK[Async workers]
    end
    subgraph Data[Защищённый контур данных]
      PG[(PostgreSQL TDE)]
      Redis[(Redis AUTH+TLS)]
      MQ[(RabbitMQ TLS)]
      S3[(MinIO SSE)]
    end

    U -- TLS1.3 --> WAF
    WAF -- mTLS --> API
    API --> WORK
    API -- TLS --> PG
    API -- TLS --> Redis
    API -- TLS --> MQ
    API -- TLS --> S3
```

## 2. Аутентификация

### 2.1. Базовая
- Логин по email + пароль.
- Хэш паролей **bcrypt** (cost ≥ 12), сольный.
- Парольная политика (см. `PasswordService.validateStrength`):
  - длина ≥ 12 символов;
  - верх/низ/цифра/спецсимвол;
  - блок-лист топ-100 утечек (опционально, через haveibeenpwned).

### 2.2. JWT и refresh
- Access-token: JWT HS256, TTL = 15 мин, в заголовке `Authorization: Bearer`.
- Refresh-token: JWT HS256, TTL = 30 дней; хранится **только хэш SHA-256** в БД (`RefreshToken.tokenHash`).
- Refresh rotation: при использовании старый помечается `revokedAt`, выдаётся новый.
- Обнаружение reuse: попытка использовать отозванный → массовый revoke всех токенов пользователя.

### 2.3. 2FA / MFA
- TOTP (RFC 6238) — опционально, флаг `User.twoFactorEnabled`.
- Резервные коды одноразовые (10 шт), хранятся в bcrypt-хэше.

### 2.4. Защита от brute-force
- После 5 неудачных попыток — блокировка `lockedUntil = now + 15 min`.
- Rate limit `@nestjs/throttler`: 120 req/min на IP.

## 3. Авторизация: RBAC + ABAC

### 3.1. RBAC
- Сущности: `Role`, `Permission`, `RolePermission`, `UserRole`.
- Permission-коды: `<context>:<resource>:<action>` (например, `requests:request:create`).
- Декораторы: `@RequirePermissions(...)` + `RbacGuard`.

### 3.2. ABAC
- Сервис `AbacPolicyService` оценивает JSON-выражения с операторами `eq/neq/in/in_subject_scope/matches`.
- Применяется:
  - в guards эндпоинтов (`@AbacPolicy(...)` + `AbacGuard`);
  - в `WorkflowTransition.guard` для условных переходов конечного автомата.

Пример выражения (разрешить переход только бригадиру, отвечающему за геозону):

```json
{
  "and": [
    { "subject": "roles", "op": "in", "value": "BRIGADIER" },
    { "resource": "geoZoneId", "op": "in_subject_scope", "value": "geoZones" }
  ]
}
```

## 4. Защита персональных данных (ФЗ-152)

| Требование ФЗ-152 | Реализация в OPERA |
|-------------------|--------------------|
| Согласие на обработку (ст. 9) | Чекбокс при регистрации, JSON в `User.encryptedPii` |
| Категории ПДн (ст. 10) | ФИО, e-mail, телефон — обычная категория. Координаты — частично специальная (трекинг сотрудников) |
| Право на доступ (ст. 14) | `GET /v1/users/me` с расширением; экспорт «о себе» в JSON |
| Право на забвение (ст. 14.1) | Soft-delete + scheduled job анонимизации после `ANONYMIZE_AFTER_DAYS` (по умолчанию 1825) |
| Локализация (ст. 18) | Postgres / MinIO разворачиваются на серверах в РФ |
| Журналирование (ст. 19) | `AuditEvent` фиксирует доступ, изменение и удаление |
| Уведомление РКН | Платформа поддерживает выгрузку отчёта формата «реестр операторов ПДн» |
| Шифрование при передаче | TLS 1.2+ (TLS 1.3 рекомендуется) |
| Шифрование при хранении | Field-level AES-256 (`PII_ENCRYPTION_KEY`), Postgres TDE опционально |
| Назначение ответственного | Раздел «Настройки → Безопасность → Назначить DPO» |

## 5. ГОСТ Р 56939-2016 (безопасная разработка)

| Процесс ГОСТ | Реализация |
|--------------|------------|
| Безопасные требования | Разделы 4.1.4 ТЗ + чек-лист OWASP ASVS Level 2 |
| Моделирование угроз | Threat model STRIDE — см. `docs/diagrams/threat-model.md` |
| Безопасная архитектура | DDD + минимальные привилегии + изоляция тенантов |
| Безопасное кодирование | ESLint security rules, code review, prettier |
| Анализ кода (SAST) | `npm audit`, `pnpm audit`, Semgrep в CI |
| Анализ зависимостей | Dependabot / Renovate, SBOM CycloneDX |
| Тестирование (DAST) | OWASP ZAP baseline scan в CI (nightly) |
| Управление инцидентами | Runbook + email-нотификации + RTO/RPO |
| Конфиденциальность | RBAC+ABAC + аудит + шифрование |
| Контроль изменений | Git, обязательные PR-ревью, защищённые ветки |

## 6. Журнал аудита

- Таблица `AuditEvent`: immutable, append-only.
- Каждая запись хранит `hash = HMAC(prevHash || JSON(entry), PII_ENCRYPTION_KEY)`.
- Проверка целостности — `GET /v1/audit/integrity`.
- Все security-события (LOGIN/LOGOUT/LOGIN_FAILED/PERMISSION_DENIED/WORKFLOW_TRANSITION) фиксируются автоматически.

## 7. Управление секретами

- В разработке — `.env` (исключён из git).
- В production — Kubernetes Secrets, Vault, AWS KMS или SOPS.
- Никогда не логируются (Pino redact-fields: `req.headers.authorization`, `*.password`, `*.passwordHash`).

## 8. Защита от типовых атак (OWASP Top 10:2021)

| Уязвимость | Защита OPERA |
|-----------|---------------|
| A01 Broken Access Control | RBAC + ABAC + JWT verify |
| A02 Cryptographic Failures | bcrypt-12, AES-256, TLS 1.3, HMAC-цепочка |
| A03 Injection | Prisma — параметризованные запросы; class-validator |
| A04 Insecure Design | DDD-аналитика, threat-modeling |
| A05 Security Misconfiguration | helmet(), CSP, security-headers; ENV-валидация |
| A06 Vulnerable Components | dependabot, lockfile, `npm audit` в CI |
| A07 Identification & Auth Failures | refresh rotation, lockout, 2FA |
| A08 Software & Data Integrity | HMAC-журнал, подписи артефактов CI (cosign) |
| A09 Security Logging Failures | Pino structured logs + persistent AuditEvent |
| A10 Server-Side Request Forgery | URL-allowlist при выполнении webhooks |

## 9. План реагирования на инциденты (IR)

1. **Detection.** SIEM/алерт Grafana → on-call инженер.
2. **Triage.** Через 15 мин определить степень: P1 (утечка ПДн) / P2 / P3.
3. **Containment.** Отозвать токены затронутых пользователей: `revokeAllForUser`.
4. **Eradication.** Закрыть уязвимость, обновить компоненты.
5. **Recovery.** Восстановление БД, ротация ключей, ре-аудит.
6. **Lessons learned.** Post-mortem ≤ 5 рабочих дней.

При утечке ПДн уведомление РКН — в течение 24 часов (ст. 21 ФЗ-152).
