// src/pages/Relatorio.jsx
import { resumoDasFichas } from "../domain/fichasCaixa";
import React, { useMemo, useState } from "react";
import Button from "../components/Button";
import { printFinancialReport } from "../print/financialReport";
import { resumoFinanceiroPorEvento } from "../domain/pos";
import Card from "../components/Card";
import { fmtBRL } from "../domain/math";
import { loadJSON } from "../storage/storage";
import { LS_KEYS } from "../storage/keys";

function norm(s) {
  return String(s ?? "").trim().toLowerCase();
}

function extrairItensVenda(v) {
  const itens = v?.itens ?? v?.carrinho ?? v?.items ?? v?.produtos ?? [];
  if (!Array.isArray(itens)) return [];

  return itens.map((i) => {
    const qtd = Number(i?.qtd ?? i?.quantidade ?? i?.qty ?? 0) || 0;
    const unitario = Number(i?.unitario ?? i?.preco ?? i?.valor ?? 0) || 0;
    const subtotal = Number(i?.subtotal ?? qtd * unitario) || 0;
    return {
      nome: i?.nome ?? i?.produto ?? i?.name ?? "",
      qtd,
      unitario,
      subtotal,
      categoria: i?.categoria ?? i?.category ?? "",
      barrilLitros: i?.barrilLitros ?? null,
      unitarioPorLitro: i?.unitarioPorLitro ?? null,
    };
  });
}


