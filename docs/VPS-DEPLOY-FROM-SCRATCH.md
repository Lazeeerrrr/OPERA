# Полное развёртывание OPERA на VPS с нуля

Инструкция написана так, чтобы команды можно было копировать **построчно** и всё сразу заработало. Подразумевается **Ubuntu Server LTS 22.04 или 24.04** на VPS у любого провайдера (Selectel, Timeweb, Yandex Cloud, AWS Lightsail, Hetzner и др.).

Все команды выполняются под пользователем `root`. Если у вашего провайдера root по умолчанию недоступен — добавляйте `sudo` к каждой команде или сначала выполните `sudo -i`.

---

## Часть 0. Что вам понадобится

- **Доступ к VPS по SSH:** IP-адрес, пароль или приватный ключ.
- **Доменное имя**, направленное на IP сервера. Если домена нет — пока пропустите шаги с HTTPS, всё будет работать по IP.
- **SMTP-аккаунт** для отправки писем регистрации и QR-кодов 2FA. Подойдёт Yandex (бесплатно), Mail.ru, Gmail App Password, корпоративный почтовик.

---

## Часть 1. Снести старое приложение полностью

Есть два пути. **Первый — гарантированно чистый и быстрый, рекомендую его.**

### Вариант A. Переустановка ОС через панель провайдера ⭐ рекомендую

Это занимает 3–5 минут и даёт **полностью чистый сервер**, как будто вы его только что купили. **Все следы предыдущего приложения исчезнут — ОС, БД, файлы, конфиги, контейнеры, всё.**

1. Зайдите в **личный кабинет вашего VPS-провайдера** (панель управления).
2. Найдите ваш сервер → раздел **«Переустановка ОС»** / «Reinstall» / «Reset image».
3. Выберите образ **Ubuntu 24.04 LTS** (или 22.04, если 24-го нет) → нажмите «Переустановить».
4. Дождитесь окончания (обычно 2–5 минут).
5. Получите **новый пароль root** (или используйте старый SSH-ключ — он сохраняется в большинстве панелей).
6. Подключитесь по SSH к свежей ОС и переходите к **Части 2**.

> Где найти переустановку у популярных провайдеров: Selectel — «Управление ОС → Переустановить», Timeweb — «Действия → Переустановить ОС», Hetzner — «Rebuild».

### Вариант Б. Ручная очистка без переустановки

Используйте, если переустановка ОС невозможна (например, на сервере есть что-то ценное, что вы хотите сохранить отдельно). **Команды выполнять последовательно**, копируя по одной.

```bash
# Подключиться к VPS
ssh root@<IP-АДРЕС>

# 1. Остановить и снести всё, что развёрнуто через Docker
docker stop $(docker ps -aq) 2>/dev/null
docker rm   $(docker ps -aq) 2>/dev/null
docker rmi  $(docker images -q) -f 2>/dev/null
docker volume rm $(docker volume ls -q) 2>/dev/null
docker network prune -f 2>/dev/null
docker system prune -af --volumes 2>/dev/null

# 2. Снести сам Docker (потом установим заново)
apt remove --purge -y docker.io docker-ce docker-ce-cli containerd.io \
    docker-buildx-plugin docker-compose-plugin
rm -rf /var/lib/docker /etc/docker

# 3. Снести классические веб-стеки, если стояли
systemctl stop nginx apache2 caddy mysql mariadb postgresql php*-fpm 2>/dev/null
systemctl disable nginx apache2 caddy mysql mariadb postgresql php*-fpm 2>/dev/null
apt remove --purge -y \
    nginx nginx-common nginx-core \
    apache2 apache2-utils \
    caddy \
    mysql-server mysql-client mariadb-server mariadb-client \
    postgresql postgresql-contrib \
    'php*' \
    redis-server \
    rabbitmq-server
rm -rf /etc/nginx /var/log/nginx /var/www \
       /etc/apache2 /var/log/apache2 \
       /etc/caddy /var/lib/caddy \
       /etc/mysql /var/lib/mysql \
       /etc/postgresql /var/lib/postgresql \
       /etc/redis /var/lib/redis \
       /etc/rabbitmq /var/lib/rabbitmq \
       /etc/php

# 4. Снести node.js / pnpm / npm-кэши, если были
apt remove --purge -y nodejs npm
rm -rf /usr/local/lib/node_modules ~/.npm ~/.pnpm-store ~/.cache/pnpm

# 5. Удалить пользовательские каталоги старого проекта
rm -rf /opt/* /srv/* /var/www/* /home/*/app /home/*/src

# 6. Очистить cron-задачи (если были у предыдущего приложения)
crontab -r 2>/dev/null
rm -rf /etc/cron.d/old-app* /etc/cron.daily/old-app* /etc/cron.hourly/old-app*

# 7. Убрать osudoremnant — освободить пакеты и место
apt autoremove --purge -y
apt clean
journalctl --rotate
journalctl --vacuum-time=1s

# 8. Проверка: что слушает порты — должно быть только sshd
ss -tlnp
```

