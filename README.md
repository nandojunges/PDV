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

Abra **Ajustes → Impressora dos sócios** na Sunmi para consultar o código da impressora. No computador, abra **Sócios → Vincular Sunmi**, informe o código e deixe **Somente imprimir** selecionado. O vínculo permanece salvo. A opção de evento acrescenta o nome da festa às fichas.

Com o PDV aberto em qualquer aba, clique no ícone de impressora ao lado da anuidade paga do exercício atual. A Sunmi imprime duas fichas com o nome do sócio e do cônjuge cadastrado. O site guarda o resultado por sócio e exercício e pede um motivo para reimprimir. A emissão pode ocorrer com o caixa aberto ou fechado e não movimenta valores.

### Conectar por USB ou pela rede

No computador, abra **Sócios → Impressora Sunmi**. Pelo Wi-Fi, vincule o código da Sunmi uma vez e deixe o PDV aberto com internet. O vínculo vale para toda a diretoria.

Para o cabo direto, mantenha a página da tesouraria aberta no Chrome ou Edge de computador, com internet. Conecte um cabo de dados com depuração USB habilitada na Sunmi. Clique em **Conectar pelo cabo**, escolha a máquina e autorize esse computador no Android. Se for o primeiro vínculo da diretoria, confirme na tela da Sunmi. O navegador lembra a máquina para a próxima conexão. O Windows precisa reconhecer a interface USB do Android. Outro programa que esteja usando o dispositivo pode impedir o navegador de acessá-lo.

Para atualizar o aplicativo Android, use o computador em que o APK anterior foi assinado. O assistente de atualização da tesouraria usa o Git, Node.js e Android Studio já instalados nesse computador.

Cada ficha é enviada como uma imagem de 384 pontos. O aplicativo registra quando o serviço da impressora aceita as duas imagens. Se a impressora informar falha, confira o papel e solicite a reimpressão no computador. Em modelos que exigem confirmação manual, a opção permanece disponível na tela de fichas da Sunmi.

## Acesso por conta (PDV 1.6)

O painel e a maquininha usam o mesmo cadastro. A primeira entrada exige internet. O evento conectado, o nome do terminal, as vendas e as devoluções são guardados por conta no aparelho. A lista de eventos publicados exige uma sessão válida e a conexão a cada evento continua pedindo seu PIN de oito dígitos.

Depois do primeiro login, a sessão da Sunmi fica salva até o operador escolher **Sair da conta** em Ajustes. Abrir um evento diretamente na maquininha guarda esse novo evento apenas nela. Para compartilhar um evento, publique-o no painel e use **Conectar a um evento** enquanto houver internet. Depois de baixar o evento, o caixa pode funcionar offline e enviar as movimentações quando a rede voltar.

Para ativar uma instalação existente, aplique a migração `contas_pdv` no banco do PDV e implante a API de `hub/` e o painel em conjunto antes de distribuir a versão Android. Os eventos do antigo painel sem proprietário e as chaves locais das versões anteriores pertencem à conta administradora reservada. Ela pode operar o caixa como qualquer outra.

Para definir a primeira senha da conta reservada, execute no console SQL do proprietário:

```sql
select pdv_privado.primeiro_acesso('ferjunges@outlook.com');
```

Abra em particular o endereço retornado e defina a senha. O endereço é de uso único e expira em 24 horas. Outros usuários se cadastram diretamente no site ou na Sunmi com e-mail, senha e confirmação. O nome é opcional.
