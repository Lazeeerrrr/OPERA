# 13. Развёртывание (deployment)

## 1. Локальное развёртывание (Docker compose)

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec backend pnpm prisma migrate deploy
docker compose exec backend pnpm prisma db seed
```

Доступы:

| Сервис      | URL                              | Логин по умолчанию |
|-------------|----------------------------------|--------------------|
| Frontend    | <http://localhost:5173>          | admin@opera.local / Admin1234! |
| Swagger     | <http://localhost:3000/api/docs> | — |
| Grafana     | <http://localhost:3001>          | admin / admin_change_me |
| Prometheus  | <http://localhost:9090>          | — |
| MinIO       | <http://localhost:9001>          | opera / opera_dev_password_change_me |
| RabbitMQ    | <http://localhost:15672>         | opera / opera_dev_password_change_me |
| PgAdmin     | <http://localhost:5050>          | admin@opera.local / admin |

## 2. Production (Kubernetes)

Используется Kustomize-структура:

```text
infrastructure/k8s/
├── base/
│   ├── kustomization.yaml
│   ├── namespace.yaml
│   ├── configmap.yaml
│   ├── secret.example.yaml
│   ├── postgres-statefulset.yaml
│   ├── redis-statefulset.yaml
│   ├── rabbitmq-statefulset.yaml
│   ├── minio-statefulset.yaml
│   ├── backend-deployment.yaml
│   ├── frontend-deployment.yaml
│   ├── worker-deployment.yaml
│   ├── ingress.yaml
│   └── hpa.yaml
└── overlays/
    ├── staging/
    └── prod/
```

Развёртывание:

```bash
kubectl apply -k infrastructure/k8s/overlays/prod
kubectl rollout status -n opera deploy/opera-backend
```

## 3. Системные требования (production)

| Сегмент    | CPU | RAM | Storage | Replicas |
|------------|----:|----:|--------:|---------:|
| Frontend   |   1 |  256 МБ | — | 2 |
| Backend    |   2 |  2 ГБ   | — | 3+ (HPA) |
| Worker     |   1 |  1 ГБ   | — | 2 |
| PostgreSQL |   4 |  8 ГБ   | 200 ГБ SSD | 1+ replica |
| Redis      |   1 |  1 ГБ   | 10 ГБ | 1+sentinel |
| RabbitMQ   |   1 |  1 ГБ   | 10 ГБ | 1 (3 в HA) |
| MinIO      |   2 |  2 ГБ   | 500 ГБ | 1 (4 в distributed) |
| Prometheus |   1 |  2 ГБ   | 100 ГБ | 1 |
| Grafana    |   1 |  512 МБ | 5 ГБ | 1 |

## 4. Переменные окружения

См. `.env.example`. Критичные для production:

- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — 64+ случайных символов.
- `PII_ENCRYPTION_KEY` — 32 байта (256 бит), base64.
- `POSTGRES_PASSWORD`, `RABBITMQ_PASSWORD`, `MINIO_ROOT_PASSWORD` — из vault.
- `BACKEND_CORS_ORIGINS` — белый список доменов фронтенда.

## 5. Реверс-прокси и TLS

NGINX/Traefik терминирует TLS 1.3, перенаправляет на backend и frontend.
Пример NGINX-конфига — `infrastructure/nginx/nginx.conf`.

Для production:

- Let's Encrypt через cert-manager (k8s) или certbot (bare-metal).
- HSTS включён по умолчанию.
- mTLS для интеграционных клиентов — опционально (Traefik middleware).

## 6. Резервное копирование

| Что | Периодичность | Метод |
|-----|---------------|-------|
| PostgreSQL дамп | каждые 6 ч | `pg_dump` |
| PostgreSQL WAL  | непрерывно | `archive_command` |
| MinIO | ежедневно | `mc mirror` в S3-offsite |
| Configs/Secrets | при изменении | git + sops |

## 7. SBOM (Software Bill of Materials)

Сгенерируйте CycloneDX SBOM:

```bash
npx -y @cyclonedx/cyclonedx-npm --output-file sbom-backend.json backend
npx -y @cyclonedx/cyclonedx-npm --output-file sbom-frontend.json frontend
```

Лицензии используемых компонентов:

- **MIT**: NestJS, React, Material UI, Prisma, Vite, Zustand, TanStack Query, Socket.IO, ioredis, recharts.
- **Apache 2.0**: PostgreSQL, RabbitMQ.
- **BSD-3**: leaflet.
- **AGPL-3.0** (с коммерческой лицензией): MinIO. *При коммерческом
  использовании может потребоваться приобретение лицензии MinIO Inc.*
- **PostgreSQL License**: PostgreSQL (BSD-compatible).

## 8. Наблюдаемость

- **Prometheus** скрапит `/api/metrics` (см. `infrastructure/prometheus/prometheus.yml`).
- **Grafana** — дашборды `Overview`, `API`, `Postgres`, `Workflow`.
- **Loki** — централизованное хранение логов (опционально).
- **Alertmanager** — алерты по нарушению SLO (90 % p95 latency < 500 ms).

## 9. Disaster Recovery (DR)

- RPO: ≤ 5 мин (WAL-shipping в S3).
- RTO: ≤ 60 мин (восстановление из дампа + перенаправление DNS).
- Регулярные DR-тесты (раз в квартал).