После этого сервер можно считать чистым. Переходите к Части 2.

---

## Часть 2. Подготовка чистого сервера

```bash
# Подключитесь по SSH (если ещё не подключены)
ssh root@<IP-АДРЕС>

# Обновить систему
apt update && apt upgrade -y

# Сменить пароль root, если ещё не меняли
passwd

# Установить часовой пояс
timedatectl set-timezone Europe/Simferopol

# Установить базовые пакеты
apt install -y \
    curl wget git nano htop \
    ca-certificates apt-transport-https gnupg lsb-release \
    ufw \
    debian-keyring debian-archive-keyring openssl

# Настроить файрволл UFW: разрешить только SSH, HTTP, HTTPS
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status verbose
```

---

## Часть 3. Установка Docker

```bash
# Установить Docker по официальному скрипту
curl -fsSL https://get.docker.com | sh

# Установить плагин docker compose v2 (обычно ставится со скриптом, но на всякий случай)
apt install -y docker-compose-plugin

# Проверка
docker --version
docker compose version
```

---

## Часть 4. Установка Caddy (HTTPS с автосертификатом)

Caddy автоматически получает и обновляет TLS-сертификаты от Let's Encrypt. Это самый простой путь к HTTPS.

```bash
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | tee /etc/apt/sources.list.d/caddy-stable.list

apt update
apt install -y caddy

systemctl enable caddy
caddy version
```

> Если домена пока нет — оставьте Caddy без конфига; будете заходить по `http://<IP>:8080` (через NGINX-контейнер, который входит в стек OPERA).

---

## Часть 5. Загрузка кода OPERA на VPS

Выберите **один** из трёх вариантов:

### Вариант 5a. Через GitHub/GitLab (если есть удалённый репозиторий)

```bash
mkdir -p /opt && cd /opt
git clone https://github.com/<ваш-пользователь>/<ваш-репозиторий>.git opera
cd opera
ls -la
```

### Вариант 5b. Через прямую загрузку с локального ПК

На **локальном Windows-ПК** запустите PowerShell в папке проекта:

```powershell
# 1. Сжать проект без node_modules и скриншотов
cd C:\Users\MineDeb\Desktop\VKR

# Список того, что НЕ нужно копировать
$exclude = @(
    'node_modules', 'frontend\node_modules', 'backend\node_modules',
    'docs\diploma\node_modules', 'docs\diploma\screenshots',
    '.git', 'frontend\dist', 'backend\dist', '.env'
)

# Создать архив (можно через 7-Zip или встроенный Compress-Archive)
Compress-Archive -Path .\backend, .\frontend, .\infrastructure, .\docker-compose.yml, .\.env.example, .\scripts -DestinationPath opera.zip -Force

# 2. Залить на VPS
scp opera.zip root@<IP-АДРЕС>:/opt/opera.zip
```

На VPS:

```bash
mkdir -p /opt/opera && cd /opt/opera
apt install -y unzip
unzip /opt/opera.zip -d /opt/opera
rm /opt/opera.zip
ls -la
```

### Вариант 5c. Через rsync (если у вас Linux/macOS-локалка или WSL)

```bash
rsync -avz --exclude='node_modules' --exclude='.git' --exclude='dist' \
    --exclude='docs/diploma/screenshots' --exclude='.env' \
    /path/to/VKR/ root@<IP-АДРЕС>:/opt/opera/
```

