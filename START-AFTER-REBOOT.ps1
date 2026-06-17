#requires -Version 5.1
# OPERA - automatic startup after reboot (Windows PowerShell 5.1 compatible).

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  OPERA - automatic startup'                                  -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan

# 1. Docker CLI in PATH ------------------------------------------------------
$dockerBin = 'C:\Program Files\Docker\Docker\resources\bin'
if (-not (Test-Path $dockerBin)) {
    Write-Host '[!] Docker Desktop is not installed.' -ForegroundColor Red
    exit 1
}
if ($env:Path -notlike "*$dockerBin*") { $env:Path += ";$dockerBin" }

# 2. Launch Docker Desktop and wait for daemon -------------------------------
Write-Host ''
Write-Host '[1/6] Launching Docker Desktop...' -ForegroundColor Yellow
$dockerApp = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $dockerApp -WindowStyle Hidden
}
$deadline = (Get-Date).AddMinutes(6)
$ready = $false
while ((Get-Date) -lt $deadline) {
    docker info > $null 2>&1
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Write-Host ('    waiting daemon... ' + (Get-Date).ToString('HH:mm:ss')) -ForegroundColor DarkGray
    Start-Sleep -Seconds 6
}
if (-not $ready) {
    Write-Host '[!] Docker daemon did not become ready in 6 minutes.' -ForegroundColor Red
    Write-Host '    Open Docker Desktop manually, wait for the green status, then rerun this script.' -ForegroundColor Red
    exit 1
}
Write-Host '    Docker daemon ready.' -ForegroundColor Green
docker --version

# 3. .env file ---------------------------------------------------------------
Write-Host ''
Write-Host '[2/6] Configuring environment (.env)...' -ForegroundColor Yellow
if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    Write-Host '    Created .env from .env.example' -ForegroundColor Green
} else {
    Write-Host '    .env already exists.' -ForegroundColor Green
}

# 4. docker compose up -------------------------------------------------------
Write-Host ''
Write-Host '[3/6] Building and starting containers (first build: 5-15 minutes)...' -ForegroundColor Yellow
docker compose up -d --build
if ($LASTEXITCODE -ne 0) {
    Write-Host '[!] docker compose up failed.' -ForegroundColor Red
    exit 1
}

# 5. Wait for backend healthcheck --------------------------------------------
Write-Host ''
Write-Host '[4/6] Waiting for backend healthcheck...' -ForegroundColor Yellow
$deadline = (Get-Date).AddMinutes(3)
$apiOk = $false
while ((Get-Date) -lt $deadline) {
    try {
        $resp = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -UseBasicParsing -TimeoutSec 3
        if ($resp.StatusCode -eq 200) { $apiOk = $true; break }
    } catch { }
    Write-Host '    backend not ready yet...' -ForegroundColor DarkGray
    Start-Sleep -Seconds 6
}
if (-not $apiOk) {
    Write-Host '[!] Backend is not responding on /api/health.' -ForegroundColor Red
    Write-Host '    Inspect logs: docker compose logs -f backend' -ForegroundColor Yellow
    exit 1
}
Write-Host '    backend is ready.' -ForegroundColor Green

# 6. Migrations + seed (two separate calls, no '&&') -------------------------
Write-Host ''
Write-Host '[5/6] Applying Prisma migrations and seeding...' -ForegroundColor Yellow
docker compose exec -T backend npx prisma migrate deploy
docker compose exec -T backend npx prisma db seed
if ($LASTEXITCODE -ne 0) {
    Write-Host '    Seed returned non-zero exit code; check manually if needed.' -ForegroundColor Yellow
}

# Optional SQL patches (idempotent)
Write-Host '    Applying SQL patches...' -ForegroundColor DarkGray
$scheduleSql = Join-Path $PSScriptRoot 'infrastructure\postgres\add-request-schedule.sql'
if (Test-Path $scheduleSql) {
    docker compose cp $scheduleSql postgres:/tmp/add-schedule.sql
    docker compose exec -T postgres psql -U opera -d opera -f /tmp/add-schedule.sql
}

# 7. Open browser ------------------------------------------------------------
Write-Host ''
Write-Host '[6/6] Opening UI in default browser...' -ForegroundColor Yellow
Start-Process 'http://localhost:5173'

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  OPERA is up and running!'                                    -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  Frontend:  http://localhost:5173'        -ForegroundColor Cyan
Write-Host '  Swagger:   http://localhost:3000/api/docs' -ForegroundColor Cyan
Write-Host '  Grafana:   http://localhost:3001  (admin / admin_change_me)' -ForegroundColor Cyan
Write-Host '  RabbitMQ:  http://localhost:15672 (opera / opera_dev_password_change_me)' -ForegroundColor Cyan
Write-Host '  MinIO:     http://localhost:9001  (opera / opera_dev_password_change_me)' -ForegroundColor Cyan
Write-Host '  PgAdmin:   http://localhost:5050  (admin@opera.local / admin)' -ForegroundColor Cyan
Write-Host ''
Write-Host '  Demo accounts:' -ForegroundColor Cyan
Write-Host '    admin@opera.local      / Admin1234!' -ForegroundColor White
Write-Host '    dispatcher@opera.local / Disp1234!' -ForegroundColor White
Write-Host '    brigadier@opera.local  / Brig1234!' -ForegroundColor White
Write-Host '    field@opera.local      / Field1234!' -ForegroundColor White
Write-Host ''
Write-Host '  Useful commands:' -ForegroundColor Cyan
Write-Host '    docker compose logs -f backend' -ForegroundColor DarkGray
Write-Host '    docker compose down' -ForegroundColor DarkGray
Write-Host '    docker compose up -d' -ForegroundColor DarkGray