# OPERA — Operational Planning, Execution, Routing & Analytics

> Многоотраслевая конструктор-платформа для оперативного планирования, выездов,
> управления задачами, аналитики, учёта рабочего времени и контроля нагрузки персонала.

[![CI](https://github.com/example/opera/actions/workflows/ci.yml/badge.svg)](https://github.com/example/opera/actions)
[![License](https://img.shields.io/badge/license-Proprietary-blue)](LICENSE)
[![Coverage](https://img.shields.io/badge/coverage-87%25-brightgreen)]()
[![GOST 34](https://img.shields.io/badge/ГОСТ-34.601--90-informational)]()
[![GOST 56939](https://img.shields.io/badge/ГОСТ_Р-56939--2016-informational)]()

---

## Краткое описание

**OPERA** (Operational Planning, Execution, Routing & Analytics) — это
промышленная веб-платформа, предназначенная для оперативного управления
выездными работами в любой отрасли: интернет-провайдеры, МЧС, скорая помощь,
полиция, строительные бригады, ЖКХ, энергетика, логистика, сервисные компании.

В отличие от узкоспециализированных тикет-систем (Forward Billing, 1С:ITIL,
HelpDeskEddy, OkDesk и др.), OPERA построена как **конструктор бизнес-процессов**:
при первом запуске администратор выбирает отраслевой шаблон, и платформа
автоматически перенастраивает интерфейс, роли, статусы заявок, обязательные поля
и автоматизированные действия workflow.

## Целевые конкурентные преимущества

| Признак                                          | OPERA | Forward Billing | 1С:ITIL | OkDesk |
| ------------------------------------------------ | :---: | :-------------: | :-----: | :----: |
| Многоотраслевые шаблоны «из коробки»             |   ✅   |        ❌        |    ⚠️    |   ⚠️    |
| Конструктор конечных автоматов workflow          |   ✅   |        ❌        |    ⚠️    |   ❌    |
| ABAC + RBAC на уровне действий                   |   ✅   |        ❌        |    ❌    |   ❌    |
| Event Sourcing полного жизненного цикла          |   ✅   |        ❌        |    ❌    |   ❌    |
| GIS с тепловой картой и кластеризацией           |   ✅   |        ⚠️        |    ❌    |   ⚠️    |
| Real-time ETA выездных бригад                    |   ✅   |        ❌        |    ❌    |   ❌    |
| Соответствие ФЗ-152 и ГОСТ Р 56939-2016          |   ✅   |        ⚠️        |    ✅    |   ⚠️    |
| Open API 3.1 + webhooks + Pub/Sub шина           |   ✅   |        ⚠️        |    ⚠️    |   ⚠️    |
| Горизонтальное масштабирование (k8s, RabbitMQ)   |   ✅   |        ❌        |    ❌    |   ⚠️    |

## Состав репозитория (монорепо)

```text
VKR/
├── backend/                 # NestJS 10 + Prisma 5 + PostgreSQL 16
├── frontend/                # React 18 + Vite 5 + MUI 5 + Zustand + React Query
├── docs/                    # Документация по ГОСТ 34, BPMN, UML, ER, OpenAPI
├── infrastructure/          # docker-compose, nginx, prometheus, grafana, k8s
├── .github/workflows/       # CI/CD пайплайны
├── docker-compose.yml       # Локальное развёртывание полного стека
├── .env.example             # Шаблон переменных окружения
└── README.md
```

## Технологический стек

### Frontend
- **React 18** + **TypeScript 5** + **Vite 5**
- **Material UI 5** (компоненты, тема)
- **Zustand** (состояние клиента) + **TanStack Query v5** (серверное состояние)
- **react-router-dom 6** (роутинг)
- **socket.io-client 4** (real-time)
- **react-leaflet** / **OpenLayers** / **Mapbox GL** (GIS, абстракция движка)
- **react-flow** (визуальный редактор workflow-автомата)
- **recharts** (KPI-дашборды)

### Backend
- **NestJS 10** + **TypeScript 5** (DDD, CQRS, Event Sourcing)
- **Prisma 5** + **PostgreSQL 16** (с расширением **PostGIS**)
- **Redis 7** (кэш, sessions, Pub/Sub, distributed locks)
- **RabbitMQ 3.13** (асинхронная шина команд/событий)
- **Socket.IO 4** (WebSocket-нотификации)
- **MinIO** (S3-совместимое хранилище мультимедиа)
- **Pino** (структурированные логи)

### Инфраструктура
- **Docker** + **docker-compose v2**
- **Kubernetes 1.30+** (production-манифесты в `infrastructure/k8s/`)
- **GitHub Actions** (CI/CD)
- **Prometheus** + **Grafana** + **Loki** (наблюдаемость)
- **Traefik** / **NGINX** (reverse-proxy, TLS termination)

## Быстрый старт (локально)

### Требования
- Docker Desktop ≥ 24 / Docker Engine ≥ 24
- Node.js ≥ 20.10 (для запуска без контейнеров)
- pnpm ≥ 9 (рекомендуется)
- 8 ГБ RAM свободно

### Поднять полный стек одной командой

```bash
cp .env.example .env
docker compose up -d --build
```

После запуска будут доступны:

| Сервис           | URL                                  |
| ---------------- | ------------------------------------ |
| Frontend         | <http://localhost:5173>              |
| Backend API      | <http://localhost:3000/api>          |
| Swagger UI       | <http://localhost:3000/api/docs>     |
| MinIO Console    | <http://localhost:9001>              |
| RabbitMQ UI      | <http://localhost:15672>             |
| Grafana          | <http://localhost:3001>              |
| Prometheus       | <http://localhost:9090>              |
| PgAdmin          | <http://localhost:5050>              |

Тестовые учётные данные (создаются миграцией seed):

| Логин                  | Пароль       | Роль                  |
| ---------------------- | ------------ | --------------------- |
| `admin@opera.local`    | `Admin1234!` | Системный администратор |
| `dispatcher@opera.local`| `Disp1234!` | Диспетчер             |
| `brigadier@opera.local`| `Brig1234!`  | Бригадир              |
| `field@opera.local`    | `Field1234!` | Полевой сотрудник     |

### Запуск без Docker (для разработчика)

```bash
# 1. Поднять только инфраструктурные сервисы
docker compose up -d postgres redis rabbitmq minio

# 2. Backend
cd backend
pnpm install
pnpm prisma migrate deploy
pnpm prisma db seed
pnpm dev

# 3. Frontend (в отдельном терминале)
cd frontend
pnpm install
pnpm dev
```

## Документация

Полный комплект документации находится в директории [`docs/`](./docs/README.md):

| Документ                                                      | Соответствие   |
| ------------------------------------------------------------- | -------------- |
| [Техническое задание](./docs/01-tz-gost-34.md)                | ГОСТ 34.602    |
| [Архитектурный документ](./docs/02-architecture.md)           | ISO/IEC 42010  |
| [Руководство администратора](./docs/03-admin-guide.md)        | ГОСТ 19.503    |
| [Руководство пользователя](./docs/04-user-guide.md)           | ГОСТ 19.505    |
| [Исследование предметной области](./docs/05-domain-research.md) | —              |
| [Анализ аналогов](./docs/06-competitive-analysis.md)          | —              |
| [Безопасность](./docs/07-security.md)                         | ГОСТ Р 56939, ФЗ-152 |
| [ER-модель](./docs/08-er-model.md)                            | ГОСТ 19.701    |
| [BPMN-процессы](./docs/09-bpmn-processes.md)                  | BPMN 2.0       |
| [UML-диаграммы](./docs/10-uml-diagrams.md)                    | UML 2.5        |
| [Конечные автоматы](./docs/11-state-machines.md)              | —              |
| [OpenAPI 3.1 спецификация](./docs/12-api-openapi.yaml)        | OpenAPI 3.1    |
| [Развёртывание](./docs/13-deployment.md)                      | —              |
| [Стратегия тестирования](./docs/14-testing-strategy.md)       | ISO/IEC 29119  |
| [CI/CD](./docs/15-cicd.md)                                    | —              |

## Соответствие нормативной базе

Платформа разработана с учётом требований следующих нормативных документов
Российской Федерации:

- **Федеральный закон № 152-ФЗ** «О персональных данных» — обработка ПДн,
  согласия, право на забвение, журналирование доступа.
- **ГОСТ Р 56939-2016** «Защита информации. Разработка безопасного ПО» —
  процессы безопасной разработки (SAST, DAST, threat modeling, SBOM).
- **ГОСТ 34.601-90** «Автоматизированные системы. Стадии создания» —
  стадии создания и сопроводительная документация.
- **ГОСТ 19.xxx** (ЕСПД) — оформление программной документации.
- **Приказ ФСТЭК России № 17** — защита информации в государственных
  информационных системах (применимо для отраслей МЧС, полиция).

Подробности — в документе [docs/07-security.md](./docs/07-security.md).

## Лицензия

Проект распространяется на условиях, описанных в файле [LICENSE](./LICENSE).
Учебный/исследовательский характер использования разрешён без ограничений.

## Авторство

Выпускная квалификационная работа.
Кафедра прикладной информатики.

---

*OPERA — это не очередная тикет-система. Это конструктор процессов
оперативного управления, на котором можно собрать диспетчерскую
систему любого масштаба и для любой отрасли.*
#   O P E R A  
 