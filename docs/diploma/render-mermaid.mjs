// render-mermaid.mjs — рендер Mermaid-диаграмм в PNG через Playwright + Mermaid CDN.
// Результат сохраняется в screenshots/diagrams/<name>.png и используется
// в качестве рисунков в ВКР вместо листингов Mermaid-кода.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('./screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const DIAGRAMS = [
  {
    name: 'd-usecase',
    title: 'Use Case',
    code: `flowchart LR
    Admin([Системный администратор])
    Manager([Менеджер])
    Engineer([Инженер])
    Client([Клиент])

    subgraph System [Система оперативного планирования]
        UC1[Управлять учётными записями]
        UC2[Настраивать Workflow]
        UC3[Регистрировать заявки]
        UC4[Назначать исполнителей]
        UC5[Принимать в работу]
        UC6[Изменять состояние заявки]
        UC7[Обмениваться сообщениями]
        UC8[Просматривать карту]
        UC9[Просматривать календарь]
        UC10[Формировать отчёты]
    end

    Admin --> UC1
    Admin --> UC2
    Manager --> UC3
    Manager --> UC4
    Manager --> UC8
    Manager --> UC9
    Manager --> UC10
    Engineer --> UC5
    Engineer --> UC6
    Engineer --> UC7
    Manager --> UC7
    Client --> UC3`,
  },
  {
    name: 'd-architecture',
    title: 'Architecture',
    code: `flowchart TB
    Browser[Браузер пользователя]
    NGINX[NGINX reverse proxy]
    Frontend[React + Vite SPA]
    Backend[NestJS API + WebSocket]
    Postgres[(PostgreSQL + PostGIS)]
    Redis[(Redis)]
    Rabbit[(RabbitMQ)]
    MinIO[(MinIO S3)]
    Prom[Prometheus]
    Grafana[Grafana]

    Browser -->|HTTPS| NGINX
    NGINX --> Frontend
    NGINX --> Backend
    Backend --> Postgres
    Backend --> Redis
    Backend --> Rabbit
    Backend --> MinIO
    Backend -.->|/metrics| Prom
    Prom --> Grafana`,
  },
  {
    name: 'd-classes',
    title: 'Class Diagram',
    code: `classDiagram
    class Request {
      +UUID id
      +string number
      +string title
      +string currentStateCode
      +string statePausedFrom
      +DateTime scheduledAt
      +DateTime deadlineAt
      +RequestPriority priority
    }
    class RequestType {
      +UUID id
      +string code
      +string name
      +int slaResolveMin
    }
    class WorkflowDefinition {
      +UUID id
      +string code
      +int version
      +string initialStateCode
    }
    class WorkflowState {
      +string code
      +string name
      +bool isFinal
    }
    class WorkflowTransition {
      +string fromState
      +string toState
      +string event
    }
    class User {
      +UUID id
      +string email
      +string fullName
      +bool twoFactorEnabled
    }
    class Brigade {
      +UUID id
      +string name
      +BrigadeStatus status
    }
    class RequestAssignee {
      +UUID requestId
      +UUID userId
      +DateTime assignedAt
    }
    class RequestStatusHistory {
      +UUID id
      +string fromState
      +string toState
      +string eventCode
      +DateTime occurredAt
    }
    Request "1" --> "1" RequestType
    Request "1" --> "1" WorkflowDefinition
    Request "0..1" --> "1" Brigade
    Request "1" --> "*" RequestAssignee
    Request "1" --> "*" RequestStatusHistory
    RequestAssignee "*" --> "1" User
    Brigade "1" --> "*" User : through BrigadeMember
    WorkflowDefinition "1" --> "*" WorkflowState
    WorkflowDefinition "1" --> "*" WorkflowTransition`,
  },
  {
    name: 'd-states',
    title: 'State Diagram',
    code: `stateDiagram-v2
    [*] --> CREATED
    CREATED --> ASSIGNED : ASSIGN
    ASSIGNED --> ACCEPTED : ACCEPT
    ACCEPTED --> EN_ROUTE : DEPART
    EN_ROUTE --> ON_SITE : ARRIVE
    ON_SITE --> IN_PROGRESS : START_WORK
    IN_PROGRESS --> PAUSED : PAUSE
    IN_PROGRESS --> WAITING_CLIENT : WAIT_CLIENT
    PAUSED --> ACCEPTED : RESUME_TO_ACCEPTED
    PAUSED --> EN_ROUTE : RESUME_TO_EN_ROUTE
    PAUSED --> ON_SITE : RESUME_TO_ON_SITE
    WAITING_CLIENT --> ACCEPTED : RESUME_TO_ACCEPTED
    WAITING_CLIENT --> EN_ROUTE : RESUME_TO_EN_ROUTE
    WAITING_CLIENT --> ON_SITE : RESUME_TO_ON_SITE
    IN_PROGRESS --> DONE_BY_FIELD : COMPLETE
    DONE_BY_FIELD --> CLOSED : APPROVE_CLOSE
    DONE_BY_FIELD --> IN_PROGRESS : REJECT_RESULT
    ASSIGNED --> CANCELLED : CANCEL
    EN_ROUTE --> CANCELLED : CANCEL
    CLOSED --> [*]
    CANCELLED --> [*]`,
  },
  {
    name: 'd-sequence-create',
    title: 'Sequence: Create Request',
    code: `sequenceDiagram
    actor User as Менеджер
    participant UI as React SPA
    participant API as NestJS API
    participant DB as PostgreSQL
    participant Bus as RabbitMQ
    participant Notif as NotificationService
    participant WS as WebSocket Gateway

    User->>UI: Заполняет форму и нажимает "Создать"
    UI->>API: POST /api/v1/requests
    API->>API: validate(DTO)
    API->>DB: INSERT Request, RequestStatusHistory
    API->>DB: INSERT RequestAssignee[]
    API->>Bus: publish requests.created
    Bus-->>Notif: requests.created
    Notif->>DB: INSERT Notification[]
    Notif->>WS: emitToBrigade('request:created')
    WS-->>UI: WS event
    UI->>UI: invalidate(['requests'])
    API-->>UI: 201 Created
    UI-->>User: Открыта карточка заявки`,
  },
];

const htmlTemplate = (code) => `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<style>
  body { background: white; margin: 24px; font-family: 'Segoe UI', Arial, sans-serif; }
  #d { display: inline-block; }
  .mermaid { font-size: 16px; }
</style>
<script src="https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js"></script>
</head>
<body>
<div id="d" class="mermaid">
${code}
</div>
<script>
  mermaid.initialize({
    startOnLoad: true,
    theme: 'neutral',
    flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis' },
    sequence: { useMaxWidth: false },
    themeVariables: { fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '16px' }
  });
</script>
</body>
</html>`;

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1800, height: 1400 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();

for (const d of DIAGRAMS) {
  console.log(`Rendering ${d.name} (${d.title})...`);
  await page.setContent(htmlTemplate(d.code), { waitUntil: 'domcontentloaded' });
  // дать mermaid время отрисовать
  await page.waitForFunction(() => !!document.querySelector('#d svg'), { timeout: 15000 })
    .catch(() => {});
  await page.waitForTimeout(800);
  const svg = await page.$('#d svg');
  if (!svg) {
    console.error(`  !! SVG not found for ${d.name}`);
    continue;
  }
  const file = path.join(OUT_DIR, `${d.name}.png`);
  await svg.screenshot({ path: file, omitBackground: false });
  console.log(`  -> ${file}`);
}

await browser.close();
console.log('Done.');