---

## Часть 6. Конфигурация .env (КРИТИЧНО)

```bash
cd /opt/opera
cp .env.example .env

# Сгенерировать криптостойкие секреты (записать вывод и подставить в .env)
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 64)"
echo "JWT_REFRESH_SECRET=$(openssl rand -hex 64)"
echo "PII_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=')"
echo "RABBITMQ_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=')"
echo "MINIO_ROOT_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=')"
echo "GRAFANA_ADMIN_PASSWORD=$(openssl rand -base64 16 | tr -d '/+=')"

# Открыть редактор и подставить значения
nano .env
```

В редакторе nano замените **минимум** следующие переменные. Ниже — готовый шаблон того, что должно получиться (подставьте свой домен и сгенерированные секреты):

```ini
NODE_ENV=production
TZ=Europe/Simferopol
APP_NAME=OPERA
APP_URL=https://opera.example.com
API_URL=https://opera.example.com/api
APP_PUBLIC_URL=https://opera.example.com

BACKEND_PORT=3000
BACKEND_HOST=0.0.0.0
BACKEND_GLOBAL_PREFIX=api
BACKEND_LOG_LEVEL=info
BACKEND_CORS_ORIGINS=https://opera.example.com

POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_USER=opera
POSTGRES_PASSWORD=ВАШ_СГЕНЕРИРОВАННЫЙ_ПАРОЛЬ
POSTGRES_DB=opera
DATABASE_URL=postgresql://opera:ВАШ_ПАРОЛЬ@postgres:5432/opera?schema=public&connection_limit=20

REDIS_URL=redis://redis:6379/0

RABBITMQ_HOST=rabbitmq
RABBITMQ_PORT=5672
RABBITMQ_USER=opera
RABBITMQ_PASSWORD=ВАШ_ПАРОЛЬ_RABBIT
RABBITMQ_URL=amqp://opera:ВАШ_ПАРОЛЬ_RABBIT@rabbitmq:5672/

MINIO_ENDPOINT=minio
MINIO_PORT=9000
MINIO_ROOT_USER=opera
MINIO_ROOT_PASSWORD=ВАШ_ПАРОЛЬ_MINIO
MINIO_REGION=us-east-1
MINIO_BUCKET_FILES=opera-files
MINIO_BUCKET_REPORTS=opera-reports
MINIO_USE_SSL=false
MINIO_PUBLIC_ENDPOINT=https://opera.example.com/minio

JWT_ACCESS_SECRET=ВАША_64-СИМВОЛЬНАЯ_СТРОКА
JWT_REFRESH_SECRET=ДРУГАЯ_64-СИМВОЛЬНАЯ_СТРОКА
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=30d
PASSWORD_SALT_ROUNDS=12
ENABLE_2FA=true

AUDIT_LOG_RETENTION_DAYS=365
PII_ENCRYPTION_KEY=ВАШ_32-БАЙТОВЫЙ_BASE64

# === SMTP. Пример для Yandex (адрес @yandex.ru):
SMTP_HOST=smtp.yandex.ru
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=ваш-логин@yandex.ru
SMTP_PASSWORD=ваш-пароль-приложения-Yandex
SMTP_FROM_NAME=OPERA
SMTP_FROM_EMAIL=ваш-логин@yandex.ru

GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=ВАШ_ПАРОЛЬ_GRAFANA

TOTP_ISSUER=OPERA
TOTP_WINDOW=1
```

**Важно:**
- `APP_PUBLIC_URL`, `APP_URL`, `API_URL` и `BACKEND_CORS_ORIGINS` указывайте **с https://** и без слэша на конце.
- Если домена нет — подставьте `http://<IP-АДРЕС>:8080` во все четыре переменные. Тогда система будет работать без HTTPS.
- В Yandex для SMTP создайте «Пароль приложения»: Яндекс ID → Безопасность → Пароли приложений → «Почта». Обычный пароль не подойдёт.
- Сохраните и закройте: `Ctrl+O`, `Enter`, `Ctrl+X`.

---

## Часть 7. Сборка и запуск всех контейнеров

