# 09. BPMN-модели бизнес-процессов

> Диаграммы выполнены в нотации BPMN 2.0 (упрощённо, с использованием mermaid
> `flowchart`, поскольку GitHub mermaid поддерживает рендер). Полные XML-файлы
> для редактирования в Camunda Modeler — в `docs/diagrams/*.bpmn`.

## 1. Бизнес-процесс «Жизненный цикл заявки»

```mermaid
flowchart LR
    Start((Старт)):::ev --> Receive[/Принять заявку<br>от абонента или датчика/]
    Receive --> Register[Зарегистрировать в OPERA]
    Register --> Triage{Срочно?}
    Triage -->|EMERGENCY/CRITICAL| Notify[Эскалация менеджеру зоны]
    Triage -->|HIGH/NORMAL/LOW| Assign[Назначить бригаду]
    Notify --> Assign
    Assign --> Depart[Выезд бригады]
    Depart --> OnSite[Работа на объекте]
    OnSite --> CheckSla{Соблюден ли SLA?}
    CheckSla -->|нет| EscalateSla[SLA-нарушение → отчёт]
    CheckSla -->|да| Complete[Завершить работу]
    EscalateSla --> Complete
    Complete --> QA{Контроль качества пройден?}
    QA -->|нет| Reopen[Возврат в работу]
    Reopen --> OnSite
    QA -->|да| Close[Закрыть заявку]
    Close --> End((Конец)):::ev

    classDef ev fill:#0F172A,color:#fff,stroke:none
```

## 2. Бизнес-процесс «Назначение бригады» (lane-разбиение)

```mermaid
flowchart TB
    subgraph Dispatcher[Lane: Диспетчер]
      A[Открыть карточку заявки] --> B[Выбрать ближайшую<br>свободную бригаду]
      B --> C[Подтвердить назначение]
    end
    subgraph System[Lane: Система]
      C --> D[(Записать в Dispatch)]
      D --> E[Опубликовать событие<br>requests.assigned в RabbitMQ]
      E --> F[Push/WS → бригадиру]
    end
    subgraph Brigadier[Lane: Бригадир]
      F --> G[Принять / отклонить]
      G -->|отклонить с причиной| H[Снова к диспетчеру]
      H --> B
      G -->|принять| I[Перевод 'EN_ROUTE']
    end
```

## 3. Процесс «Контроль SLA» (timer-event)

```mermaid
flowchart LR
    cron((⏱ Каждую минуту)):::ev --> scan[Поиск заявок<br>с истёкшим SLA]
    scan --> have{Найдены?}
    have -->|нет| done((Готово)):::ev
    have -->|да| breach[Поставить флаг<br>slaBreached=true]
    breach --> publish[Опубликовать событие<br>requests.sla_breached]
    publish --> notify[Нотификация менеджеру]
    notify --> done

    classDef ev fill:#0F172A,color:#fff,stroke:none
```

## 4. Процесс «Конструирование workflow администратором»

```mermaid
flowchart TB
    A[TENANT_ADMIN открывает<br>редактор Workflow] --> B[Перетаскивает узлы-состояния]
    B --> C[Создаёт переходы и event-коды]
    C --> D{Нужен guard?}
    D -->|да| E[Задаёт JSON-условие ABAC]
    D -->|нет| F[Пропуск]
    E --> G{Нужны actions?}
    F --> G
    G -->|да| H[Описывает webhook/notification]
    G -->|нет| I[Готово]
    H --> I
    I --> J[Сохранить] --> K[Backend инкрементирует<br>version, выполняет валидацию]
    K --> L{OK?}
    L -->|нет| M[Сообщение об ошибке] --> B
    L -->|да| N[Workflow активен,<br>новые заявки используют v++]
```

## 5. Процесс «Генерация отчёта»

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant API as REST API
    participant RS as ReportsService
    participant DB as PostgreSQL
    participant S3 as MinIO

    U->>API: POST /v1/reports/generate (type, format, period)
    API->>RS: generate(...)
    RS->>DB: SELECT по типу отчёта
    RS->>RS: renderXlsx() / renderPdf() / renderCsv()
    RS->>S3: PUT object (signed PUT)
    RS->>S3: presign GET URL (1h)
    RS-->>API: { storageKey, url }
    API-->>U: { url }
```

## 6. Процесс «Реагирование на инцидент безопасности»

```mermaid
flowchart LR
    SIEM[SIEM/Alert] --> OnCall[On-call инженер]
    OnCall --> Triage{Степень?}
    Triage -->|P1| Contain[Изолировать систему,<br>revoke токены]
    Triage -->|P2-P3| Investigate[Расследование]
    Contain --> Investigate
    Investigate --> Patch[Установить патч]
    Patch --> Verify[Verify + integrity check]
    Verify --> Report[Уведомление РКН<br>при утечке ПДн]
    Report --> Postmortem[Post-mortem]
```
