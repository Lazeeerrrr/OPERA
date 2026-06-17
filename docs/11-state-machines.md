# 11. Конечные автоматы (State Machines) OPERA

> Документ описывает реализацию workflow как конечного автомата и
> приводит примеры автоматов для разных отраслей.

## 1. Реализация в коде

Движок: `WorkflowEngineService` (`backend/src/modules/workflow/workflow-engine.service.ts`).

Хранение определения:
- `WorkflowDefinition` (id, code, version, initialStateCode);
- `WorkflowState` (code, name, color, isFinal, onEnter, onExit);
- `WorkflowTransition` (fromStateId → toStateId, eventCode, guard, actions).

Алгоритм перехода:

```text
transition(workflowId, ctx):
  wf := load(workflowId)
  fromState := wf.states.find(currentState)
  candidate := wf.transitions.find(from = fromState AND event = ctx.event)
  if !candidate: throw BadRequest
  if candidate.guard and not abac.evaluate(candidate.guard, ctx):
    throw BadRequest
  return { fromState, toState, actions }
```

## 2. Универсальный workflow заявки (по умолчанию)

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> ASSIGNED : ASSIGN
    CREATED --> CANCELLED : CANCEL
    ASSIGNED --> EN_ROUTE : DEPART
    ASSIGNED --> CANCELLED : CANCEL
    EN_ROUTE --> IN_PROGRESS : ARRIVE
    IN_PROGRESS --> WAITING_CLIENT : WAIT_CLIENT
    WAITING_CLIENT --> IN_PROGRESS : RESUME
    IN_PROGRESS --> COMPLETED : COMPLETE
    COMPLETED --> QA : SEND_TO_QA
    QA --> IN_PROGRESS : REOPEN
    QA --> CLOSED : CLOSE
    CLOSED --> [*]
    CANCELLED --> [*]
```

## 3. Отраслевой автомат «Экстренные службы» (МЧС / 112)

```mermaid
stateDiagram-v2
    [*] --> CALL_RECEIVED : звонок принят
    CALL_RECEIVED --> DISPATCHED : DISPATCH
    DISPATCHED --> EN_ROUTE : DEPART
    EN_ROUTE --> ON_SCENE : ARRIVE
    ON_SCENE --> COMPLETED : COMPLETE
    COMPLETED --> CLOSED : CLOSE
    CLOSED --> [*]
```

## 4. Отраслевой автомат «Строительные бригады»

```mermaid
stateDiagram-v2
    [*] --> PLANNED
    PLANNED --> IN_PROGRESS : START
    IN_PROGRESS --> BLOCKED : BLOCK
    BLOCKED --> IN_PROGRESS : UNBLOCK
    IN_PROGRESS --> ACCEPTED : ACCEPT
    ACCEPTED --> [*]
```

## 5. Автомат выезда (Dispatch)

```mermaid
stateDiagram-v2
    [*] --> ASSIGNED
    ASSIGNED --> ACCEPTED : ACCEPT
    ASSIGNED --> REASSIGNED : REASSIGN
    ACCEPTED --> EN_ROUTE : DEPART
    EN_ROUTE --> ARRIVED : ARRIVE
    ARRIVED --> IN_PROGRESS : START
    IN_PROGRESS --> PAUSED : PAUSE
    PAUSED --> IN_PROGRESS : RESUME
    IN_PROGRESS --> COMPLETED : COMPLETE
    IN_PROGRESS --> CANCELLED : CANCEL
    REASSIGNED --> [*]
    COMPLETED --> [*]
    CANCELLED --> [*]
```

## 6. Автомат бригады (статусы доступности)

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE
    AVAILABLE --> ON_DUTY : START_SHIFT
    ON_DUTY --> EN_ROUTE : assign
    EN_ROUTE --> AT_WORK : arrive
    AT_WORK --> ON_DUTY : finish
    ON_DUTY --> RESTING : BREAK
    RESTING --> ON_DUTY : RESUME
    ON_DUTY --> AVAILABLE : END_SHIFT
    AVAILABLE --> OFFLINE : LOGOUT
    OFFLINE --> AVAILABLE : LOGIN
```

## 7. Пример guard (ABAC)

Разрешить переход `IN_PROGRESS → COMPLETED` только бригадиру, у которого
заявка в его активном dispatch и приоритет ≥ `NORMAL`:

```json
{
  "and": [
    { "subject": "roles", "op": "in", "value": ["BRIGADIER", "TENANT_ADMIN"] },
    { "resource": "priority", "op": "in", "value": ["NORMAL", "HIGH", "CRITICAL", "EMERGENCY"] }
  ]
}
```

## 8. Действия (actions) при переходе

```json
[
  { "type": "notify", "channel": "WEBSOCKET", "to": "tenant", "subject": "Заявка завершена" },
  { "type": "webhook", "url": "https://crm.company.ru/hook", "method": "POST" },
  { "type": "set", "field": "resolvedAt", "value": "{{now}}" }
]
```

Исполняются `WorkflowActionRunner` (Tier 2; в MVP — заглушка).

## 9. Соответствие требованиям

| Требование ТЗ | Реализация |
|---------------|------------|
| Пользователь может редактировать состояния | UI редактор + API `POST /v1/workflows` |
| Условия переходов | `WorkflowTransition.guard` + `AbacPolicyService` |
| Автоматические действия | `WorkflowTransition.actions` (запуск через event-bus) |
| Webhooks | action type `webhook` |
| Версионирование | `WorkflowDefinition.version` (immutable activation) |
