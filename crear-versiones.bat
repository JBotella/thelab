@echo off
rem Crea en release\ las versiones de Windows, Mac y Linux con el codigo actual.
cd /d "%~dp0"
if not exist node_modules call npm ci
call npm run package:all
pause
