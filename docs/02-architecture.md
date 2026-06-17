# 02. Архитектурный документ OPERA

> Документ описывает архитектуру OPERA в соответствии с ISO/IEC/IEEE 42010
> «Архитектурное описание программных систем».

## 1. Архитектурные принципы

| Принцип                              | Реализация в OPERA |
|--------------------------------------|--------------------|
| Domain-Driven Design (DDD)           | Каждый bounded context — отдельный NestJS-модуль. |
| CQRS                                 | `@nestjs/cqrs` — Command/Query/Event Bus. |
| Event Sourcing                       | Таблица `DomainEvent`, сервис `EventStoreService`. |
| Hexagonal (Ports & Adapters)         | Инфраструктура (Prisma, Redis, S3) изолирована в `infrastructure/`. |
| Конечные автоматы                    | `WorkflowEngineService` + таблицы `WorkflowState/Transition`. |
| Многоарендность                      | Любая сущность связана с `Tenant`. RLS-готовность. |
| Безопасность по умолчанию            | Global JWT guard + RBAC + ABAC. |
| Наблюдаемость                        | Pino-логи, Prometheus-метрики, healthcheck. |
| Идемпотентность                      | События имеют `eventId`, refresh-token rotated. |

## 2. C4-модель: уровни описания

### 2.1. Контекстная диаграмма (C4 Level 1)

```mermaid
graph LR
    Dispatcher((Диспетчер))
    Brigadier((Бригадир))
    Field((Полевой сотрудник))
    Admin((Администратор))
    Citizen((Заявитель))

    subgraph "OPERA"
      Sys["Платформа OPERA<br/>(API + UI + Mobile)"]
    end

    External1[Почтовый шлюз SMTP]
    External2[Push-сервис<br/>Firebase / VAPID]
    External3[Картографический<br/>сервис OSM / Mapbox]
    External4[Routing-сервис<br/>OSRM]

    Dispatcher -->|HTTPS/WS| Sys
    Brigadier  -->|HTTPS/WS| Sys
    Field      -->|HTTPS/WS Mobile| Sys
    Admin      -->|HTTPS| Sys
    Citizen    -.->|опц. web-форма| Sys

    Sys -->|SMTP| External1
    Sys -->|HTTPS| External2
    Sys -->|tile XYZ| External3
    Sys -->|HTTP| External4
```

### 2.2. Контейнерная диаграмма (C4 Level 2)

```mermaid
graph TB
    subgraph Client
      WebApp[Web SPA<br/>React + MUI]
      MobileApp[Mobile<br/>React Native — план]
    end

    subgraph Edge
      Nginx[NGINX / Traefik<br/>TLS termination]
    end

    subgraph Backend
      API[REST/WS API<br/>NestJS]
      Worker[Async-обработчик<br/>RabbitMQ consumer]
      Scheduler[Планировщик<br/>cron-задачи]
    end

    subgraph Data
      PG[(PostgreSQL 16<br/>+ PostGIS)]
      Redis[(Redis 7<br/>cache, pubsub, locks)]
      MQ[(RabbitMQ 3.13)]
      S3[(MinIO / S3)]
    end

    subgraph Observability
      Prom[Prometheus]
      Graf[Grafana]
      Loki[Loki / OpenSearch]
    end

    WebApp --> Nginx
    MobileApp --> Nginx
    Nginx --> API
    API --> PG
    API --> Redis
    API --> MQ
    API --> S3
    Worker --> MQ
    Worker --> PG
    Scheduler --> PG
    API -.метрики.-> Prom
    Worker -.метрики.-> Prom
    Prom --> Graf
    API -.логи.-> Loki
```

### 2.3. Компонентная диаграмма Backend (C4 Level 3)

