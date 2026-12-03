# PDV Comunidade (Vite + Capacitor)

Aplicação de PDV focada em operação offline com Android/Sunmi.

## Fluxo de build para produção (Android)

Use este fluxo para gerar o web build e sincronizar no projeto Android:

```bash
npm run build
npx cap sync android
```

Atalho equivalente:

```bash
npm run android:build
```

## Scripts úteis

- `npm run dev` — desenvolvimento local (Vite).
- `npm run build` — build de produção web.
- `npm run build:mobile` — build mobile sem PWA.
- `npm run android:sync` — sincroniza `dist` no projeto Android (Capacitor).
- `npm run android:build` — roda `build + cap sync android`.

## Abrir no Android Studio

```bash
npx cap open android
```
npm run dev -- --host

npm run build

npx cap sync android



npm run build -- --mode mobile
npx cap sync android

npm run build
npx cap sync android
npx cap open android

## Fichas de almoço da tesouraria

Na Sunmi, abra **Evento → Fichas de almoço dos sócios**. No site, em **Sócios → Vincular Sunmi**, selecione a festa e digite o código mostrado na máquina. Mantenha a tela de fichas aberta. Na coluna do exercício atual, o botão de impressora **Imprimir 2 fichas** envia o nome do titular e, quando cadastrado, do cônjuge. Cada festa tem seu próprio histórico. Uma reimpressão gera um novo par e exige motivo.

A conexão usual é pela internet da Sunmi. Para usar a internet do computador pelo cabo de dados, instale o Android SDK Platform-Tools no Windows, habilite a depuração USB na Sunmi e autorize seu computador no aparelho. Na pasta do PDV, execute:

```powershell
node scripts/fichas-usb.mjs
```

Se o adb estiver apenas no SDK instalado pelo Android Studio, defina antes:

```powershell
$env:ADB_PATH = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
```

Mantenha a janela aberta. A ponte aceita apenas conexões locais para o site da tesouraria. O aplicativo tenta USB primeiro e usa sua rede se a ponte estiver indisponível. Um pedido interrompido durante a impressão precisa de conferência antes de emitir outro par. Se o serviço da impressora não confirmar o resultado, a opção **Confirmar a saída do papel manualmente** permite usar a impressão de texto e confirmar as duas fichas na própria Sunmi.
