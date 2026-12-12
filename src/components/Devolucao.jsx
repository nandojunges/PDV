import React, {useState} from "react";
import {fmtBRL, uid} from "../domain/math";
import {saldoDeFichas, itensParaDevolver} from "../domain/fichasCaixa";
import {senhaAdministrativaCorreta} from "../domain/security";

export default function Devolucao({vendas, evento, caixa, registrar}) {
  const [aberto, abrir] = useState(false);
  const [qtd, selecionar] = useState({});
  const [senha, digitar] = useState("");
  const [mensagem, avisar] = useState("");
  const [confirmando, escolher] = useState(false);
  const saldos = saldoDeFichas(vendas, evento, caixa.movimentos);
  const itens = itensParaDevolver(saldos, qtd);
  const valor = itens.reduce((s,i) => s+i.centavos, 0);
  function confirmar(e) {
    e.preventDefault();
    if (!itens.length) return;
    if (!confirmando) { escolher(true); return; }
    if (!senhaAdministrativaCorreta(senha)) { avisar("Senha incorreta."); digitar(""); return; }
    try {
      registrar({id:uid(), tipo:"devolucao", criadoEm:new Date().toISOString(), itens, reembolsoCentavos:valor});
      selecionar({}); digitar(""); escolher(false); abrir(false); avisar("Devolução registrada.");
    } catch (err) { avisar(err.message); }
  }
  return <section className="card">
    <button className="btn" type="button" onClick={()=>{abrir(!aberto); avisar(""); digitar(""); selecionar({}); escolher(false);}}> {aberto ? "Fechar devolução" : "Devolução"} </button>
    {aberto && <form onSubmit={confirmar}>
      <p>Selecione as fichas recolhidas deste caixa.</p>
      {!saldos.length && <p>Ainda não há fichas vendidas.</p>}
      {saldos.map(l => <div className="row" key={l.chave}>
        <span>{l.nome} · {l.porCombo>1 ? "Combo de "+l.porCombo : "Avulsa"} · {fmtBRL(l.preco)} · {l.vendidas-l.devolvidas} disponíveis</span>
        <button type="button" aria-label={'Diminuir '+l.nome} disabled={confirmando || !qtd[l.chave]} onClick={()=>selecionar(p=>({...p,[l.chave]:p[l.chave]-1}))}>−</button>
        <strong>{qtd[l.chave]||0}</strong>
        <button type="button" aria-label={'Aumentar '+l.nome} disabled={confirmando || (qtd[l.chave]||0)>=l.vendidas-l.devolvidas} onClick={()=>selecionar(p=>({...p,[l.chave]:(p[l.chave]||0)+1}))}>+</button>
      </div>)}
      <p>Desconto nas vendas e saída em dinheiro <strong>{fmtBRL(valor/100)}</strong></p>
      {confirmando && <label>Senha administrativa de 6 dígitos
        <input autoFocus className="input" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={senha} onChange={e=>digitar(e.target.value)}/>
      </label>}
      <button className="btn" disabled={!itens.length}>{confirmando ? "Confirmar devolução" : "Salvar"}</button>
      {confirmando && <button type="button" onClick={()=>{escolher(false);digitar("");}}>Voltar</button>}
    </form>}
    <p role="status">{mensagem}</p>
  </section>;
}