```mermaid
graph TB
    subgraph "API Application (NestJS)"
      direction TB

      subgraph Common
        DDD[Domain primitives]
        ES[EventStoreService]
        Filters[Filters/Interceptors]
        Cfg[ConfigModule]
      end

      subgraph Auth
        AuthCtrl[AuthController]
        AuthSvc[AuthService]
        Token[TokenService]
        Abac[AbacPolicyService]
        RbacG[RbacGuard]
        AbacG[AbacGuard]
        JwtG[JwtAuthGuard]
      end

      subgraph BC[Bounded contexts]
        Tenants
        Users
        Requests
        Workflow
        Brigades
        Dispatches
        GeoZones
        Files
        Reports
        Analytics
        TimeTracking
        Notifications
        Audit
      end

      subgraph Infrastructure
        Prisma
        RedisI[RedisService]
        MQI[MessagingService]
        S3I[StorageService]
        Metrics
      end
    end

    Auth --> Audit
    Auth --> Prisma
    BC --> Auth
    BC --> ES
    BC --> Prisma
    BC --> MQI
    BC --> RedisI
    Reports --> S3I
    Files --> S3I
    Notifications --> MQI
```

## 3. Структура исходных текстов

```text
backend/src
├── main.ts                # bootstrap
├── app.module.ts          # сборка модулей
├── common/
│   ├── config/            # ENV-валидация
│   ├── domain/            # AggregateRoot, DomainEvent, ValueObject, Result
│   ├── event-sourcing/    # EventStore
│   ├── filters/           # AllExceptionsFilter
│   └── interceptors/      # TransformResponseInterceptor
├── infrastructure/
│   ├── database/          # PrismaService/Module
│   ├── cache/             # RedisService/Module
│   ├── messaging/         # RabbitMQ (MessagingService)
│   ├── storage/           # MinIO/S3 (StorageService)
│   └── metrics/           # Prometheus
└── modules/
    ├── auth/              # JWT + RBAC + ABAC + 2FA + audit-связка
    ├── tenants/           # Tenant, IndustryTemplate
    ├── users/             # CRUD, soft-delete
    ├── requests/          # Request + lifecycle (ядро)
    ├── workflow/          # WorkflowEngineService
    ├── brigades/          # Brigade, BrigadeMember
    ├── dispatches/        # Dispatch + DispatchTimeline
    ├── geozones/          # PostGIS
    ├── time-tracking/     # TimeEntry, KPI
    ├── reports/           # PDF/Excel via pdfkit/exceljs
    ├── analytics/         # KPI + heatmap
    ├── notifications/     # WebSocket + Pub/Sub
    ├── files/             # Pre-signed S3
    ├── audit/             # ФЗ-152 + HMAC-цепочка
    └── health/            # /api/health
```

## 4. Поток создания заявки (sequence)

```mermaid
sequenceDiagram
    autonumber
    participant U as Диспетчер (Web)
    participant API as REST API
    participant RC as RequestsController
    participant RS as RequestsService
    participant N as RequestNumberService
    participant SLA as SlaService
    participant DB as PostgreSQL
    participant ES as EventStore
    participant MQ as RabbitMQ
    participant NS as NotificationsService
    participant WS as Socket.IO clients

    U->>API: POST /v1/requests (title, type, location)
    API->>RC: route handler
    RC->>RS: create(actor, dto)
    RS->>DB: SELECT RequestType, WorkflowDefinition
    RS->>N: next(tenantId)
    N->>DB: COUNT(requests in year)
    N-->>RS: "REQ-2026-000123"
    RS->>SLA: computeDeadlines(...)
    SLA-->>RS: {responseDue, resolveDue}
    RS->>DB: BEGIN TX → INSERT Request, INSERT History, UPDATE location
    RS->>ES: append RequestCreatedEvent
    RS->>MQ: publish "requests.created"
    MQ-->>NS: handler invoked
    NS->>WS: emit "request:created" to room tenant:{id}
    RS-->>RC: full request DTO
    RC-->>API: 200 OK
    API-->>U: { success: true, data: {...} }
```

