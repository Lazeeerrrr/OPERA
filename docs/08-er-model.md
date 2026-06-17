# 08. ER-модель данных OPERA

> Логическая модель данных. Полный машиночитаемый источник — Prisma-схема:
> [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).

## 1. Обзор bounded contexts

```mermaid
erDiagram
    Tenant ||--o{ User : has
    Tenant ||--o{ Brigade : has
    Tenant ||--o{ Request : has
    Tenant ||--o{ WorkflowDefinition : has
    Tenant ||--o{ GeoZone : has
    Tenant ||--o{ RequestType : has
    Tenant ||--o{ CustomField : has
    Tenant ||--o{ Report : has
    Tenant ||--o{ AuditEvent : has
    Tenant ||--o{ DomainEvent : has
    Tenant ||--o{ Notification : has

    User ||--o{ UserRole : has
    Role ||--o{ UserRole : has
    Role ||--o{ RolePermission : has
    Permission ||--o{ RolePermission : has
    User ||--o{ RefreshToken : owns
    User ||--o{ AuditEvent : produces
    User ||--o{ Comment : authors
    User ||--o{ Attachment : uploads
    User ||--o{ TimeEntry : logs

    RequestType ||--o{ Request : classifies
    RequestType ||--o{ CustomField : extends
    RequestType }o--|| WorkflowDefinition : uses

    WorkflowDefinition ||--o{ WorkflowState : contains
    WorkflowDefinition ||--o{ WorkflowTransition : contains
    WorkflowState  ||--o{ WorkflowTransition : from
    WorkflowState  ||--o{ WorkflowTransition : to

    Brigade ||--o{ BrigadeMember : composes
    User    ||--o{ BrigadeMember : participates
    Brigade ||--o{ Dispatch : assigned
    Brigade }o--o| GeoZone : home

    Request ||--o{ RequestStatusHistory : history
    Request ||--o{ Comment : comments
    Request ||--o{ Attachment : attachments
    Request ||--o{ Dispatch : dispatches
    Request ||--o{ TimeEntry : timers
    Request ||--o{ Notification : notifications
    Request }o--o| GeoZone : in
    Request }o--o| User : assignee
    Request }o--o| User : reporter
    Request }o--|| Request : parent
    Request }o--|| WorkflowDefinition : uses

    Dispatch ||--o{ DispatchTimeline : timeline
    Dispatch ||--o{ TimeEntry : timers

    ReportTemplate ||--o{ Report : instances
```

## 2. Ключевые сущности

### 2.1. Security / IAM

| Таблица | PK | Назначение |
|---------|----|------------|
| Tenant | id uuid | Арендатор (организация) |
| User | id uuid | Учётная запись пользователя |
| Role | id uuid | Системная или пользовательская роль |
| Permission | id uuid | Атомарное право |
| UserRole | (userId, roleId) | Связь many-to-many |
| RolePermission | (roleId, permissionId) | Связь many-to-many |
| RefreshToken | id uuid | Активные refresh-токены пользователя |
| AuditEvent | id uuid | Запись журнала аудита с HMAC-цепочкой |

### 2.2. Catalog & Workflow

| Таблица | PK | Назначение |
|---------|----|------------|
| RequestType | id uuid | Тип заявки (отрасль-специфичный) |
| CustomField | id uuid | Кастомное поле формы заявки |
| WorkflowDefinition | id uuid | Версия конечного автомата |
| WorkflowState | id uuid | Состояние |
| WorkflowTransition | id uuid | Переход + guard + actions |

### 2.3. Requests (ядро)

| Таблица | PK | Назначение |
|---------|----|------------|
| Request | id uuid | Заявка |
| RequestStatusHistory | id uuid | История смены состояний (для аудита и UI) |
| Comment | id uuid | Комментарий к заявке |
| Attachment | id uuid | Файл (фото/видео/документ) |

### 2.4. Dispatch & Brigades

| Таблица | PK | Назначение |
|---------|----|------------|
| Brigade | id uuid | Бригада |
| BrigadeMember | (brigadeId, userId) | Состав |
| Dispatch | id uuid | Выезд бригады по заявке |
| DispatchTimeline | id uuid | События выезда (timestamped) |

### 2.5. GIS & Time-tracking

| Таблица | PK | Назначение |
|---------|----|------------|
| GeoZone | id uuid | Геозона (PostGIS MultiPolygon) |
| TimeEntry | id uuid | Запись таймера (авто / вручную) |

### 2.6. Reporting & Notifications

| Таблица | PK | Назначение |
|---------|----|------------|
| ReportTemplate | id uuid | Шаблон отчёта |
| Report | id uuid | Сгенерированный отчёт (с ключом MinIO) |
| NotificationChannel | id uuid | Канал доставки пользователю |
| Notification | id uuid | Уведомление (in-app/email/push) |

### 2.7. Event Sourcing

| Таблица | PK | Назначение |
|---------|----|------------|
| DomainEvent | id uuid | Журнал доменных событий для replay/projections |

## 3. Индексы и производительность

Ключевые композитные индексы:

- `Request (tenantId, currentStateCode)` — фильтр по состояниям.
- `Request (tenantId, priority, createdAt)` — сортировка дашборда.
- `Request (tenantId, brigadeId)` — список выездов бригады.
- `Request (slaResolveDue)` — поиск нарушений SLA.
- `Brigade (tenantId, status)` — карта свободных бригад.
- `AuditEvent (tenantId, occurredAt)` — выборка журнала.
- `DomainEvent (aggregateType, aggregateId, sequence)` — replay.
- `GIN`-индекс `pg_trgm` для full-text search по `title/description` (рекомендация).

## 4. Геопространственные индексы

```sql
CREATE INDEX idx_request_location ON "Request" USING GIST (location);
CREATE INDEX idx_brigade_location ON "Brigade" USING GIST (location);
CREATE INDEX idx_geozone_area     ON "GeoZone" USING GIST (area);
```

## 5. Ограничения целостности

| Ограничение | Реализация |
|-------------|------------|
| Подзадача может ссылаться только на заявку того же тенанта | trigger / application |
| Бригада не может быть назначена выше capacity | application + Redis lock |
| Финальное состояние workflow не имеет исходящих переходов | constraint в WorkflowDefinition |
| Уникальность номера заявки в рамках тенанта | `@@unique([tenantId, number])` |
| Уникальность email в рамках тенанта | `@@unique([tenantId, email])` |
| Soft-delete (`deletedAt`) запрещает видимость в выборках | application |

## 6. Row-Level Security (рекомендация для prod)

```sql
ALTER TABLE "Request" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Request"
USING ("tenantId"::text = current_setting('app.tenant_id', true));
```

При установке соединения backend выполняет:
```sql
SET app.tenant_id = '<uuid>';
```

## 7. Размер БД (оценки)

- 1 миллион заявок ≈ 6–8 ГБ (с историей + комментариями + аудитом).
- 100 миллионов событий аудита ≈ ~30 ГБ.
- Партицирование `AuditEvent` и `DomainEvent` по месяцам — рекомендуется.
