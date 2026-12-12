import test from "node:test";
import assert from "node:assert/strict";
import {saldoDeFichas,itensParaDevolver,resumoDasFichas} from "../src/domain/fichasCaixa.js";

const evento = {id:"e", nome:"Jantar"};
const venda = {eventoId:"e", itens:[{nome:"Água", qtd:1, unitario:10/3, isCombo:true, comboCount:3}]};
test("Devoluções parciais de um combo respeitam o valor pago e o limite de fichas",()=>{
  const movimentos=[];
  for (const esperado of [333,334,333]) {
    const saldos=saldoDeFichas([venda,{...venda,eventoId:"outro",eventoNome:"Jantar"}],evento,movimentos);
    const itens=itensParaDevolver(saldos,{[saldos[0].chave]:1});
    assert.equal(itens[0].centavos,esperado);
    movimentos.push({tipo:"devolucao",itens,reembolsoCentavos:esperado});
  }
  const saldos=saldoDeFichas([venda],evento,movimentos);
  assert.throws(()=>itensParaDevolver(saldos,{[saldos[0].chave]:1}));
  assert.equal(resumoDasFichas(movimentos).reembolsado,10);
});
test("Doações e recolhimentos sem reembolso contam fichas sem movimentar dinheiro",()=>{
  assert.deepEqual(resumoDasFichas([
    {tipo:"sangria",valor:50},
    {tipo:"devolucao",itens:[{nome:"Água",qtd:2}],reembolsoCentavos:0},
    {tipo:"doacao",itens:[{nome:"Água",qtd:1}]}
  ]),{reembolsado:0,itens:[{nome:"Água",doadas:1,devolvidas:2}]});
});

test("3 fichas do combo de 30 e uma avulsa de 8",()=>{
 const linhas=saldoDeFichas([{eventoId:"e",itens:[
 {nome:"Chope",qtd:1,unitario:7.5,isCombo:true,comboCount:4},
 {nome:"Chope",qtd:1,unitario:8}]}],evento);
 assert.equal(linhas.length,2);
 const itens=itensParaDevolver(linhas,{[linhas[0].chave]:3,[linhas[1].chave]:1});
 assert.deepEqual(itens.map(i=>i.centavos),[2250,800]);
});
