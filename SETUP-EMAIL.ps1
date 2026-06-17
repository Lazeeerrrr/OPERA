#Requires -Version 5.1
# UTF-8 BOM
# =====================================================================
#  OPERA — интерактивная настройка отправки писем (SMTP)
#  Запуск:  .\SETUP-EMAIL.ps1
# =====================================================================

$ErrorActionPreference = 'Stop'
$env:Path += ';C:\Program Files\Docker\Docker\resources\bin'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$envPath = Join-Path $root '.env'

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  OPERA - Configure real SMTP email delivery" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# ------------------------- Step 1: choose provider --------------------
Write-Host "Step 1/4: Choose mail provider" -ForegroundColor Yellow
Write-Host ""
Write-Host "  [1] Yandex (smtp.yandex.ru:465, SSL)         - recommended"
Write-Host "  [2] Mail.ru (smtp.mail.ru:465, SSL)"
Write-Host "  [3] VK WorkMail / VK WorkSpace (smtp.mail.ru:465)"
Write-Host "  [4] Custom (any corporate SMTP)"
Write-Host ""
$choice = Read-Host "Your choice (1/2/3/4)"

switch ($choice) {
    '1' {
        $SMTP_HOST = 'smtp.yandex.ru'
        $SMTP_PORT = 465
        $SMTP_SECURE = 'true'
        Write-Host ""
        Write-Host "[i] How to get Yandex app password:" -ForegroundColor DarkGray
        Write-Host "    1. Open https://id.yandex.ru/security/app-passwords"
        Write-Host "    2. Click 'Create app password' -> 'Mail'"
        Write-Host "    3. Copy the 16-character password (no spaces)"
        Write-Host ""
    }
    '2' {
        $SMTP_HOST = 'smtp.mail.ru'
        $SMTP_PORT = 465
        $SMTP_SECURE = 'true'
        Write-Host ""
        Write-Host "[i] How to get Mail.ru app password:" -ForegroundColor DarkGray
        Write-Host "    1. Open https://account.mail.ru/user/2-step-auth/passwords"
        Write-Host "    2. Click 'Add password'"
        Write-Host "    3. Copy the generated 16-character password"
        Write-Host ""
    }
    '3' {
        $SMTP_HOST = 'smtp.mail.ru'
        $SMTP_PORT = 465
        $SMTP_SECURE = 'true'
        Write-Host ""
        Write-Host "[i] For VK WorkMail use the same Mail.ru flow:" -ForegroundColor DarkGray
        Write-Host "    https://account.mail.ru/user/2-step-auth/passwords"
        Write-Host ""
    }
    '4' {
        $SMTP_HOST = Read-Host "SMTP host (e.g. mail.company.ru)"
        $SMTP_PORT = Read-Host "SMTP port (587 or 465)"
        $useSsl    = Read-Host "Use SSL/TLS? (y/n) [y for port 465, n for 587]"
        $SMTP_SECURE = if ($useSsl -eq 'y') { 'true' } else { 'false' }
    }
    default {
        Write-Host "Invalid choice. Aborting." -ForegroundColor Red
        exit 1
    }
}

# ------------------------- Step 2: credentials ------------------------
Write-Host "Step 2/4: Enter credentials" -ForegroundColor Yellow
Write-Host ""
$SMTP_USER     = Read-Host "Sender email (login)"
$securePass    = Read-Host "App password (will not be displayed)" -AsSecureString
$bstr          = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePass)
$SMTP_PASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

if ([string]::IsNullOrWhiteSpace($SMTP_USER) -or [string]::IsNullOrWhiteSpace($SMTP_PASSWORD)) {
    Write-Host "Login and password are required. Aborting." -ForegroundColor Red
    exit 1
}

$SMTP_FROM_NAME = Read-Host "Sender display name [OPERA]"
if ([string]::IsNullOrWhiteSpace($SMTP_FROM_NAME)) { $SMTP_FROM_NAME = 'OPERA' }

$SMTP_FROM_EMAIL = $SMTP_USER

# ------------------------- Step 3: recipient --------------------------
Write-Host ""
Write-Host "Step 3/4: Test recipient" -ForegroundColor Yellow
$testTo = Read-Host "Send test email to (leave empty to use sender)"
if ([string]::IsNullOrWhiteSpace($testTo)) { $testTo = $SMTP_USER }

# ------------------------- Step 4: write .env -------------------------
Write-Host ""
Write-Host "Step 4/4: Writing .env and restarting backend..." -ForegroundColor Yellow

