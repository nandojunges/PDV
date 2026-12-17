import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>JSON.stringify({sessao:'s'.repeat(64),conta:{id:'a'}})};
const {listarEventos,usarHttpAndroid,painelPDV}=await import('../hub/conexao.js');
test('listar, selecionar e conectar pelo Android sem enviar a senha na busca',async()=>{
 let chamadas=0;
 usarHttpAndroid({request:async({url,data})=>{
  chamadas++;assert.equal(data.sessao,'s'.repeat(64));assert.equal(url,'https://copa-saturno-pdv.rifelatch.chatgpt.site/sunmi');
  if(data.acao==='lista'){
   assert.deepEqual(data.dados,{cliente:'sunmi'});
   return {status:200,data:[{id:'a',nome:'Baile'},{id:'b',nome:'Almoço'}]};
  }
  assert.equal(data.dados.evento,'b');
  return {status:200,data:data.dados.pin==='01234567'?{nome:'Almoço',produtos:[{nome:'Água',preco:3}]}:false};
 }});
 const lista=await listarEventos();assert.equal(lista.length,2);assert.equal(chamadas,1);
 assert.equal(await painelPDV('conectar',{evento:lista[1].id,pin:'00000000'},'token'),false);
 assert.equal(chamadas,2);
 assert.equal((await painelPDV('conectar',{evento:'b',pin:'01234567'},'token')).produtos[0].preco,3);
});
test('lista vazia e falha de comunicação produzem resultados diferentes',async()=>{
 usarHttpAndroid({request:async()=>{throw Error('transporte')}});
 global.fetch=async()=>Response.json([]);
 assert.deepEqual(await listarEventos(),[]);
 global.fetch=async()=>{throw Error('sem rede')};
 await assert.rejects(listarEventos(),/não respondeu/);
});
test('recurso alternativo direto quando o painel está indisponível',async()=>{
 usarHttpAndroid({request:async({url})=>url.includes('vercel.app')?{status:200,data:[{nome:'Teste'}]}:{status:502}});
 global.fetch=async()=>Response.json({}, {status:502});
 assert.equal((await listarEventos())[0].nome,'Teste');
});
test('uma recusa do servidor não remove o acesso ao caixa local',async()=>{
 usarHttpAndroid({request:async()=>({status:401,data:{erro:'Sessão indisponível no servidor.'}})});
 await assert.rejects(listarEventos(),{status:401});
 assert.ok(localStorage.getItem('copa_conta_v1'));
});
