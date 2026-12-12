import React, {useState} from "react";
import {fmtBRL, uid} from "../domain/math";
import {saldoDeFichas, itensParaDevolver} from "../domain/fichasCaixa";
import {senhaAdministrativaCorreta} from "../domain/security";

export default function Devolucao({vendas, evento, caixa, registrar}) {
  const [aberto, abrir] = useState(false);
  const [qtd, selecionar] = useState({});
  const [senha, digitar] = useState("");
  const [mensagem, avisar] = useState("");
  const [reembolsar, escolher] = useState(false);
  const saldos = saldoDeFichas(vendas, evento, caixa.movimentos);
  const itens = itensParaDevolver(saldos, qtd);
  const valor = itens.reduce((s,i) => s+i.centavos, 0);
  function confirmar(e) {
    e.preventDefault();
    if (!itens.length) return;
    if (!senhaAdministrativaCorreta(senha)) { avisar("Senha incorreta."); digitar(""); return; }
    try {
      registrar({id:uid(), tipo:"devolucao", criadoEm:new Date().toISOString(), itens, reembolsoCentavos:reembolsar ? valor : 0});
      selecionar({}); digitar(""); escolher(false); abrir(false); avisar("Devolução registrada.");
    } catch (err) { avisar(err.message); }
  }
  return <section className="card">
    <button className="btn" type="button" onClick={()=>{abrir(!aberto); avisar(""); digitar(""); selecionar({}); escolher(false);}}> {aberto ? "Fechar devolução" : "Devolução de fichas"} </button>
    {aberto && <form onSubmit={confirmar}>
      <p>Selecione as fichas recolhidas deste caixa.</p>
      {!saldos.length && <p>Ainda não há fichas vendidas.</p>}
      {saldos.map(l => <div className="row" key={l.chave}>
        <span>{l.nome} · {fmtBRL(l.preco)}</span>
        <button type="button" aria-label={'Diminuir '+l.nome} disabled={!qtd[l.chave]} onClick={()=>selecionar(p=>({...p,[l.chave]:p[l.chave]-1}))}>−</button>
        <strong>{qtd[l.chave]||0}</strong>
        <button type="button" aria-label={'Aumentar '+l.nome} disabled={(qtd[l.chave]||0)>=l.vendidas-l.devolvidas} onClick={()=>selecionar(p=>({...p,[l.chave]:(p[l.chave]||0)+1}))}>+</button>
      </div>)}
      <label><input type="checkbox" checked={reembolsar} onChange={e=>escolher(e.target.checked)}/> Devolver {fmtBRL(valor/100)} em dinheiro</label>
      <p><label>Senha administrativa <input type="password" inputMode="numeric" maxLength={6} required value={senha} onChange={e=>digitar(e.target.value)}/></label></p>
      <button className="btn" disabled={!itens.length}>Registrar devolução</button>
    </form>}
    <p role="status">{mensagem}</p>
  </section>;
}
