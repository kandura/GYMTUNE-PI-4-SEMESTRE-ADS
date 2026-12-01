@echo off
chcp 65001 >nul
title GymTune
echo === GymTune: iniciando ===
echo.
cd /d "%~dp0backend"
if exist .venv\Scripts\activate.bat goto ativar

echo Criando o ambiente Python, so na primeira vez...
python -m venv .venv
if errorlevel 1 py -m venv .venv
if errorlevel 1 goto sempython

:ativar
call .venv\Scripts\activate.bat
echo Instalando os pacotes, pode demorar um pouco na primeira vez...
python -m pip install -q -r requirements.txt
if errorlevel 1 goto erropip

echo.
echo Pronto! O site vai abrir em: http://localhost:8000
echo Login de teste: marina@gymtune.app  /  senha12345
echo Para parar o site, feche esta janela ou aperte Ctrl+C.
echo.
start "" cmd /c "timeout /t 4 >nul & start http://localhost:8000"
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
echo.
echo O servidor parou. Leia a mensagem de erro acima.
pause
exit /b 1

:sempython
echo.
echo ERRO: nao encontrei o Python. Instale em https://www.python.org/downloads/
echo e marque a caixinha "Add Python to PATH" na instalacao.
pause
exit /b 1

:erropip
echo.
echo ERRO: nao consegui instalar os pacotes. Veja a mensagem acima e confira a internet.
pause
exit /b 1
