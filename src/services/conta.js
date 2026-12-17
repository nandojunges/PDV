export const chaveSessao='copa_conta_v1';
function recuperar(){
  try{return JSON.parse(localStorage.getItem(chaveSessao))}catch{return null}
}
// Fixed for this page. A different login always starts a fresh application tree.
export const sessaoAtual=recuperar();
export function chaveDaConta(chave){
  if(!sessaoAtual?.conta) throw Error('Entre na sua conta.');
  // These unprefixed keys belong to Fernando's original, single-account deployment.
  return sessaoAtual.conta.administrador?chave:'conta:'+sessaoAtual.conta.id+':'+chave;
}
export function salvarSessao(sessao){
  if(!sessao?.conta?.id||!sessao.sessao)throw Error('Resposta de acesso inválida.');
  localStorage.setItem(chaveSessao,JSON.stringify(sessao));
  location.reload();
}
const prefixoSaida='copa_sair_pendente:';

export async function removerSessao(){
  let recibo=sessaoAtual?.reciboSaida;
  if(!recibo && sessaoAtual?.sessao){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sessaoAtual.sessao));
    recibo=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  if(recibo)localStorage.setItem(prefixoSaida+recibo,'1');
  if(recuperar()?.sessao===sessaoAtual?.sessao)localStorage.removeItem(chaveSessao);
  location.reload();
}

export async function concluirSaidas(enviar){
  if(navigator.onLine===false)return;
  for(const chave of Object.keys(localStorage)){
    if(!chave.startsWith(prefixoSaida))continue;
    const reciboSaida=chave.slice(prefixoSaida.length);
    const ok=await enviar('sair',{reciboSaida});
    if(ok===true)localStorage.removeItem(chave);
  }
}
