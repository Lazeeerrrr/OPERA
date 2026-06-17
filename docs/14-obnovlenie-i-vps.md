# OPERA — как сохранять изменения и выкладывать на VPS

Краткая инструкция: что делать после правок **frontend** / **backend**, как перезапускать локально и как развернуть на сервере, чтобы всё заработало сразу.

---

## 1. Как устроен локальный запуск

| Сервис    | Порт | Как попасть |
|-----------|------|-------------|
| Frontend  | 5173 | http://localhost:5173 |
| Backend   | 3000 | http://localhost:3000/api |
| NGINX     | 8080 | http://localhost:8080 (прокси на frontend + API) |
| Swagger   | 3000 | http://localhost:3000/api/docs |

**Первый запуск или после перезагрузки ПК:**

```powershell
cd C:\Users\MineDeb\Desktop\VKR
.\START-AFTER-REBOOT.ps1
```

Скрипт сам поднимет Docker Desktop, соберёт контейнеры, дождётся backend и откроет браузер.

**Быстрый перезапуск (Docker уже работает):**

```powershell
cd C:\Users\MineDeb\Desktop\VKR
docker compose up -d
```

---

## 2. Что сохраняется автоматически

### Код (frontend / backend)

Файлы проекта лежат в папке `VKR` на диске. Достаточно **сохранить файлы в редакторе** (Ctrl+S) — они уже на диске.

### Данные (заявки, пользователи, БД)

Хранятся в **Docker volumes** (`postgres-data`, `minio-data`, `redis-data` и т.д.).

- `docker compose down` — контейнеры останавливаются, **данные остаются**
- `docker compose down -v` — **удаляет все данные** (БД, файлы MinIO). Не используйте без необходимости

### Git (рекомендуется)

Чтобы не потерять историю изменений и удобно заливать на VPS:

```powershell
git add .
git commit -m "описание изменений"
git push origin main
```

На VPS потом достаточно `git pull`.

---

## 3. Изменили FRONTEND — что делать

Папка `frontend/src` **примонтирована** в контейнер. Vite подхватывает правки через HMR — **перезагрузка страницы в браузере обычно не нужна**, изменения видны через 1–3 секунды.

### Обычные правки (`.tsx`, `.ts`, стили)

1. Сохранить файл
2. Обновить вкладку браузера, если HMR не сработал (Ctrl+F5)

### Если добавили npm-пакет или меняли `package.json` / `vite.config.ts`

```powershell
cd C:\Users\MineDeb\Desktop\VKR
docker compose up -d --build frontend
```

### Если frontend «завис» или показывает старый код

```powershell
docker compose restart frontend
# или полная пересборка:
docker compose up -d --build frontend
```

---

## 4. Изменили BACKEND — что делать

Backend **не** примонтирован к исходникам: код компилируется **внутри образа** при сборке. После любых правок в `backend/src` нужна **пересборка**:

```powershell
cd C:\Users\MineDeb\Desktop\VKR
docker compose up -d --build backend
```

Проверка:

```powershell
curl http://localhost:3000/api/health
```

Или откройте Swagger: http://localhost:3000/api/docs

### Ускоренный скрипт (Windows)

```powershell
.\scripts\apply-update.ps1 -Target backend
```

---

## 5. Изменили схему БД (`schema.prisma`)

1. Обновите `backend/prisma/schema.prisma`
2. Создайте SQL-скрипт в `infrastructure/postgres/` (пример: `add-request-schedule.sql`)
3. Примените на работающей БД:

```powershell
cd C:\Users\MineDeb\Desktop\VKR

# скопировать SQL в контейнер postgres
docker compose cp infrastructure/postgres/ВАШ-СКРИПТ.sql postgres:/tmp/migrate.sql

# выполнить
docker compose exec -T postgres psql -U opera -d opera -f /tmp/migrate.sql

# перегенерировать Prisma Client и пересобрать backend
docker compose exec -T backend npx prisma generate
docker compose up -d --build backend
```

> SQL-скрипты используйте с `IF NOT EXISTS` — их можно запускать повторно без ошибок.

---

## 6. Изменили `.env` (SMTP, секреты, URL)

1. Отредактируйте файл `.env` в корне проекта (не коммитьте пароли в git)
2. Перезапустите затронутые сервисы:

```powershell
docker compose up -d --build backend frontend
```

После смены SMTP проверьте отправку через Swagger → `POST /api/v1/auth/test-email`.

---

## 7. Полезные команды

```powershell
# статус контейнеров
docker compose ps

# логи backend (ошибки API)
docker compose logs -f backend

# логи frontend
docker compose logs -f frontend

# остановить всё
docker compose down

# пересобрать всё с нуля
docker compose up -d --build

# применить обновление backend + SQL (скрипт)
.\scripts\apply-update.ps1 -Target all
```

---

## 8. Деплой на VPS (Ubuntu 22.04 / 24.04)

Ниже — рабочая схема «один сервер + Docker Compose + домен + HTTPS».

### 8.1. Подготовка VPS

Подключитесь по SSH:

```bash
ssh root@ВАШ_IP
```

