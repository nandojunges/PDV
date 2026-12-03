import assert from 'node:assert/strict';
import test from 'node:test';
import {getAllowedTabs,getFlowState} from '../src/domain/eventoFlow.js';

const evento={nome:'Festa',abertoEm:'2026-11-01',itensFinalizados:true,ajustesConfirmados:true};
const state=(updates={})=>getFlowState({evento,produtos:[{nome:'Almoço'}],caixa:{},archive:null,...updates});
test('Abertura zero continua sendo caixa aberto, inclusive se as flags de produtos divergirem',()=>{
 const flow=state({evento:{...evento,itensFinalizados:false},caixa:{abertura:0}});
 assert.equal(flow,'CAIXA_ABERTO');
 assert.ok(getAllowedTabs(flow,evento,true).includes('produtos'));
});
test('Flag antiga de caixa aberto não reabre o caixa; fechamento persistido prevalece',()=>{
 assert.equal(state({evento:{...evento,caixaAberto:true}}),'AJUSTES_CONFIRMADOS');
 assert.equal(state({caixa:{abertura:0},archive:{encerradoEm:'2026-11-02'}}),'ENCERRADO');
 assert.equal(state({caixa:{abertura:10,encerradoEm:'2026-11-02'}}),'ENCERRADO');
 assert.equal(state({archive:{encerradoEm:'2025-11-02'}}),'AJUSTES_CONFIRMADOS');
});
