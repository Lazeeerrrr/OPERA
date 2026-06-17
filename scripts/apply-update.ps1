#requires -Version 5.1
# OPERA — быстрое применение локальных изменений после правок кода.
#
# Примеры:
#   .\scripts\apply-update.ps1 -Target frontend
#   .\scripts\apply-update.ps1 -Target backend
#   .\scripts\apply-update.ps1 -Target all
#   .\scripts\apply-update.ps1 -Target backend -Sql infrastructure/postgres/add-request-schedule.sql

param(
    [ValidateSet('frontend', 'backend', 'all')]
    [string]$Target = 'all',

    [string]$Sql = ''
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$dockerBin = 'C:\Program Files\Docker\Docker\resources\bin'
if (Test-Path $dockerBin) {
    if ($env:Path -notlike "*$dockerBin*") { $env:Path += ";$dockerBin" }
}

Write-Host "OPERA apply-update: $Target" -ForegroundColor Cyan

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host '[!] Docker daemon is not running. Start Docker Desktop first.' -ForegroundColor Red
    exit 1
}

if ($Sql -and (Test-Path $Sql)) {
    Write-Host "Applying SQL: $Sql" -ForegroundColor Yellow
    $tmpName = Split-Path $Sql -Leaf
    docker compose cp $Sql "postgres:/tmp/$tmpName"
    docker compose exec -T postgres psql -U opera -d opera -f "/tmp/$tmpName"
    docker compose exec -T backend npx prisma generate
}

switch ($Target) {
    'frontend' {
        docker compose up -d --build frontend
    }
    'backend' {
        docker compose up -d --build backend
    }
    'all' {
        docker compose up -d --build backend frontend
    }
}

Write-Host 'Waiting for backend health...' -ForegroundColor Yellow
$deadline = (Get-Date).AddMinutes(2)
$ok = $false
while ((Get-Date) -lt $deadline) {
    try {
        $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -UseBasicParsing -TimeoutSec 4
        if ($r.StatusCode -eq 200) { $ok = $true; break }
    } catch { }
    Start-Sleep -Seconds 3
}

if ($ok) {
    Write-Host 'Done. Backend: http://localhost:3000/api/health' -ForegroundColor Green
    Write-Host 'Frontend: http://localhost:5173' -ForegroundColor Green
} else {
    Write-Host '[!] Backend health check failed. See: docker compose logs backend' -ForegroundColor Red
    exit 1
}