Установите Docker:

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
apt install -y docker-compose-plugin git ufw
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable
```

### 8.2. Загрузка проекта на сервер

**Вариант A — через Git (рекомендуется):**

```bash
cd /opt
git clone https://github.com/ВАШ_РЕПО/opera.git
cd opera
```

**Вариант B — архивом с Windows:**

На ПК:

```powershell
# из папки VKR, без node_modules и volumes
Compress-Archive -Path * -DestinationPath opera.zip
scp opera.zip root@ВАШ_IP:/opt/
```

На VPS:

```bash
cd /opt && unzip opera.zip -d opera && cd opera
```

### 8.3. Production `.env`

```bash
cp .env.example .env
nano .env
```

Обязательно замените:

| Переменная | Пример для VPS |
|------------|----------------|
| `NODE_ENV` | `production` |
| `APP_PUBLIC_URL` | `https://opera.example.com` |
| `APP_URL` | `https://opera.example.com` |
| `API_URL` | `https://opera.example.com/api` |
| `BACKEND_CORS_ORIGINS` | `https://opera.example.com` |
| `JWT_ACCESS_SECRET` | длинная случайная строка 64+ символов |
| `JWT_REFRESH_SECRET` | другая длинная строка |
| `POSTGRES_PASSWORD` | надёжный пароль |
| `RABBITMQ_PASSWORD` | надёжный пароль |
| `MINIO_ROOT_PASSWORD` | надёжный пароль |
| `SMTP_HOST` | `smtp.yandex.ru` (или ваш корп. SMTP) |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` |
| `SMTP_USER` | ваша почта |
| `SMTP_PASSWORD` | пароль приложения |
| `SMTP_FROM_EMAIL` | `no-reply@example.com` |
| `MINIO_PUBLIC_ENDPOINT` | `https://opera.example.com/minio` (если проксируете MinIO) |

### 8.4. Запуск на VPS

```bash
cd /opt/opera

# сборка и старт
docker compose up -d --build

# дождаться backend
curl -sf http://127.0.0.1:3000/api/health && echo OK

# SQL-миграции (все накопленные скрипты по очереди)
for f in infrastructure/postgres/add-request-schedule.sql; do
  docker compose cp "$f" postgres:/tmp/m.sql
  docker compose exec -T postgres psql -U opera -d opera -f /tmp/m.sql
done

docker compose exec -T backend npx prisma generate
docker compose restart backend
```

Проверка до настройки домена:

- Frontend: `http://ВАШ_IP:5173`
- API: `http://ВАШ_IP:3000/api/health`

### 8.5. Домен и HTTPS (Caddy — проще всего)

Установите Caddy как внешний reverse proxy:

```bash
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy
```

Файл `/etc/caddy/Caddyfile`:

```caddy
opera.example.com {
    reverse_proxy /api/* 127.0.0.1:3000
    reverse_proxy /socket.io/* 127.0.0.1:3000
    reverse_proxy /ws/* 127.0.0.1:3000
    reverse_proxy /* 127.0.0.1:5173
}
```

```bash
systemctl reload caddy
```

Caddy сам получит Let's Encrypt сертификат. После этого сайт: `https://opera.example.com`

> Альтернатива: использовать встроенный `opera-nginx` на порту 8080 + certbot — см. `infrastructure/nginx/nginx.conf`.

### 8.6. Обновление на VPS после ваших правок

На **локальном ПК** — commit + push. На **VPS**:

```bash
cd /opt/opera
git pull

# frontend (если менялся)
docker compose up -d --build frontend

# backend (если менялся)
docker compose up -d --build backend

# новые SQL-скрипты (если есть)
docker compose cp infrastructure/postgres/НОВЫЙ.sql postgres:/tmp/m.sql
docker compose exec -T postgres psql -U opera -d opera -f /tmp/m.sql
docker compose exec -T backend npx prisma generate
docker compose restart backend

# проверка
curl -sf http://127.0.0.1:3000/api/health
```

---

## 9. Чеклист «изменил код → всё работает»

| Что меняли | Действие |
|------------|----------|
| `frontend/src/**` | Сохранить файл, подождать HMR |
| `frontend/package.json` | `docker compose up -d --build frontend` |
| `backend/src/**` | `docker compose up -d --build backend` |
| `schema.prisma` | SQL → postgres → `prisma generate` → rebuild backend |
| `.env` | `docker compose up -d --build backend frontend` |
| SQL в `infrastructure/postgres/` | `docker compose cp` + `psql -f` |

---

## 10. Демо-аккаунты (после seed)

| Email | Пароль |
|-------|--------|
| admin@opera.local | Admin1234! |
| dispatcher@opera.local | Disp1234! |
| field@opera.local | Field1234! |

Seed (если БД пустая):

```powershell
docker compose exec -T backend npx prisma db seed
```

---

## 11. Если что-то сломалось

```powershell
# логи
docker compose logs --tail=100 backend
docker compose logs --tail=100 frontend

# полный перезапуск без удаления данных
docker compose down
docker compose up -d --build

# backend не отвечает — проверить health
curl http://localhost:3000/api/health
```

**Частые причины:**

- Docker Desktop не запущен → запустите или `.\START-AFTER-REBOOT.ps1`
- Backend не пересобран после правок → `docker compose up -d --build backend`
- Новые поля в БД → примените SQL из `infrastructure/postgres/`
- 429 Too Many Requests → уже снижен throttling; обновите страницу через минуту

---

*Файл создан для проекта OPERA. Актуальная версия — в репозитории `docs/14-obnovlenie-i-vps.md`.*
