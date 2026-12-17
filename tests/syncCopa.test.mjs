import test from 'node:test';
import assert from 'node:assert/strict';


test('venda, produto e devolução offline seguem juntos na reconexão, sem duplicar o saldo',async()=>{
 const dados=new Map(),posts=[];
 globalThis.window=new EventTarget();
 globalThis.document=new EventTarget();
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:x=>dados.get(x),setItem:(x,y)=>dados.set(x,y)},configurable:true});
 dados.set('copa_conta_v1',JSON.stringify({sessao:'s'.repeat(64),conta:{id:'a'}}));
 const {conectarMaquina,acompanharPainel,agendarEnvio}=await import('../src/services/painelSync.js');
 const {LS_KEYS:k}=await import('../src/storage/keys.js');
 const salvar=(x,y)=>localStorage.setItem(x,JSON.stringify(y));
 globalThis.fetch=async(url,o)=>{
  const {acao,dados}=JSON.parse(o.body);
  assert.equal(new URL(url).hostname,'copa-saturno-pdv.rifelatch.chatgpt.site');
  if(acao==='conectar')return Response.json({nome:'Baile',rev:0});
  posts.push(dados);
  return Response.json({id:'e'});
 };
 await conectarMaquina({evento:'e',pin:'00000000',v2:true});
 Object.defineProperty(navigator,'onLine',{value:false,writable:true});
 const limpar=acompanharPainel();
 try{
  salvar(k.evento,{nome:'Baile',abertoEm:new Date().toISOString(),rede:{eventoPublicadoId:'e'}});
  salvar(k.produtos,[{nome:'Chope',preco:30,comboQtd:4},{nome:'Água',preco:5}]);
  salvar(k.vendas,[{eventoNome:'Baile',total:30,pagamento:'pix',itens:[{nome:'Chope',isCombo:true,comboCount:4,qtd:1,subtotal:30,totalFichas:4}]}]);
  salvar(k.caixa,{abertura:0,movimentos:[{tipo:'devolucao',reembolsoCentavos:2250,itens:[{nome:'Chope',porCombo:4,qtd:3,centavos:2250}]}]});
  const aguardar=()=>new Promise(r=>setTimeout(r,400));
  await aguardar();assert.equal(posts.length,0);
  navigator.onLine=true;window.dispatchEvent(new Event('online'));await aguardar();
  agendarEnvio();await aguardar();assert.equal(posts.length,2);
  for(const {evento,resumo} of posts){
   assert.equal(evento,'e');assert.equal(resumo.bruto-resumo.reembolso,750);
   assert.equal(resumo.extrato.length,2);assert.equal(resumo.produtos[1].nome,'Água');
   assert.equal(resumo.itens[0].vendidas,4);assert.equal(resumo.itens[0].devolvidas,3);
  }
 }finally{limpar()}
});
