import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumirTerminal } from '../src/domain/relatorioTerminal.js';
test('mantém faturamento, fichas de combo, devoluções e doações distintos',()=>{
  const vendas=[{pagamento:'pix',total:30,itens:[{nome:'Água',qtd:2,comboCount:3,isCombo:true,subtotal:30}]}];
  const movimentos=[{tipo:'devolucao',itens:[{nome:'Água',qtd:2}],reembolsoCentavos:1000},
    {tipo:'doacao',itens:[{nome:'Água',qtd:1}]}];
  const r=resumirTerminal(vendas,{movimentos});
  assert.deepEqual(r,{estado:'aberto',bruto:3000,reembolso:1000,dinheiro:0,pix:3000,cartao:0,
    itens:[{nome:'Água',vendidas:6,devolvidas:2,doadas:1}]});
});
test('importa o fechamento mesmo sem o detalhe de vendas no aparelho',()=>{
  const f={totalVendidoGeral:22.10,pagamentosGeral:{pix:10,dinheiro:12.10,cartao:0},
    itensGeral:[{nome:'Janta',qtd:2}],fichas:{reembolsado:5,itens:[{nome:'Janta',doadas:0,devolvidas:1}]}};
  const r=resumirTerminal([],{},f);
  assert.equal(r.estado,'fechado');assert.equal(r.bruto-r.reembolso,1710);assert.equal(r.dinheiro,1210);
  assert.deepEqual(r.itens,[{nome:'Janta',vendidas:2,doadas:0,devolvidas:1}]);
});
