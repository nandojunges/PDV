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

Abra **Evento → Fichas de almoço dos sócios** na Sunmi para consultar o código da impressora. No computador, abra **Sócios → Vincular Sunmi**, informe o código e deixe **Somente imprimir** selecionado. O vínculo permanece salvo. A opção de evento acrescenta o nome da festa às fichas.

Com o PDV aberto em qualquer aba, clique no ícone de impressora ao lado da anuidade paga do exercício atual. A Sunmi imprime duas fichas com o nome do sócio e do cônjuge cadastrado. O site guarda o resultado por sócio e exercício e pede um motivo para reimprimir. A emissão pode ocorrer com o caixa aberto ou fechado e não movimenta valores.

### Cabo USB

Conecte a Sunmi ao computador com um cabo de dados e autorize a depuração USB na primeira conexão. Com o Android SDK Platform-Tools instalado, execute na pasta do PDV:

```powershell
node scripts/fichas-usb.mjs
```

Mantenha essa janela e o PDV abertos. As fichas dos sócios usam somente a ponte USB e a internet do computador. Se o cabo desconectar, os pedidos aguardam a reconexão. Para usar um SDK fora do local padrão, configure `ADB_PATH` com o caminho do executável adb.

Cada ficha é enviada como uma imagem de 384 pontos. O aplicativo registra quando o serviço da impressora aceita as duas imagens. Se a impressora informar falha, confira o papel e solicite a reimpressão no computador. Em modelos que exigem confirmação manual, a opção permanece disponível na tela de fichas da Sunmi.