```bash
cd /opt/opera

# Собрать образы и запустить (первый билд ~5–15 минут)
docker compose up -d --build

# Подождать, пока поднимутся БД, Redis, RabbitMQ, MinIO, backend
sleep 30

# Дождаться отклика backend (он сам делает /api/health)
for i in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health || echo "000")
    if [ "$code" = "200" ]; then
        echo "Backend OK"; break
    fi
    echo "Wait $i: $code"; sleep 5
done

# Применить миграции БД и наполнение начальными данными
docker compose exec -T backend npx prisma migrate deploy
docker compose exec -T backend npx prisma db seed

# Применить дополнительные SQL-патчи (расписание выездов и др.)
for f in infrastructure/postgres/add-request-schedule.sql; do
    docker compose cp "$f" postgres:/tmp/m.sql
    docker compose exec -T postgres psql -U opera -d opera -f /tmp/m.sql
done

# Проверка: все 9 контейнеров должны быть Up (healthy)
docker compose ps
```

Если какой-то контейнер «Restarting» или «Exited» — посмотрите логи:

```bash
docker compose logs --tail=80 backend
docker compose logs --tail=80 frontend
docker compose logs --tail=80 postgres
```

---

## Часть 8. Настройка домена и HTTPS (через Caddy)

### Шаг 8.1. DNS

В панели регистратора домена создайте две A-записи на IP-адрес VPS:

```
opera.example.com   A   <IP-АДРЕС>
www.opera.example.com   A   <IP-АДРЕС>
```

Подождите 1–10 минут, пока DNS обновится. Проверка с VPS:

```bash
dig opera.example.com +short
# должен вернуть ваш IP
```

### Шаг 8.2. Конфигурация Caddy

```bash
cat > /etc/caddy/Caddyfile << 'EOF'
opera.example.com, www.opera.example.com {
    encode gzip zstd

    reverse_proxy /api/*       127.0.0.1:3000
    reverse_proxy /socket.io/* 127.0.0.1:3000
    reverse_proxy /ws/*        127.0.0.1:3000
    reverse_proxy /minio/*     127.0.0.1:9000
    reverse_proxy /*           127.0.0.1:5173

    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
    }
}
EOF

# Заменить opera.example.com на ваш реальный домен:
sed -i 's/opera.example.com/ВАШ-ДОМЕН/g' /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile   # проверить, что подставилось правильно

# Применить конфигурацию
systemctl reload caddy
systemctl enable caddy
systemctl status caddy --no-pager | head -15
```

При первом обращении Caddy автоматически получит сертификат от Let's Encrypt и подключит HTTPS. Через ~30 секунд проверьте:

```bash
curl -I https://ВАШ-ДОМЕН
# должен вернуть HTTP/2 200 ... + Strict-Transport-Security
```

---

## Часть 9. Проверка и первый вход

Откройте в браузере: **`https://ВАШ-ДОМЕН/`**

Войдите в систему демо-учётной записью администратора:

```
Email:    admin@opera.local
Пароль:   Admin1234!
```

Сразу попадёте на **экран онбординга** — выберите отрасль (например, «Операторы связи» или «Пожарная служба»). Через секунду интерфейс адаптируется под выбранную отрасль.

**После первого входа сразу:**

1. Зайдите в **Настройки → Профиль** под administraторoм → смените пароль.
2. **Создайте свою учётную запись администратора** через `Пользователи → Добавить`.
3. Удалите или отключите тестовых пользователей `admin@opera.local`, `dispatcher@opera.local`, `field@opera.local`.

---

## Часть 10. Резервное копирование (cron)

```bash
mkdir -p /opt/backups
cat > /opt/opera/backup.sh << 'EOF'
#!/bin/bash
set -e
DATE=$(date +%Y%m%d-%H%M)
DEST=/opt/backups
cd /opt/opera

# Дамп PostgreSQL
docker compose exec -T postgres pg_dump -U opera opera | gzip > $DEST/db-$DATE.sql.gz

# Зеркало MinIO (опционально)
docker compose exec -T minio mc alias set local http://localhost:9000 \
    "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" 2>/dev/null || true
docker compose exec -T minio mc mirror --overwrite local/opera-files /tmp/files-mirror 2>/dev/null || true

# Удалить бэкапы старше 30 дней
find $DEST -name "db-*.sql.gz" -mtime +30 -delete
EOF
chmod +x /opt/opera/backup.sh

# Добавить в cron — ежедневно в 03:00
( crontab -l 2>/dev/null; echo "0 3 * * * /opt/opera/backup.sh >> /var/log/opera-backup.log 2>&1" ) | crontab -

# Проверка
crontab -l
```