export default function Relatorio({ evento: eventoProp, vendas: vendasProp, caixa: caixaProp }) {
  const [printing,setPrinting]=useState(false);
  const evento = eventoProp ?? loadJSON(LS_KEYS.evento, null);
  const vendas = Array.isArray(vendasProp) ? vendasProp : loadJSON(LS_KEYS.vendas, []);
  const caixa = caixaProp ?? loadJSON(LS_KEYS.caixa, null);
  const eventosMeta = loadJSON(LS_KEYS.eventosMeta, []);

  const metaEvento = useMemo(() => {
    if (!evento?.nome || !Array.isArray(eventosMeta)) return null;
    return eventosMeta.find((item) => norm(item?.nome) === norm(evento.nome)) || null;
  }, [eventosMeta, evento]);

  const fechamento = metaEvento?.fechamento || null;
  const usandoFechamento = Boolean(fechamento?.fechadoEm || metaEvento?.encerradoEm);

  const vendasEvento = vendas.filter((v) => {
    const matchId = evento?.id && v?.eventoId && v.eventoId === evento.id;
    const matchNome =
      norm(v?.eventoNome) && norm(evento?.nome) && norm(v.eventoNome) === norm(evento.nome);
    return matchId || matchNome;
  });


  const mapa = new Map();

  vendasEvento.forEach((v) => {
    extrairItensVenda(v).forEach((it) => {
      if (!it.nome) return;
      const nomeBase = it.nome;
      const precoCentavos = Math.round((Number(it.unitario) || 0) * 100);
      const categoria = String(it.categoria || "").trim();
      const key = [norm(evento?.id || evento?.nome), norm(nomeBase), precoCentavos, norm(categoria), it.barrilLitros || ""].join("::");
      const cur = mapa.get(key) || {
        nome: nomeBase,
        qtd: 0,
        unitario: it.unitario,
        categoria,
        total: 0,
        barrilLitros: it.barrilLitros,
      };
      cur.qtd += it.qtd;
      cur.total += it.subtotal;
      cur.unitario = it.unitario || cur.unitario;
      mapa.set(key, cur);
    });
  });


  const linhasCalculadas = Array.from(mapa.values()).map((it) => {
    if (!it.barrilLitros) return it;
    const litrosTag = `${it.barrilLitros}L`;
    const jaTemLitros = new RegExp(`\\b${it.barrilLitros}\\s*L\\b`, "i").test(it.nome);
    return {
      ...it,
      nome: jaTemLitros ? it.nome : `${it.nome} ${litrosTag}`,
    };
  });
  const linhasFechamento = Array.isArray(fechamento?.itensGeral) ? fechamento.itensGeral : [];
  const linhas = usandoFechamento ? linhasFechamento : linhasCalculadas;
  const totalVendido = usandoFechamento
    ? Number(
        fechamento?.totalVendidoGeral ??
          linhasFechamento.reduce((s, l) => s + (Number(l?.total) || 0), 0)
      )
    : linhas.reduce((s, l) => s + l.total, 0);
  const abertura = usandoFechamento ? Number(fechamento?.abertura ?? 0) : Number(caixa?.abertura ?? 0);
  const totalGeral = abertura + totalVendido;
  const sangrias = usandoFechamento
    ? fechamento?.sangrias || []
    : (Array.isArray(caixa?.movimentos) ? caixa.movimentos : []).filter(
        (mov) => mov?.tipo === "sangria"
      );
  const totalSangrias = usandoFechamento
    ? Number(fechamento?.totalSangrias ?? 0)
    : sangrias.reduce((s, mov) => s + (Number(mov?.valor) || 0), 0);
  const resumo=resumoFinanceiroPorEvento(vendasEvento);
  const pagamentos=usandoFechamento?fechamento?.pagamentosGeral:{dinheiro:resumo.totalDinheiro,pix:resumo.totalPix,cartao:resumo.totalCartao};
  const reforcos=usandoFechamento?Number(fechamento?.totalReforcos||0):(caixa?.movimentos||[]).filter(m=>m.tipo==="reforco").reduce((n,m)=>n+Number(m.valor||0),0);
  const fichas = usandoFechamento ? fechamento?.fichas : resumoDasFichas(caixa?.movimentos);
  const saldoDinheiroFinal = usandoFechamento
    ? Number(fechamento?.saldoDinheiroFinal ?? 0)
    : abertura + Number(pagamentos?.dinheiro||0) + reforcos - totalSangrias - (fichas?.reembolsado || 0);
  async function imprimir(){
    if(printing)return;
    setPrinting(true);
    try{
     const result=await printFinancialReport({title:usandoFechamento?"FECHAMENTO DE CAIXA":"RELATÓRIO DE VENDAS",eventName:evento?.nome,openedAt:fechamento?.abertoEm||caixa?.abertoEm||evento?.abertoEm,closedAt:fechamento?.fechadoEm,opening:abertura,sales:totalVendido,payments:pagamentos,items:linhas,withdrawals:sangrias,withdrawalTotal:totalSangrias,reinforcement:reforcos,fichas,cashBalance:saldoDinheiroFinal});
     if(!result.ok)alert(result.error);
    }finally{setPrinting(false);}
  }

  return (
    <Card
      title="Relatório"
      subtitle={evento?.nome ? `Evento: ${evento?.nome}` : "Abra um evento para visualizar"}
    >
      {!evento?.nome ? (
        <div className="muted">Abra um evento em “Evento”.</div>
      ) : (
        <>
          <div className="hr" />

          <Button variant="primary" disabled={printing} onClick={imprimir}>{printing?"Imprimindo…":"Imprimir relatório"}</Button>
          {fichas?.itens?.length > 0 && <section>
            <h3>Movimento de fichas</h3>
            <table><thead><tr><th>Produto</th><th>Doadas</th><th>Devolvidas</th></tr></thead>
            <tbody>{fichas.itens.map(i=><tr key={i.nome}><td>{i.nome}</td><td>{i.doadas}</td><td>{i.devolvidas}</td></tr>)}</tbody></table>
            <p>Devolvido em dinheiro · {fmtBRL(fichas.reembolsado)}</p>
            <p>Vendas após reembolsos · {fmtBRL(totalVendido - fichas.reembolsado)}</p>
          </section>}
          {/* Resumo enxuto, só o que importa pro fechamento */}
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="miniCard">
              <div className="muted">Abertura</div>
              <div className="big">{fmtBRL(abertura)}</div>
            </div>
            <div className="miniCard">
              <div className="muted">Total vendido</div>
              <div className="big">{fmtBRL(totalVendido)}</div>
            </div>
            <div className="miniCard">
              <div className="muted">Total (abertura + vendas)</div>
              <div className="big">{fmtBRL(totalGeral)}</div>
            </div>
            <div className="miniCard">
              <div className="muted">Total de sangrias</div>
              <div className="big">{fmtBRL(totalSangrias)}</div>
            </div>
            <div className="miniCard">
              <div className="muted">Saldo final em dinheiro</div>
              <div className="big">{fmtBRL(saldoDinheiroFinal)}</div>
            </div>
          </div>

          <div className="hr" />

          <div className="muted" style={{ fontWeight: 900, marginBottom: 8 }}>
            Sangrias do evento
          </div>
          {sangrias.length === 0 ? (
            <div className="muted">Nenhuma sangria registrada.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {sangrias.map((mov, index) => (
                <div key={mov?.id || `${mov?.criadoEm}-${index}`} className="row space">
                  <div style={{ fontWeight: 800 }}>Sangria {index + 1}</div>
                  <div style={{ fontWeight: 800 }}>{fmtBRL(Number(mov?.valor) || 0)}</div>
                </div>
              ))}
            </div>
          )}

          <div className="hr" />
          <div className="muted" style={{ fontWeight: 900, marginBottom: 8 }}>
            Produtos do evento (quantidade vendida)
          </div>

          {linhas.length === 0 ? (
            <div className="muted">Nenhum produto disponível no evento.</div>
          ) : (
            <div className="tableWrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th style={{ width: 110, textAlign: "right" }}>Qtd.</th>
                    <th style={{ width: 140, textAlign: "right" }}>Unitário</th>
                    <th style={{ width: 150, textAlign: "right" }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((it) => {
                    const unitario = Number(it.unitario ?? it.preco ?? 0);
                    return (
                      <tr key={`${it.nome}-${unitario}-${it.categoria || ""}-${it.barrilLitros || ""}`}>
                        <td style={{ fontWeight: 900 }}>{it.nome}</td>
                        <td style={{ textAlign: "right" }}>{it.qtd}</td>
                        <td style={{ textAlign: "right" }}>
                          {unitario > 0 ? fmtBRL(unitario) : "—"}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 900 }}>
                          {fmtBRL(it.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td style={{ fontWeight: 900 }}>TOTAL</td>
                    <td />
                    <td />
                    <td style={{ textAlign: "right", fontWeight: 900 }}>
                      {fmtBRL(totalVendido)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </Card>
  );
}