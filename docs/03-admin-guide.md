# 03. Руководство администратора OPERA

> Соответствует ГОСТ 19.503-79 «Руководство системного программиста».

## 1. Назначение системы и условия её применения

OPERA — серверное приложение и SPA-клиент, развёртываемые в Docker / Kubernetes.

### Требования к среде:

- **ОС сервера:** Linux 5.10+ (Ubuntu 22.04 LTS, RHEL 9, Astra Linux SE).
- **CPU/RAM:** мин. 4 vCPU / 8 ГБ; рекомендуется 8 vCPU / 16 ГБ.
- **Диск:** SSD ≥ 100 ГБ для данных; raid 1/10 в продакшене.
- **Сеть:** доступ к Internet для tile-серверов карты, push-сервисов.
- **Docker:** ≥ 24.0.

## 2. Установка платформы

### 2.1. Одной командой (быстрый старт)

```bash
git clone <repo> opera && cd opera
cp .env.example .env
# при необходимости отредактируйте секреты в .env (JWT_*, PII_ENCRYPTION_KEY)
docker compose up -d --build
```

После запуска проверьте healthcheck:

```bash
curl http://localhost:3000/api/health
```

### 2.2. Production (Kubernetes)

Используйте манифесты из `infrastructure/k8s/`:

```bash
kubectl apply -k infrastructure/k8s/overlays/prod
```

Параметры (replicas, resources, ingress hosts) задаются в `overlays/prod/kustomization.yaml`.

## 3. Управление пользователями и ролями

### 3.1. Системные роли

| Код              | Назначение |
|------------------|------------|
| SYSTEM_ADMIN     | Полный доступ ко всем тенантам |
| TENANT_ADMIN     | Управление одним тенантом |
| DISPATCHER       | Создание и распределение заявок |
| BRIGADIER        | Управление работой бригады |
| FIELD            | Полевой сотрудник |
| OBSERVER         | Чтение аналитики |

### 3.2. Создание пользователя

1. Зайти как `TENANT_ADMIN`.
2. Перейти в раздел **Пользователи → Создать**.
3. Заполнить ФИО, email, телефон, начальный пароль (≥ 12 символов, политика — см. ниже).
4. Назначить роли (минимум одну).
5. Передать сотруднику логин и пароль через защищённый канал. Пароль должен быть сменён при первом входе.

### 3.3. Парольная политика

- Длина ≥ 12 символов.
- Должен содержать заглавную, строчную, цифру, спецсимвол.
- Блокировка после 5 неудачных попыток на 15 минут.
- Срок действия пароля по умолчанию 90 дней (опционально).

## 4. Конфигурация отраслевых шаблонов

### 4.1. Создание нового тенанта

Через UI:
**Настройки → Тенанты → Создать**, далее выберите отраслевой шаблон:
- `telecom` — интернет-провайдер
- `emergency` — МЧС / Скорая / Полиция
- `construction` — строительство
- `utilities` — ЖКХ
- `energy` — энергетика
- `logistics` — логистика
- `service` — сервисные компании

Платформа автоматически создаст соответствующие типы заявок и workflow.

### 4.2. Редактирование workflow

**Workflow → выбрать → редактор** (визуальный, React Flow).

В редакторе доступны:

- добавление новых состояний (узлов);
- создание переходов (рёбер) с указанием event-кода;
- редактирование `guard` (ABAC-выражение) и `actions` (webhook/notification).

Все изменения версионируются (`WorkflowDefinition.version`).

## 5. Управление геозонами

1. Перейти в **Настройки → Геозоны → Создать**.
2. Нарисовать полигон на карте (либо загрузить GeoJSON).
3. Назначить код, имя, цвет.
4. Привязать к бригадам (на странице бригад).

## 6. Резервное копирование и восстановление

### 6.1. PostgreSQL

```bash
# Полный дамп
docker compose exec postgres pg_dump -U opera -F c -f /tmp/opera.dump opera
docker cp opera-postgres:/tmp/opera.dump ./backups/opera_$(date +%F).dump

# Восстановление
docker compose exec -T postgres pg_restore -U opera -d opera --clean --if-exists < opera_2026-05-27.dump
```

Рекомендуется настроить `pg_basebackup` + WAL-archiving (см. `infrastructure/postgres/`).

### 6.2. MinIO

Используйте `mc mirror` для синхронизации в офсайт-хранилище:

```bash
mc mirror --watch local/opera-files s3-offsite/opera-backup
```

### 6.3. Восстановление после катастрофы

1. Развернуть инфраструктуру (docker compose / k8s).
2. Восстановить PostgreSQL из `pg_restore`.
3. Восстановить MinIO из mirror-копии.
4. Запустить backend, дождаться `health: ok`.
5. Проверить целостность журнала аудита: `GET /api/v1/audit/integrity`.

## 7. Мониторинг и логирование

- **Prometheus:** <http://localhost:9090>
- **Grafana:** <http://localhost:3001>
- **Логи backend:** `docker compose logs -f backend` (pino JSON).

### Ключевые метрики

| Метрика | Смысл |
|---------|-------|
| `opera_http_requests_total` | Количество HTTP-запросов по маршрутам |
| `opera_http_request_duration_seconds` | Гистограмма времени ответа |
| `opera_workflow_transitions_total` | Количество переходов состояний |
| `opera_process_resident_memory_bytes` | Память процесса |

## 8. Журнал аудита (ФЗ-152)

Все действия записываются в таблицу `AuditEvent` с HMAC-цепочкой.
Проверка целостности — `GET /api/v1/audit/integrity` (требуется право
`security:audit:read`).

Срок хранения — 365 дней (по умолчанию), настраивается через
`AUDIT_LOG_RETENTION_DAYS`.

## 9. Обновление платформы

```bash
git pull
docker compose pull
docker compose up -d --build backend frontend
docker compose exec backend pnpm prisma migrate deploy
```

В production используйте rolling-update Kubernetes:

```bash
kubectl set image deployment/opera-backend backend=opera/backend:1.1.0
kubectl rollout status deployment/opera-backend
```

## 10. Типовые инциденты и их решение

| Симптом                                    | Возможная причина                          | Действия |
|--------------------------------------------|--------------------------------------------|----------|
| Backend не стартует, ошибка `ECONNREFUSED` | PostgreSQL/Redis не успел подняться        | `docker compose restart backend` |
| WebSocket-клиенты отваливаются             | Неправильный JWT_ACCESS_SECRET             | Проверить `.env`, перевыпустить токены |
| Очередь RabbitMQ растёт                    | Сбой обработчиков                          | Перезапустить worker-под, проверить логи |
| Heatmap пустая                             | Заявки без координат                       | Включить обязательное geocoding на форме |
| 500 при генерации отчёта                   | Нет доступа в MinIO                        | Проверить bucket policy `opera-reports` |

## 11. Контакты и поддержка

- Email технической поддержки: `support@opera.local`
- Issue tracker: GitHub / GitLab
- SLA поддержки: см. договор о сопровождении.
