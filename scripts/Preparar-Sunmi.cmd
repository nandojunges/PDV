@echo off
setlocal
title Preparar Sunmi - Tesouraria
echo Isto ativa a ponte USB no seu usuario do Windows e atualiza o PDV na Sunmi conectada.
echo Conecte a Sunmi e desbloqueie a tela. Pressione Ctrl+C para sair ou outra tecla para continuar.
pause >nul
node "%~dp0preparar-sunmi.mjs"
pause
