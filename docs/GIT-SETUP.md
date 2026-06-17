# Создание удалённого репозитория и публикация кода

Все команды для **локального ПК** на Windows выполняйте в **PowerShell** (Win + R → `powershell`). Команды для **VPS** — в SSH-сессии на сервер.

---

## Часть 1. Создание аккаунта и репозитория на GitHub

### Шаг 1.1. Регистрация (если аккаунта ещё нет)

1. Откройте https://github.com/signup
2. Email → пароль → username (например, `polevich-philipp`).
3. Подтвердите email — придёт письмо с кодом.

### Шаг 1.2. Создание приватного репозитория

1. После входа: верхний правый угол → значок «+» → **New repository**.
2. Заполните форму:
   - **Repository name**: `opera`
   - **Description**: `Информационная система оперативного планирования (ВКР)`
   - **Visibility**: **Private** ⚠ (важно — там пароли в истории и т.д.)
   - **Initialize with README**: **снять галочку** (репо сделаете чистым).
   - **Add .gitignore / license**: оставить **None**.
3. Нажмите **Create repository**.
4. На следующей странице запомните URL вида `https://github.com/<USERNAME>/opera.git` — его подставите в команды ниже.

---

## Часть 2. Настройка Git на локальном ПК

### Шаг 2.1. Проверка наличия Git

```powershell
git --version
```

Если выдаёт версию — Git уже установлен. Если ошибка — скачайте и установите Git for Windows: https://git-scm.com/download/win (стандартные настройки в инсталляторе).

### Шаг 2.2. Имя и email для коммитов

```powershell
git config --global user.name "Полевич Филипп"
git config --global user.email "ваш-email@example.com"
git config --global init.defaultBranch main
```

---

## Часть 3. Авторизация GitHub через Personal Access Token (PAT)

GitHub давно отказался от паролей при пуше — используются **PAT-токены**. Создаём один раз, используем как пароль.

### Шаг 3.1. Создать токен

1. На GitHub: правый верхний угол → ваш аватар → **Settings** → внизу слева **Developer settings**.
2. **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
3. Заполните:
   - **Note**: `opera-vps`
   - **Expiration**: 90 days (или No expiration, если боитесь забыть продлить).
   - **Scopes**: поставьте галочку только на **`repo`** (полный доступ к приватным репо).
4. Нажмите **Generate token** внизу страницы.
5. **Скопируйте токен** (вида `ghp_...`) — он показывается **один раз**. Сохраните в надёжное место (например, в менеджер паролей или в `.txt`-файл).

### Шаг 3.2. Один раз ввести токен в Windows

При первом push Windows спросит логин и пароль:
- **Username**: ваш GitHub username
- **Password**: вместо пароля — **вставьте PAT-токен** (Ctrl+V; токен будет невидим при вводе — это нормально).

После первого ввода Windows сохранит токен в Credential Manager и больше спрашивать не будет.

---

## Часть 4. Инициализация репозитория и первый push

В **корне проекта** на локальном ПК:

```powershell
cd C:\Users\MineDeb\Desktop\VKR

# Инициализировать git
git init -b main

# Проверить что войдёт в коммит
git status

# Добавить все файлы (.gitignore автоматически исключит node_modules, .env, скриншоты)
git add .

# Первый коммит
git commit -m "Initial commit: OPERA platform"

# Привязать удалённый репозиторий (замените USERNAME на ваш)
git remote add origin https://github.com/USERNAME/opera.git

# Запушить (попросит логин/пароль — вводите username и PAT-токен)
git push -u origin main
```

После успешного push обновите страницу репозитория на GitHub — увидите все файлы.

### Что делать если первый коммит огромный

Может оказаться, что коммит весит сотни мегабайт из-за случайно попавших файлов. Проверьте:

```powershell
# Размер того, что войдёт в репо
git ls-files | %{ Get-Item $_ -ErrorAction SilentlyContinue } | Measure-Object -Sum Length | Select-Object @{N='MB';E={[math]::Round($_.Sum/1MB,1)}}
```

Должно быть в районе **5–20 МБ**. Если больше — посмотрите, что попало:

```powershell
git ls-files | %{ [PSCustomObject]@{ File=$_; Size=(Get-Item $_ -ErrorAction SilentlyContinue).Length } } | Sort-Object Size -Desc | Select-Object -First 20
```

Если попали ненужные файлы (например, `.docx`, `.pptx`, `screenshots/*.png`) — удалите их из индекса и улучшите `.gitignore`:

```powershell
git rm --cached -r "docs/diploma/screenshots"
git rm --cached "docs/diploma/VKR Fixed.docx"
git rm --cached "docs/diploma/Презентация защиты.pptx"
# ... и т.д.

git add .gitignore
git commit -m "Remove generated artifacts from git"
git push
```

---

## Часть 5. Развёртывание на VPS из репозитория

### Шаг 5.1. Создать deploy-key для VPS (read-only SSH-ключ для git pull)

Это безопаснее, чем хранить PAT-токен на сервере.

**На VPS:**

```bash
ssh-keygen -t ed25519 -C "opera-deploy" -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub
```

Скопируйте вывод (одна строка от `ssh-ed25519 AAAA...` до конца).

### Шаг 5.2. Добавить ключ в репозиторий GitHub

1. На GitHub: ваш репозиторий `opera` → **Settings** → **Deploy keys** → **Add deploy key**.
2. **Title**: `opera-vps`
3. **Key**: вставьте скопированную строку.
4. **Allow write access**: **снять галочку** (read-only достаточно).
5. **Add key**.

### Шаг 5.3. Настроить SSH-конфиг на VPS

```bash
cat > ~/.ssh/config << 'EOF'
Host github-opera
    HostName github.com
    User git
    IdentityFile ~/.ssh/github_deploy
    IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config

# Принять отпечаток сервера github.com
ssh -o StrictHostKeyChecking=accept-new -T git@github.com 2>&1 | grep -i "successfully\|hi"
```

Должны увидеть: `Hi USERNAME/opera! You've successfully authenticated...`

### Шаг 5.4. Клонировать репозиторий на VPS

```bash
mkdir -p /opt && cd /opt
git clone github-opera:USERNAME/opera.git opera
cd opera
ls -la
```

Готово — код OPERA на VPS, привязан к GitHub без пароля. Дальше следуйте **Части 6 и далее** из файла `VPS-DEPLOY-FROM-SCRATCH.md` (конфигурация `.env`, сборка контейнеров и т.д.).

---

## Часть 6. Дальнейший рабочий процесс

### Локально внесли правки → выкатили на VPS

```powershell
# Локально на Windows
cd C:\Users\MineDeb\Desktop\VKR
git add .
git commit -m "описание правок"
git push
```

```bash
# На VPS
cd /opt/opera
git pull
docker compose up -d --build backend frontend
docker compose exec -T backend npx prisma migrate deploy
```

### Полезные команды

```powershell
# Что изменилось локально, но не закоммичено
git status

# Какие именно строки поменялись
git diff

# История коммитов
git log --oneline --decorate -20

# Откат локальных изменений в файле
git checkout -- путь/к/файлу
```

---

## Возможные ошибки

### `fatal: Authentication failed` при push

Использовали обычный пароль вместо PAT-токена. Создайте токен (Часть 3.1) и снова попробуйте; в окне ввода логина/пароля Windows подставьте username и PAT.

### `remote: Repository not found`

Опечатка в `git remote add origin URL`. Проверьте:

```powershell
git remote -v
# должен показать https://github.com/USERNAME/opera.git
```

Исправить:

```powershell
git remote set-url origin https://github.com/USERNAME/opera.git
```

### `Permission denied (publickey)` при `git clone github-opera:...` на VPS

Deploy-key не добавлен в репозиторий или не назначен в `~/.ssh/config`. Проверьте:

```bash
ssh -T git@github.com -i ~/.ssh/github_deploy
# должно вернуть: Hi USERNAME/opera!
```

Если возвращает `Permission denied` — пересоздайте deploy-key (Часть 5.1) и заново добавьте его в Settings → Deploy keys.

### Push огромного коммита висит на «Writing objects 99%»

Скорее всего попали бинарные файлы. Прервите (Ctrl+C), удалите их из индекса (см. конец Части 4), сделайте новый коммит и push.

---

## Чеклист

- [ ] Аккаунт GitHub создан, email подтверждён.
- [ ] Приватный репозиторий `opera` создан.
- [ ] Git локально настроен с вашим именем и email.
- [ ] PAT-токен сгенерирован и сохранён.
- [ ] Локально выполнен `git init` + `add` + `commit` + `push`, файлы видны на github.com.
- [ ] Размер коммита не превышает ~30 МБ (если больше — почистили).
- [ ] На VPS сгенерирован deploy-key и добавлен в Settings → Deploy keys.
- [ ] Конфиг `~/.ssh/config` на VPS настроен.
- [ ] `git clone github-opera:USERNAME/opera.git` отработал без пароля.
- [ ] Дальше по `VPS-DEPLOY-FROM-SCRATCH.md` Часть 6 → 12.
