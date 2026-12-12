import { painelPDV } from './conexao.js';
const el = id => document.getElementById(id);
const slot = 'pdv_admin_v1';
const candidato = new URLSearchParams(location.hash.slice(1)).get('painel');
function chaveSalva() {
  try { return localStorage.getItem(slot); } catch { return null; }
}
const chave = candidato || chaveSalva();
window.addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).get('painel')) location.reload();
});
const api = (acao,dados={}) => painelPDV(acao,dados,chave,undefined,'/api/pdv');
const moeda = centavos => (Number(centavos || 0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dataBR = data => data.split('-').reverse().join('/');
let selecionado, sequencia=0, carregando=false;
function no(tag, texto, classe) {
  const n=document.createElement(tag);
  if (texto != null) n.textContent=texto;
  if (classe) n.className=classe;
  return n;
}
function metricas(pares) {
  const dl=no('dl',null,'metricas');
  for(const [titulo,valor] of pares) {
    const d=no('div'); d.append(no('dt',titulo),no('dd',valor)); dl.append(d);
  }
  return dl;
}
function somar(linhas) {
  const total={bruto:0,reembolso:0,dinheiro:0,pix:0,cartao:0,itens:[]}, itens=new Map();
  for(const {resumo:r} of linhas) {
    for(const k of ['bruto','reembolso','dinheiro','pix','cartao']) total[k]+=Number(r[k]||0);
    for(const item of r.itens || []) {
      const out=itens.get(item.nome)||{nome:item.nome,vendidas:0,devolvidas:0,doadas:0};
      for(const k of ['vendidas','devolvidas','doadas']) out[k]+=Number(item[k]||0);
      itens.set(item.nome,out);
    }
  }
  total.itens=[...itens.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  return total;
}
function tabela(itens) {
  const t=no('table'),cab=t.createTHead().insertRow();
  for(const x of ['Produto','Vendidas','Devolvidas','Doadas']) cab.append(no('th',x));
  const corpo=t.createTBody();
  for(const it of itens){const tr=corpo.insertRow(); for(const k of ['nome','vendidas','devolvidas','doadas']) tr.append(no('td',it[k]||0));}
  return t;
}
function breakdown(r) {
  return metricas([['Dinheiro',moeda(r.dinheiro)],['Pix',moeda(r.pix)],['Cartão',moeda(r.cartao)],['Reembolsos',moeda(r.reembolso)]]);
}
async function mostrar(evento, rolar=false) {
  const pedido=++sequencia;
  selecionado=evento; el('detalhe').hidden=false; el('titulo').textContent=evento.nome;
  if(rolar) {el('relatorio').textContent='Buscando relatório…';el('detalhe').scrollIntoView({block:'start'});}
  el('arquivar').hidden=!evento.publicado;
  try {
    const linhas=await api('relatorio',{id:evento.id});
    if(pedido!==sequencia) return;
    const area=el('relatorio'), total=somar(linhas);
    if(!linhas.length){area.textContent='Este evento ainda não recebeu relatórios das maquininhas.';return;}
    const conteudo=document.createDocumentFragment();
    conteudo.append(metricas([['Vendas',moeda(total.bruto)],['Vendas após reembolsos',moeda(total.bruto-total.reembolso)]]),breakdown(total));
    if(total.itens.length) conteudo.append(tabela(total.itens));
    conteudo.append(no('h3','Por maquininha'));
    const abertos=new Set([...area.querySelectorAll('details[open]')].map(x=>x.dataset.id));
    for(const [i,linha] of linhas.entries()) {
      const r=linha.resumo, det=no('details',null,'terminal'), id=linha.nome+'-'+i;
      det.dataset.id=id;det.open=abertos.has(id);
      const estado=linha.online?'Conectada':r.estado==='fechado'?'Caixa fechado':'Sem conexão recente';
      det.append(no('summary',linha.nome+' · '+moeda(r.bruto-r.reembolso)+' · '+estado),
        no('small','Último envio em '+new Date(linha.visto).toLocaleString('pt-BR')),breakdown(r));
      if(r.itens?.length) det.append(tabela(r.itens));conteudo.append(det);
    }
    area.replaceChildren(conteudo);
  } catch(e) {if(pedido===sequencia) el('relatorio').textContent=e.message;}
}
async function atualizar() {
  if(carregando) return;
  carregando=true;
  try {
    const eventos=await api('eventos');
    if (candidato && location.hash) {
      try {
        localStorage.setItem(slot,chave);
        history.replaceState(null,'',location.pathname+location.search);
      } catch { /* O link pessoal continua válido com armazenamento desativado. */ }
    }
    el('acesso').hidden=true;el('painel').hidden=false;
    const lista=el('eventos'), online=el('conectados');lista.replaceChildren();online.replaceChildren();
    for(const evento of eventos){
      const item=no('li'), botao=no('button',null,'evento'), nome=no('span'), saldo=no('span');
      nome.append(no('strong',evento.nome),no('small',dataBR(evento.data_evento)+(evento.publicado?' · Publicado':' · Histórico')));
      saldo.append(no('strong',moeda(evento.liquido)),no('small','Ver relatório ›'));
      botao.append(nome,saldo);botao.onclick=()=>mostrar(evento,true);item.append(botao);lista.append(item);
      if(evento.online>0){const b=no('button',evento.nome+' · '+evento.online+' em operação','sec');b.onclick=()=>mostrar(evento,true);online.append(b);}
    }
    el('ao-vivo').hidden=!online.childElementCount;
    el('estado').textContent=eventos.length?'':'Nenhum evento registrado. Vincule uma maquininha para trazer o histórico ou publique um evento.';
    const atual=eventos.find(e=>e.id===selecionado?.id);
    if(atual) await mostrar(atual);
  } catch(e) {
    const aviso=el(el('painel').hidden?'acesso':'estado');
    aviso.textContent=e.message;
  } finally {carregando=false;}
}
el('vincular').onclick=async e=>{
  e.target.disabled=true;
  try{el('codigo').textContent=(await api('vincular'))+' · válido por 15 min';}
  catch(erro){el('codigo').textContent=erro.message;}finally{e.target.disabled=false;}
};
el('arquivar').onclick=async()=>{
  if(!selecionado||!confirm('Encerrar a publicação? O relatório continuará no histórico.'))return;
  try{await api('arquivar',{id:selecionado.id});await atualizar();}catch(e){el('estado').textContent=e.message;}
};
el('fechar').onclick=()=>{selecionado=null;sequencia++;el('detalhe').hidden=true;};
el('atualizar').onclick=atualizar;
function produto(){
  const linha=el('produto').content.cloneNode(true);
  linha.querySelector('button').onclick=e=>e.target.closest('.linha').remove();el('produtos').append(linha);
}
el('adicionar').onclick=produto;
el('publicar').onsubmit=async e=>{
  e.preventDefault(); const form=e.target, dados=new FormData(form), botao=e.submitter;
  botao.disabled=true;
  try {
    const produtos=[...el('produtos').children].map(l=>{const [n,p]=l.querySelectorAll('input');return {nome:n.value.trim(),preco:Number(p.value)};});
    if(!produtos.length) throw new Error('Inclua pelo menos um produto.');
    await api('publicar',{nome:dados.get('nome'),data:dados.get('data'),pin:dados.get('pin'),produtos});
    form.reset();el('produtos').replaceChildren();produto();el('mensagem').textContent='Evento publicado.';await atualizar();
  } catch(err){el('mensagem').textContent=err.message;}finally{botao.disabled=false;}
};
produto();
if(chave){atualizar();setInterval(()=>{if(!document.hidden)atualizar();},5000);window.addEventListener('online',atualizar);}
else el('acesso').textContent='Abra o link pessoal do painel neste aparelho para ver seus eventos e relatórios.';
