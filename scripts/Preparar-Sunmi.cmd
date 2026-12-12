@echo off
setlocal
title Atualizar PDV - Copa Saturno
echo Conecte somente a Sunmi desejada por USB e desbloqueie a tela.
echo Termine qualquer venda e aguarde a impressao antes de continuar.
pause
node "%~dp0preparar-sunmi.mjs"
if errorlevel 1 (
 echo Falha na atualizacao. Nao desinstale o PDV. Confira a mensagem acima.
 pause
 exit /b 1
)
pause