# Read existing .env (or create from .env.example)
if (-not (Test-Path $envPath)) {
    if (Test-Path (Join-Path $root '.env.example')) {
        Copy-Item (Join-Path $root '.env.example') $envPath
    } else {
        New-Item -Path $envPath -ItemType File -Force | Out-Null
    }
}

$lines = Get-Content -Path $envPath -Encoding UTF8

function Set-EnvLine($name, $value) {
    $script:lines = $script:lines | ForEach-Object {
        if ($_ -match "^\s*$([Regex]::Escape($name))\s*=") { $null } else { $_ }
    } | Where-Object { $_ -ne $null }
    $script:lines += "$name=$value"
}

Set-EnvLine 'SMTP_HOST'       $SMTP_HOST
Set-EnvLine 'SMTP_PORT'       $SMTP_PORT
Set-EnvLine 'SMTP_SECURE'     $SMTP_SECURE
Set-EnvLine 'SMTP_USER'       $SMTP_USER
Set-EnvLine 'SMTP_PASSWORD'   $SMTP_PASSWORD
Set-EnvLine 'SMTP_FROM_NAME'  $SMTP_FROM_NAME
Set-EnvLine 'SMTP_FROM_EMAIL' $SMTP_FROM_EMAIL

Set-Content -Path $envPath -Value $lines -Encoding UTF8
Write-Host "[OK] .env updated" -ForegroundColor Green

# Recreate backend container so env_file is reloaded
Write-Host "[..] Recreating backend container..." -ForegroundColor DarkGray
& docker compose -f (Join-Path $root 'docker-compose.yml') up -d --force-recreate backend | Out-Null
Write-Host "[OK] Backend recreated" -ForegroundColor Green

# Wait until backend is healthy
Write-Host "[..] Waiting for backend to become healthy..." -ForegroundColor DarkGray
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep 2
    try {
        $h = Invoke-RestMethod -Uri 'http://localhost:3000/api/health' -Method Get -TimeoutSec 3
        if ($h.status -eq 'ok' -or $h.status -eq 'healthy' -or $h.status -eq 'up' -or $h) { $ok = $true; break }
    } catch { }
}
if (-not $ok) {
    Write-Host "[!!] Backend not responding. Check 'docker compose logs backend'." -ForegroundColor Red
    exit 1
}
Write-Host "[OK] Backend healthy" -ForegroundColor Green

# Login as admin and send test email
Write-Host "[..] Sending test email to $testTo ..." -ForegroundColor DarkGray
try {
    $loginBody = @{ email='admin@opera.local'; password='Admin1234!' } | ConvertTo-Json -Compress
    $login = Invoke-RestMethod -Uri 'http://localhost:3000/api/v1/auth/login' -Method Post `
        -ContentType 'application/json; charset=utf-8' `
        -Body ([System.Text.Encoding]::UTF8.GetBytes($loginBody))
    $token = $login.data.accessToken

    $testBody = @{ to = $testTo } | ConvertTo-Json -Compress
    $r = Invoke-RestMethod -Uri 'http://localhost:3000/api/v1/auth/test-email' -Method Post `
        -Headers @{ Authorization = "Bearer $token" } `
        -ContentType 'application/json; charset=utf-8' `
        -Body ([System.Text.Encoding]::UTF8.GetBytes($testBody))

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "  SUCCESS! Test email sent to: $($r.data.sentTo)" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "  Check inbox (and Spam folder)."
    Write-Host "  Now you can register users, issue 2FA QR codes, reset passwords,"
    Write-Host "  receive notifications - all via your real email."
    Write-Host ""
} catch {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Red
    Write-Host "  FAILED to send test email" -ForegroundColor Red
    Write-Host "============================================================" -ForegroundColor Red
    Write-Host ""
    if ($_.ErrorDetails.Message) {
        Write-Host "  Server error:" -ForegroundColor Yellow
        Write-Host "  $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    } else {
        Write-Host "  $($_.Exception.Message)" -ForegroundColor Yellow
    }
    Write-Host ""
    Write-Host "  Common causes:" -ForegroundColor DarkGray
    Write-Host "    - Wrong app password (use APP password, not your main password)"
    Write-Host "    - 2-step verification not enabled (Yandex/Mail.ru require it)"
    Write-Host "    - SMTP blocked by your network or antivirus"
    Write-Host "    - Sender email != login email (some providers require them equal)"
    Write-Host ""
    Write-Host "  Check backend logs:" -ForegroundColor DarkGray
    Write-Host "    docker compose logs backend --tail 40"
    Write-Host ""
    exit 1
}