Восстановление из бэкапа (если понадобится):

```bash
gunzip -c /opt/backups/db-20260620-0300.sql.gz | \
    docker compose exec -T postgres psql -U opera -d opera
```

---

## Часть 11. Обновление системы при выпуске новых версий

Когда вы вносите правки локально и хотите выкатить их на VPS:

```bash
cd /opt/opera

# Получить свежий код
git pull origin main          # для варианта 5a с git
# или заново через scp/rsync для вариантов 5b/5c

# Пересобрать только изменившиеся контейнеры
docker compose up -d --build backend frontend

# Применить новые миграции, если есть
docker compose exec -T backend npx prisma migrate deploy

# Проверка
curl -sf https://ВАШ-ДОМЕН/api/health && echo " — Backend OK"
docker compose ps
```

---

## Часть 12. Что делать, если что-то пошло не так

### Backend не отвечает

```bash
docker compose logs --tail=100 backend
docker compose restart backend
```

### Caddy не выдал сертификат

```bash
# Посмотреть лог Caddy
journalctl -u caddy -n 50 --no-pager

# Частые причины:
# 1. DNS ещё не обновился — подождать 10–30 минут.
# 2. Брандмауэр закрыл порт 80 (нужен для ACME-challenge) — проверить ufw status.
# 3. Уже стоит другой веб-сервер на 80 порту — проверить: ss -tlnp | grep ':80'
```

### Перезапустить весь стек

```bash
cd /opt/opera
docker compose down
docker compose up -d
```

### Снести всё и начать заново (без удаления ОС)

```bash
cd /opt/opera
docker compose down -v        # -v ВАЖНО: удалит volumes (БД, MinIO)
docker compose up -d --build
docker compose exec -T backend npx prisma migrate deploy
docker compose exec -T backend npx prisma db seed
```

### Проверить что и куда смотрит на сервере

```bash
ss -tlnp                  # все слушающие порты
docker compose ps         # состояние контейнеров OPERA
systemctl status caddy    # состояние Caddy
ufw status                # состояние файрволла
```

---

## Часть 13. Минимальные системные требования

| Параметр | Минимум | Рекомендуется |
|---|---|---|
| CPU | 2 vCPU | 4 vCPU |
| RAM | 4 ГБ | 8 ГБ |
| Диск | 40 ГБ | 80 ГБ SSD |
| Канал | 100 Мбит/с | 1 Гбит/с |
| ОС | Ubuntu Server LTS 22.04 | Ubuntu Server LTS 24.04 |

Для 200+ одновременных пользователей рекомендуется выделить отдельный VPS под PostgreSQL.

---

## Чеклист «всё готово»

- [ ] VPS чистый (Часть 1).
- [ ] Файрволл настроен, открыты порты 22/80/443 (Часть 2).
- [ ] Установлен Docker и плагин compose (Часть 3).
- [ ] Установлен Caddy (Часть 4).
- [ ] Код OPERA залит в `/opt/opera` (Часть 5).
- [ ] Файл `.env` создан, секреты сгенерированы и подставлены (Часть 6).
- [ ] `docker compose ps` показывает 9 контейнеров в состоянии Up (Часть 7).
- [ ] Миграции БД применены, демо-данные загружены (Часть 7).
- [ ] DNS указывает на IP сервера, Caddy выдал сертификат (Часть 8).
- [ ] `https://ВАШ-ДОМЕН/api/health` возвращает `200 OK` (Часть 9).
- [ ] Создан собственный администратор, демо-аккаунты отключены (Часть 9).
- [ ] Резервное копирование в cron (Часть 10).

После прохождения этого чек-листа платформа готова к промышленному использованию.
