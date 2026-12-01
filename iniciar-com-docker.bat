@echo off
chcp 65001 >nul
title GymTune com Docker
echo Ligando o PostgreSQL com Docker. O Docker Desktop precisa estar aberto.
cd /d "%~dp0"
docker compose up -d
if errorlevel 1 goto erro
timeout /t 8 >nul
call "%~dp0iniciar.bat"
exit /b

:erro
echo.
echo ERRO: o Docker nao respondeu. Abra o Docker Desktop, espere ele ligar e tente de novo.
pause
exit /b 1
