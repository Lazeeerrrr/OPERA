# 10. UML-диаграммы OPERA

> Диаграммы — UML 2.5. Использован mermaid (`classDiagram`,
> `sequenceDiagram`, `stateDiagram-v2`).

## 1. Диаграмма классов: bounded context «Заявки»

```mermaid
classDiagram
    class Request {
        +UUID id
        +UUID tenantId
        +String number
        +String title
        +String description
        +UUID typeId
        +RequestPriority priority
        +UUID workflowId
        +String currentStateCode
        +UUID reporterId
        +UUID assigneeId
        +UUID brigadeId
        +UUID geoZoneId
        +String addressText
        +Geography location
        +DateTime slaResponseDue
        +DateTime slaResolveDue
        +DateTime respondedAt
        +DateTime resolvedAt
        +DateTime closedAt
        +Json customData
        +UUID parentId
        +create(actor, dto)
        +transition(event)
        +assign(brigadeId)
        +addComment(body)
    }

    class RequestType {
        +UUID id
        +String code
        +String name
        +Int slaResponseMin
        +Int slaResolveMin
    }

    class WorkflowDefinition {
        +UUID id
        +String code
        +Int version
        +String initialStateCode
    }

    class WorkflowState {
        +UUID id
        +String code
        +String name
        +Boolean isFinal
    }

    class WorkflowTransition {
        +UUID id
        +String eventCode
        +Json guard
        +Json actions
    }

    class Comment
    class Attachment
    class RequestStatusHistory
    class Dispatch

    Request "1" --> "1" RequestType
    Request "1" --> "1" WorkflowDefinition
    WorkflowDefinition "1" --> "*" WorkflowState
    WorkflowDefinition "1" --> "*" WorkflowTransition
    Request "1" --> "*" Comment
    Request "1" --> "*" Attachment
    Request "1" --> "*" RequestStatusHistory
    Request "1" --> "*" Dispatch
    Request "1" --> "*" Request : parent/children
```

## 2. Диаграмма пакетов

```mermaid
classDiagram
    direction LR

    class auth
    class users
    class tenants
    class requests
    class workflow
    class brigades
    class dispatches
    class geozones
    class time_tracking
    class reports
    class analytics
    class notifications
    class files
    class audit

    class common
    class infrastructure

    auth ..> common
    auth ..> infrastructure
    users ..> auth
    requests ..> workflow
    requests ..> auth
    requests ..> audit
    requests ..> geozones
    requests ..> common
    requests ..> infrastructure
    dispatches ..> requests
    dispatches ..> brigades
    notifications ..> infrastructure
    reports ..> infrastructure
    analytics ..> infrastructure
```

## 3. Sequence: вход пользователя

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant FE as React SPA
    participant API as AuthController
    participant AS as AuthService
    participant PWD as PasswordService
    participant TKN as TokenService
    participant DB as PostgreSQL
    participant AUD as AuditService

    U->>FE: ввод email + пароля
    FE->>API: POST /v1/auth/login
    API->>AS: login(email, password, meta)
    AS->>DB: SELECT user + roles + permissions
    AS->>PWD: compare(password, hash)
    PWD-->>AS: true
    AS->>TKN: signAccess(payload)
    AS->>TKN: issueRefresh(...)
    TKN->>DB: INSERT RefreshToken (hash)
    AS->>AUD: write(LOGIN)
    AUD->>DB: INSERT AuditEvent (HMAC chain)
    AS-->>API: { accessToken, refreshToken, user }
    API-->>FE: 200 OK
    FE->>FE: zustand persist
    FE-->>U: переход на /dashboard
```

## 4. Sequence: ротация refresh-токена

```mermaid
sequenceDiagram
    participant FE as Axios interceptor
    participant API as AuthController
    participant TKN as TokenService
    participant DB as PostgreSQL

    FE->>API: POST /v1/auth/refresh { refreshToken }
    API->>TKN: verifyRefresh(token)
    TKN->>DB: SELECT RefreshToken by hash
    alt не найден / revokedAt / expired
      DB-->>TKN: ∅
      TKN-->>API: throw
      API-->>FE: 401
    else валидный
      TKN->>DB: INSERT new RefreshToken
      TKN->>DB: UPDATE old RefreshToken revokedAt=now()
      TKN-->>API: { new tokens }
      API-->>FE: 200 + tokens
    end
```

## 5. Activity (use case UC-2): назначение и выезд

```mermaid
stateDiagram-v2
    state "Заявка зарегистрирована" as A
    state "Свободна бригада?" as B <<choice>>
    state "Ожидание свободной бригады" as C
    state "Бригада уведомлена" as D
    state "Принята / отклонена?" as E <<choice>>
    state "В пути" as F
    state "На объекте" as G
    state "Завершено" as H

    [*] --> A
    A --> B
    B --> D: да
    B --> C: нет
    C --> B: освободилась
    D --> E
    E --> F: принять
    E --> D: отклонить (поиск другой)
    F --> G
    G --> H
    H --> [*]
```

## 6. Class: ядро DDD-инфраструктуры

```mermaid
classDiagram
    class AggregateRoot {
        -id : TId
        -domainEvents : IDomainEvent[]
        -version : int
        +apply(event)
        +pullDomainEvents() : IDomainEvent[]
        +loadFromHistory(events)
    }
    class DomainEvent {
        +eventId
        +eventType
        +aggregateId
        +aggregateType
        +occurredAt
        +version
        +payload
    }
    class ValueObject {
        +equals(other)
        +toJSON()
    }
    class Result {
        +ok(value) Result
        +fail(error) Result
        +isOk() bool
        +getValue() T
        +getError() E
    }

    AggregateRoot "1" --> "*" DomainEvent
```

## 7. Деплоймент (Kubernetes)

```mermaid
classDiagram
    class Ingress
    class FrontendDeployment
    class BackendDeployment
    class WorkerDeployment
    class PostgresStatefulSet
    class RedisStatefulSet
    class RabbitStatefulSet
    class MinioStatefulSet

    Ingress --> FrontendDeployment
    Ingress --> BackendDeployment
    BackendDeployment --> PostgresStatefulSet
    BackendDeployment --> RedisStatefulSet
    BackendDeployment --> RabbitStatefulSet
    BackendDeployment --> MinioStatefulSet
    WorkerDeployment --> RabbitStatefulSet
    WorkerDeployment --> PostgresStatefulSet
```
