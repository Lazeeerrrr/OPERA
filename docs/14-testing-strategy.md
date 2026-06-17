# 14. Стратегия тестирования

Опирается на ISO/IEC/IEEE 29119 «Software testing».

## 1. Пирамида тестов

```text
                    ┌──────────────┐
                    │   E2E (5%)   │   Playwright
                    ├──────────────┤
                    │ Integration  │   supertest + Postgres testcontainers
                    │    (20%)     │
                    ├──────────────┤
                    │  Component   │   Vitest + Testing Library
                    │    (15%)     │
                    ├──────────────┤
                    │   Unit       │   Jest, Vitest
                    │   (60%)      │
                    └──────────────┘
```

## 2. Целевые показатели покрытия

| Слой         | Покрытие |
|--------------|----------|
| Backend overall | ≥ 80 % |
| `auth`, `workflow`, `requests` (ядро) | ≥ 90 % |
| `analytics`, `reports` | ≥ 70 % |
| Frontend overall | ≥ 70 % |

## 3. Виды тестов

### 3.1. Юнит-тесты (backend)

```ts
// backend/src/modules/requests/domain/sla.service.spec.ts
import { SlaService } from './sla.service';

describe('SlaService', () => {
  const service = new SlaService();
  it('computes deadlines correctly', () => {
    const r = service.computeDeadlines({
      createdAt: new Date('2026-01-01T00:00:00Z'),
      slaResponseMin: 15,
      slaResolveMin: 240,
    });
    expect(r.responseDue?.toISOString()).toBe('2026-01-01T00:15:00.000Z');
    expect(r.resolveDue?.toISOString()).toBe('2026-01-01T04:00:00.000Z');
  });
});
```

### 3.2. Тесты конечного автомата

- Каждый разрешённый переход — отдельный test case.
- Каждый запрещённый переход — отдельный negative case.
- Guard ABAC: матрица «роль × состояние × event».

### 3.3. Интеграционные тесты

Через `@nestjs/testing` + `supertest` поверх контейнера PostgreSQL
(`testcontainers`).

### 3.4. E2E тесты

Playwright-сценарии:

- `LoginAsDispatcher.spec.ts` — авторизация и просмотр дашборда.
- `CreateRequestAndAssignBrigade.spec.ts` — полный happy-path.
- `WorkflowTransitionRejectedByGuard.spec.ts` — проверка ABAC.

### 3.5. Нагрузочное тестирование

`k6` сценарии в `tests/load/`:

```js
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = { vus: 100, duration: '5m' };
export default function () {
  const r = http.get('http://localhost:3000/api/v1/requests', {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
  });
  check(r, { 'status 200': (res) => res.status === 200 });
  sleep(1);
}
```

Цели:
- p95 latency `< 500 ms` при 1000 RPS на чтении.
- ≥ 5000 одновременных WebSocket-клиентов.

### 3.6. Тестирование безопасности

- `npm audit` / `pnpm audit` в CI;
- Semgrep + ESLint security rules;
- OWASP ZAP baseline scan nightly;
- Ручной penetration test 1 раз в год.

### 3.7. Тесты документации

- Markdown-линтер (`markdownlint`).
- Mermaid syntax check (`@mermaid-js/mermaid-cli --validate`).
- Spectral lint OpenAPI (`@stoplight/spectral`).

## 4. Тест-кейсы (выдержка)

| ID | Сценарий | Ожидаемый результат |
|----|----------|---------------------|
| TC-AUTH-01 | Успешный логин валидным пользователем | 200, токены, AuditEvent LOGIN |
| TC-AUTH-02 | Логин с неверным паролем | 401, AuditEvent LOGIN_FAILED |
| TC-AUTH-03 | 5 ошибок подряд | 403 lockout, lockedUntil ≠ null |
| TC-AUTH-04 | Refresh с отозванным токеном | 401, revoke всех токенов |
| TC-RBAC-01 | DISPATCHER создаёт заявку | 200 |
| TC-RBAC-02 | FIELD пытается создать заявку | 403 |
| TC-ABAC-01 | Бригадир закрывает заявку своей бригады | 200 |
| TC-ABAC-02 | Бригадир пытается закрыть заявку чужой бригады | 403/400 |
| TC-REQ-01 | Создание с координатами → определение зоны | geoZoneId заполнен |
| TC-REQ-02 | Уникальный номер заявки | формат REQ-YYYY-NNNNNN, без коллизий |
| TC-WF-01 | Переход CREATED → ASSIGNED по ASSIGN | OK |
| TC-WF-02 | Переход CREATED → IN_PROGRESS (нет ребра) | 400 |
| TC-SLA-01 | Заявка с истёкшим SLA | флаг slaBreached, нотификация менеджеру |
| TC-AUDIT-01 | Все CRUD-операции пишутся в AuditEvent | количество записей в БД соответствует ожиданиям |
| TC-AUDIT-02 | Подмена записи в AuditEvent | integrity-check возвращает ok:false |

## 5. Continuous Testing в CI

CI-pipeline (`.github/workflows/ci.yml`) запускает:

1. `lint` (ESLint + Prettier + Markdown).
2. `test:unit` (Jest + Vitest).
3. `test:integration` (Testcontainers).
4. `audit` (pnpm audit, Semgrep).
5. `build` (Docker images).
6. `scan` (Trivy image scan).
7. (опционально) `test:e2e` (Playwright).
8. (опционально) `test:load` (k6) — ночной.

Сборка блокируется при наличии **HIGH** или **CRITICAL** уязвимостей.
