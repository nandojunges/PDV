import { painelPDV } from '../../hub/conexao.js';
import { LS_KEYS } from "../storage/keys.js";
import { loadJSON } from "../storage/storage.js";
import { resumirTerminal, extratoTerminal } from "../domain/relatorioTerminal.js";

const prefixo='pdv_painel_v1_';
let timer, emEnvio=false, novamente=false;
function configuracao() {return loadJSON(prefixo+'acesso',{});}
export function vinculoGeral() {return Boolean(configuracao().geral);}
export async function conectarMaquina(credenciais) {
  const config=configuracao();
  if(!config.token) {
    const bytes=crypto.getRandomValues(new Uint8Array(32));
    config.token=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(prefixo+'acesso',JSON.stringify(config));
  }
  const ok=await painelPDV('conectar',credenciais,config.token);
  if(!ok) throw new Error(credenciais.evento ? "Senha incorreta ou evento encerrado. Confira os 8 dígitos." : "Confira o código e tente novamente.");
  if(credenciais.codigo) config.geral=true;
  if(credenciais.evento) config.eventos=[...new Set([...(config.eventos||[]),credenciais.evento])];
  localStorage.setItem(prefixo+'acesso',JSON.stringify(config));
  agendarEnvio();
  return ok;
}
function diaLocal(iso) {
  const d=new Date(iso);
  if(!Number.isFinite(d.getTime())) return null;
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
async function sincronizar() {
  if(emEnvio){novamente=true;return;}
  const config=configuracao();
  if(!config.token || navigator.onLine===false) return;
  emEnvio=true;
  try {
    const vendas=loadJSON(LS_KEYS.vendas,[]), caixa=loadJSON(LS_KEYS.caixa,{}), aberto=loadJSON(LS_KEYS.evento,null);
    const arquivo=loadJSON(LS_KEYS.eventosMeta,[]).filter(e=>e.encerradoEm || e.fechamento?.fechadoEm);
    const eventos=[...arquivo];
    if(aberto?.nome && (aberto.rede?.eventoPublicadoId || caixa.abertoEm || caixa.abertura!=null || aberto.caixaAberto) && !arquivo.some(e=>e.nome===aberto.nome)) eventos.unshift(aberto);
    const ajustes=loadJSON(LS_KEYS.ajustes,{});
    const maquina=ajustes.nomeMaquina || 'Maquininha '+config.token.slice(-4).toUpperCase();
    for(const evento of eventos) {
      const remoto=evento.rede?.eventoPublicadoId || null;
      if(!config.geral && !config.eventos?.includes(remoto)) continue;
      const f=evento.fechamento;
      const data=diaLocal(evento.abertoEm || f?.abertoEm || evento.encerradoEm || f?.fechadoEm);
      if(!data||!evento.nome) continue;
      const chave=prefixo+'envio_'+JSON.stringify([remoto || evento.nome,data]);
      const anterior=loadJSON(chave,{});
      // Um fechamento já confirmado é imutável no histórico local.
      if((f||evento.encerradoEm) && anterior.fechado && anterior.v2) continue;
      const vendasLocais=vendas.filter(v=>v.eventoNome===evento.nome);
      const resumo=resumirTerminal(vendasLocais,evento===aberto?caixa:{},f || (evento.encerradoEm?{}:null));
      resumo.produtos=(evento===aberto?loadJSON(LS_KEYS.produtos,[]):evento.produtos||[]).map(
        ({nome,preco,iconKey,tipo,comboQtd,ativo,isBarril})=>({nome,preco,iconKey,tipo,comboQtd,ativo,isBarril}));
      resumo.extrato=extratoTerminal(vendasLocais, f?.movimentosFichas || (evento===aberto?caixa.movimentos:[]) || []);
      const versao=Math.max(Date.now(),(anterior.versao || 0)+1);
      const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),22000);
      try {
        const {id,catalogo}=await painelPDV('enviar',{v2:true,evento:remoto || anterior.id || null,nome:evento.nome,data,maquina,versao,resumo},config.token,controller.signal);
        if(remoto && evento===aberto && catalogo?.publicado && catalogo.rev>(evento.rede.rev||0)){
          window.dispatchEvent(new CustomEvent('pdv-catalogo',{detail:{id,catalogo}}));
        }
        if(remoto && evento===aberto)window.dispatchEvent(new CustomEvent('pdv-status',{detail:{id,ok:true}}));
        localStorage.setItem(chave,JSON.stringify({versao,id,v2:true,fechado:resumo.estado==='fechado'}));
      } catch(erro) {
        if(remoto && evento===aberto)window.dispatchEvent(new CustomEvent('pdv-status',{detail:{id:remoto,ok:false}}));
        // Mantém o fechamento e as vendas no aparelho para a próxima tentativa.
        if(!erro.status || erro.status>=500) break;
      } finally {clearTimeout(timeout);}
    }
  } finally {
    emEnvio=false;
    if(novamente){novamente=false;agendarEnvio();}
  }
}
export function agendarEnvio() {
  if(timer) return;
  timer=setTimeout(()=>{timer=null;sincronizar().catch(()=>{});},250);
}
export function acompanharPainel() {
  agendarEnvio();
  const intervalo=setInterval(agendarEnvio,10000);
  window.addEventListener('online',agendarEnvio);
  document.addEventListener('visibilitychange',agendarEnvio);
  return ()=>{clearInterval(intervalo);window.removeEventListener('online',agendarEnvio);document.removeEventListener('visibilitychange',agendarEnvio);};
}
