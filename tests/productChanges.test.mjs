import test from "node:test";
import assert from "node:assert/strict";
import {ofertaProtegida,alteracoesNaOferta} from "../src/domain/productChanges.js";
test("Preparação inicial sem senha; alterações da oferta publicada exigem confirmação",()=>{
 assert.equal(ofertaProtegida({nome:"Festa",itensFinalizados:false}),false);
 assert.equal(ofertaProtegida({nome:"Festa",itensFinalizados:true}),true);
 assert.equal(ofertaProtegida({},true),true);
 const original=[{id:"1",preco:5}],rascunho=[{id:"1",preco:6}];
 assert.equal(alteracoesNaOferta(original,original),false);
 assert.equal(alteracoesNaOferta(original,rascunho),true);
 assert.equal(original[0].preco,5);
});