## 5. Workflow-engine: переход состояния

```mermaid
sequenceDiagram
    participant U as Бригадир
    participant API as REST API
    participant RS as RequestsService
    participant WE as WorkflowEngineService
    participant ABAC as AbacPolicyService
    participant DB as PostgreSQL
    participant ES as EventStore
    participant MQ as RabbitMQ
    participant NS as NotificationsService

    U->>API: PATCH /v1/requests/{id}/transition (event=ARRIVE)
    API->>RS: transition(id, { event: 'ARRIVE' })
    RS->>WE: transition(workflowId, ctx)
    WE->>DB: SELECT WorkflowDefinition+states+transitions
    WE->>ABAC: evaluate(guard, ctx)
    ABAC-->>WE: allowed/denied
    alt denied
      WE-->>RS: BadRequest("guard rejected")
      RS-->>API: 400
    else allowed
      WE-->>RS: { fromState, toState, actions }
      RS->>DB: UPDATE Request.currentStateCode; INSERT History
      RS->>ES: append RequestStateChangedEvent
      RS->>MQ: publish "requests.state_changed"
      MQ-->>NS: emit to WS rooms
      RS-->>API: full request
    end
```

## 6. Развёртывание (deployment diagram)

```mermaid
graph TB
    subgraph Internet
      User
    end

    subgraph K8s[Kubernetes cluster prod]
      direction TB
      ingress[Ingress<br/>NGINX + cert-manager]

      subgraph WebPods[Web tier — replicas=2]
        web1[frontend pod]
      end

      subgraph APIPods[API tier — replicas≥3, HPA]
        api1[backend pod]
        api2[backend pod]
        api3[backend pod]
      end

      subgraph WorkerPods[Worker tier — replicas≥2]
        wkr1[worker pod]
      end

      subgraph Data
        pgha[(PostgreSQL HA<br/>patroni)]
        redis[(Redis Sentinel)]
        rabbit[(RabbitMQ cluster)]
        minio[(MinIO distributed)]
      end

      subgraph Obs[Observability]
        prom[Prometheus]
        graf[Grafana]
        loki[Loki]
      end
    end

    User --> ingress
    ingress --> web1
    ingress --> api1
    api1 --> pgha
    api1 --> redis
    api1 --> rabbit
    api1 --> minio
    api2 --> pgha
    api3 --> pgha
    wkr1 --> rabbit
    wkr1 --> pgha
    api1 -.scrape.-> prom
    wkr1 -.scrape.-> prom
    prom --> graf
```

## 7. Гарантии и компромиссы

| Качественный атрибут | Подход | Компромисс |
|---------------------|--------|------------|
| Согласованность     | Транзакции Postgres + outbox-like через события | Eventual consistency между read-моделями (приемлемо) |
| Производительность  | Индексы по `(tenantId, …)`, pagination | Сложные KPI требуют материализованных view (TODO) |
| Масштабируемость    | Stateless API, шина RabbitMQ | Стоимость HA-инфраструктуры |
| Безопасность        | RBAC+ABAC, HMAC-аудит, изоляция тенантов | Дополнительная сложность DSL ABAC |
| Расширяемость       | Конструктор workflow + кастом-поля | Сложность валидации custom-данных |

## 8. Решения, отвергнутые в пользу принятых (ADR)

- **GraphQL vs REST.** REST выбран как индустриальный стандарт для SCADA-подобных систем
  и совместимости с тикет-системами; OpenAPI 3.1 — полная типизация контракта.
- **CockroachDB vs PostgreSQL.** PostgreSQL+PostGIS — зрелое геопространственное хранилище.
- **Kafka vs RabbitMQ.** Для команд/событий преобладает request-reply + topic exchange — RabbitMQ проще.
- **Keycloak vs встроенный JWT.** Для упрощения деплоя реализована собственная служба auth, но рефакторинг под OAuth-провайдер тривиален (используется PassportStrategy).
