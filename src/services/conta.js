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
export function removerSessao(){
  if(recuperar()?.sessao===sessaoAtual?.sessao)localStorage.removeItem(chaveSessao);
  location.reload();
}
