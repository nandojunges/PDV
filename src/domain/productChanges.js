// A existência do evento não bloqueia a preparação inicial da oferta.
export function ofertaProtegida(evento, caixaAberto=false){
 return Boolean(caixaAberto||evento?.itensFinalizados||evento?.produtosConfirmados);
}
export function alteracoesNaOferta(original,rascunho){
 return JSON.stringify(Array.isArray(original)?original:[])!==JSON.stringify(Array.isArray(rascunho)?rascunho:[]);
}
