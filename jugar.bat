@echo off
rem Arranca el juego en modo desarrollo y lo abre en el navegador.
cd /d "%~dp0"
if not exist node_modules call npm ci
call npm run dev -- --open
pause
