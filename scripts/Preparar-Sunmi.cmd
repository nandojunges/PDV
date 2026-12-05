@echo off
setlocal
title Preparar Sunmi - Tesouraria
echo Isto atualiza o aplicativo PDV na Sunmi conectada.
echo Conecte a Sunmi e desbloqueie a tela. Pressione Ctrl+C para sair ou outra tecla para continuar.
pause >nul
node "%~dp0preparar-sunmi.mjs"
pause
