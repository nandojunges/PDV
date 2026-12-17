import assert from 'node:assert/strict';
import test from 'node:test';
test('a troca de conta separa vendas, histórico e impressão, inclusive após sair e voltar',async()=>{
  const storage=new Map();
  globalThis.localStorage={getItem:key=>storage.get(key)};
  const scopes=async(id,administrador=false)=>{
    storage.set('copa_conta_v1',JSON.stringify({sessao:id,conta:{id,administrador}}));
    return (await import('../src/services/conta.js?reload='+Math.random())).chaveDaConta;
  };
  const a=await scopes('original',true), b=await scopes('segunda'), outra=await scopes('terceira');
  for(const k of ['pvd_vendas_v1','pvd_eventos_meta','pdv_painel_v1_acesso','pdv-fichas-tentativa']){
    assert.equal(a(k),k);
    assert.notEqual(b(k),k);assert.notEqual(b(k),outra(k));
    assert.equal((await scopes('segunda'))(k),b(k));
  }
});
