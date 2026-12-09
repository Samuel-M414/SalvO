@echo off
title Salvo
cd /d "%~dp0"
echo Iniciando o Salvo... (feche esta janela para desligar)
start "" cmd /c "timeout /t 8 >nul && start http://localhost:5173"
npm run dev
pause
