@echo off
REM Удобный двойной клик для запуска OPERA после перезагрузки.
REM Открывает PowerShell-скрипт с обходом политики выполнения.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-AFTER-REBOOT.ps1"
pause
