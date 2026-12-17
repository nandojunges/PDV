import {sessaoAtual,removerSessao,chaveDaConta} from '../services/conta.js';
import {painelPDV} from '../../hub/conexao.js';
// src/app/App.jsx
import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { acompanharPainel, agendarEnvio } from "../services/painelSync";
import TopBar from "../components/TopBar";
import Button from "../components/Button";

const Fichas = lazy(() => import("../pages/Fichas"));
import Evento from "../pages/Evento";
import Produtos from "../pages/Produtos";
import Venda from "../pages/Venda";
import Caixa from "../pages/Caixa";
import Relatorio from "../pages/Relatorio";
import Devolucao from "../components/Devolucao";
import NomeMaquininha from "../components/NomeMaquininha";
import Ajustes from "../pages/Ajustes";

import { LS_KEYS } from "../storage/keys";
import { loadJSON, saveJSON } from "../storage/storage";
import { ensureMigrations } from "../storage/migrate";
import { resumoFinanceiroPorEvento } from "../domain/pos";
import { getAllowedTabs, getFlowState, getEncerradoMeta } from "../domain/eventoFlow";
import { ofertaProtegida } from "../domain/productChanges";

export default function App() {
  useEffect(() => {
    ensureMigrations();
  }, []);


  function getFlowTargetTab(flowValue) {
    if (flowValue === "ITENS_NAO_FINALIZADOS") return "produtos";
    if (flowValue === "EVENTO_ABERTO_SEM_PRODUTOS") return "produtos";
    if (flowValue === "PRODUTOS_FINALIZADOS") return "ajustes";
    if (flowValue === "AJUSTES_CONFIRMADOS") return "caixa";
    if (flowValue === "CAIXA_ABERTO") return "venda";
    return "evento";
  }

  const [fichas, setFichas] = useState(false);
  const [fichasPinOpen, setFichasPinOpen] = useState(false);
  const [fichasPin, setFichasPin] = useState("");
  const [fichasPinError, setFichasPinError] = useState(false);
  function abrirAcessoFichas() { setFichasPin(""); setFichasPinError(false); setFichasPinOpen(true); }
  function confirmarAcessoFichas(e) {
    e.preventDefault();
    if (fichasPin !== "12345678") { setFichasPinError(true); return; }
    setFichasPin(""); setFichasPinOpen(false); setFichas(true);
  }
  const [tab, setTab] = useState("evento");
  const [tabNotice, setTabNotice] = useState("");
  const [etapaAtual, setEtapaAtual] = useState("evento");
  const [etapaHistorico, setEtapaHistorico] = useState([]);

  const [evento, setEvento] = useState(() => {
    const raw = loadJSON(LS_KEYS.evento, null);
    if (raw === null) return null;
    const fallback = {
      nome: "",
      abertoEm: null,
      produtos: [],
      modo: "local",
      rede: null,
      itensFinalizados: false,
      produtosConfirmados: false,
      ajustesSalvos: false,
      ajustesConfirmados: false,
      caixaAberto: false,
    };
    if (!raw || typeof raw !== "object") return fallback;
    return {
      ...fallback,
      ...raw,
      modo: raw?.modo || "local",
      rede: raw?.rede || null,
      itensFinalizados: Boolean(raw?.itensFinalizados),
      produtosConfirmados: Boolean(raw?.produtosConfirmados ?? raw?.itensFinalizados),
      ajustesSalvos: Boolean(raw?.ajustesSalvos),
      ajustesConfirmados: Boolean(raw?.ajustesConfirmados ?? raw?.ajustesSalvos),
      caixaAberto: Boolean(raw?.caixaAberto),
      produtos: Array.isArray(raw?.produtos) ? raw.produtos : [],
    };
  });

  const [produtos, setProdutos] = useState(() =>
    loadJSON(LS_KEYS.produtos, evento?.produtos || [])
  );

  const [vendas, setVendas] = useState(() =>
    loadJSON(LS_KEYS.vendas, [])
  );

  const [caixa, setCaixa] = useState(() =>
    loadJSON(LS_KEYS.caixa, {
      abertoEm: null,
      abertura: null,
      movimentos: [],
    })
  );

  const [ajustes, setAjustes] = useState(() =>
    loadJSON(LS_KEYS.ajustes, {
      logoDataUrl: "",
      textoRodape: "Obrigado pela preferência!",
      nomeOrganizacao: "Comunidade",
      logoImgMm: 20,
      ticketImagemModo: "logo",
      ticketTopoTexto: "",
      ticketTopoTextoBold: false,
    })
  );

  useEffect(() => saveJSON(LS_KEYS.evento, evento), [evento]);
  useEffect(() => saveJSON(LS_KEYS.produtos, produtos), [produtos]);
  useEffect(() => {
    if (!Array.isArray(produtos)) return;
    saveJSON(LS_KEYS.produtosUpdatedAt, new Date().toISOString());
  }, [produtos]);
  useEffect(() => saveJSON(LS_KEYS.vendas, vendas), [vendas]);
  useEffect(() => saveJSON(LS_KEYS.caixa, caixa), [caixa]);
  useEffect(() => saveJSON(LS_KEYS.ajustes, ajustes), [ajustes]);
  useEffect(acompanharPainel, []);
  useEffect(agendarEnvio, [evento, produtos, vendas, caixa, ajustes.nomeMaquina]);
  useEffect(()=>{
    function atualizar({detail:{id,catalogo}}){
      if(evento?.rede?.eventoPublicadoId!==id || catalogo.rev<=(evento.rede.rev||0) || tab==="produtos")return;
      const chave=p=>JSON.stringify([p.nome,p.comboQtd||1]);
      setProdutos(lista=>{
        const nova=[...lista];
        for(const p of catalogo.produtos){
          const i=nova.findIndex(q=>chave(q)===chave(p));
          if(i>=0)nova[i]={...nova[i],...p,id:nova[i].id};
          else nova.push({...p,id:p.id||chave(p),ativo:true});
        }
        return nova;
      });
      setEvento(prev=>({...prev,rede:{...prev.rede,rev:catalogo.rev}}));
    }
    window.addEventListener("pdv-catalogo",atualizar);
    return ()=>window.removeEventListener("pdv-catalogo",atualizar);
  },[evento,tab]);
  const vendasEvento = useMemo(() => {
    const nomeEv = (evento?.nome || "").trim();
    const eventoId = evento?.id ?? null;
    if (!nomeEv && !eventoId) return [];
    return (Array.isArray(vendas) ? vendas : []).filter((v) => {
      const matchId = eventoId && v?.eventoId && v.eventoId === eventoId;
      const matchNome = nomeEv && String(v?.eventoNome || "").trim() === nomeEv;
      return matchId || matchNome;
    });
  }, [vendas, evento?.id, evento?.nome]);

  const resumoEvento = useMemo(() => {
    if (!vendasEvento.length) return null;
    return resumoFinanceiroPorEvento(vendasEvento);
  }, [vendasEvento]);

  const archive = useMemo(() => getEncerradoMeta(evento?.nome), [evento?.nome]);
  const flowState = useMemo(() => getFlowState({ evento, produtos, caixa, archive }), [evento, produtos, caixa, archive]);
  const hasEventoAberto = flowState !== "SEM_EVENTO" && flowState !== "ENCERRADO";
  const caixaAberto = flowState === "CAIXA_ABERTO";
  function registrarMovimentoFicha(movimento) {
    if (!caixaAberto) throw Error("Abra o caixa para registrar fichas.");
    const movimentos = caixa.movimentos || [];
    if (movimentos.some(m => m.id === movimento.id)) return;
    const atualizado = {...caixa, movimentos:[...movimentos, movimento]};
    localStorage.setItem(LS_KEYS.caixa, JSON.stringify(atualizado));
    setCaixa(atualizado);
  }
  const readOnlyWizard = caixaAberto;
  const eventoTela = useMemo(() => hasEventoAberto ? { ...evento, produtos, caixaAberto } : null,
    [evento, produtos, caixaAberto, hasEventoAberto]);
  const eventTabs = useMemo(
    () => getAllowedTabs(flowState, evento, hasEventoAberto),
    [flowState, evento, hasEventoAberto]
  );
  // A configuração da impressora da diretoria também pode ser aberta durante o preparo dos produtos.
  const eventSettingsAvailable = eventTabs.includes("ajustes");
  const allowedTabs = useMemo(() => eventTabs.includes("ajustes") ? eventTabs : [...eventTabs, "ajustes"], [eventTabs]);
  const lastFlowStateRef = useRef(flowState);

  useEffect(() => {
    if (flowState === "ENCERRADO") {
      setEvento(null);
      setCaixa({ abertura:null, abertoEm:null, movimentos:[] });
      setProdutos([]);
      setTab("evento");
    }
  }, [flowState]);

  useEffect(() => {
    if (lastFlowStateRef.current === flowState) return;
    lastFlowStateRef.current = flowState;
    const target = getFlowTargetTab(flowState);
    if (target && target !== tab) {
      setTab(target);
      setEtapaAtual(target);
    }
  }, [flowState, tab]);

  useEffect(() => {
    if (!tabNotice) return undefined;
    const timeout = setTimeout(() => setTabNotice(""), 2600);
    return () => clearTimeout(timeout);
  }, [tabNotice]);

  const goToTab = useCallback(
    (nextTab, { pushHistory = true } = {}) => {
      if (!nextTab || nextTab === tab) {
        setEtapaAtual((prev) => prev || tab);
        return;
      }
      if (pushHistory) {
        setEtapaHistorico((prev) => [...prev, tab]);
      }
      setTab(nextTab);
      setEtapaAtual(nextTab);
    },
    [tab]
  );

  const getTabBlockReason = useCallback((flowValue, targetTab) => {
    if (flowValue === "ITENS_NAO_FINALIZADOS" || flowValue === "EVENTO_ABERTO_SEM_PRODUTOS") {
      if (targetTab === "caixa" || targetTab === "venda") {
        return "Finalize os produtos primeiro.";
      }
    }
    if (flowValue === "PRODUTOS_FINALIZADOS") {
      if (targetTab === "caixa" || targetTab === "venda") {
        return "Salve os ajustes do ticket primeiro.";
      }
      if (targetTab === "produtos") {
        return "Produtos já finalizados.";
      }
    }
    if (flowValue === "AJUSTES_CONFIRMADOS") {
      if (targetTab === "venda") return "Abra o caixa primeiro.";
      if (targetTab === "produtos") return "Produtos já finalizados.";
    }
    if (flowValue === "CAIXA_ABERTO") {
      if (targetTab === "produtos") return "Caixa aberto: produtos bloqueados.";
    }
    return "Aba indisponível neste momento.";
  }, []);

  const handleTabClick = useCallback(
    (nextTab) => {
      if (!allowedTabs.includes(nextTab)) {
        setTabNotice(getTabBlockReason(flowState, nextTab));
        return;
      }
      goToTab(nextTab);
    },
    [allowedTabs, flowState, getTabBlockReason, goToTab]
  );

  function abrirEvento(nome, options = {}) {
    const nm = String(nome || "").trim();
    if (!nm) return alert("Informe o nome do evento.");

    if (hasEventoAberto) { alert("Finalize o evento em andamento primeiro."); return false; }
    if (loadJSON(LS_KEYS.eventosMeta, []).some(e => e.nome?.trim() === nm) || vendas.some(v => v.eventoNome?.trim() === nm)) {
      alert("Já existe um evento com esse nome. Acrescente a data ou escolha outro nome.");
      return false;
    }
    const abertoEm = new Date().toISOString();
    const modo = options?.modo || "local";
    const rede = options?.rede || null;

    setEvento({
      nome: nm,
      abertoEm,
      produtos: [],
      modo,
      rede,
      itensFinalizados: false,
      produtosConfirmados: false,
      ajustesSalvos: false,
      ajustesConfirmados: false,
      caixaAberto: false,
    });
    setProdutos(options.produtos || []);
    setCaixa({
      abertura: null,
      abertoEm: null,
      movimentos: [],
    });

    // ao abrir, vai para PRODUTOS
    setEtapaHistorico([]);
    goToTab("produtos");
    return true;
  }

  async function encerrarEventoAtual(nextTab = "evento") {
    setEvento(null);
    setProdutos([]);
    setCaixa({ abertura: null, abertoEm: null, movimentos: [] });
    setEtapaHistorico([]);
    setTab(nextTab);
    setEtapaAtual(nextTab);
  }

  function zerarTudo() {
    if (!confirm("Zerar TODOS os dados?")) return;

    void encerrarEventoAtual();
    setVendas([]);
    setAjustes({
      logoDataUrl: "",
      textoRodape: "Obrigado pela preferência!",
      nomeOrganizacao: "Comunidade",
      logoImgMm: 20,
      ticketImagemModo: "logo",
      ticketTopoTexto: "",
      ticketTopoTextoBold: false,
    });
  }

  function zerarVendasEvento() {
    const nomeEv = (evento?.nome || "").trim();
    if (!nomeEv) return;
    if (!confirm(`Zerar vendas do evento "${nomeEv}"?`)) return;

    setVendas((prev) =>
      (Array.isArray(prev) ? prev : []).filter((v) => v.eventoNome !== nomeEv)
    );
  }

  function finalizarCaixaEvento() {
    void encerrarEventoAtual("evento");
  }

  const podeVoltar =
    hasEventoAberto && !readOnlyWizard && etapaHistorico.length > 0;

  const handleVoltar = useCallback(() => {
    if (!podeVoltar) return;
    setEtapaHistorico((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const anterior = next.pop();
      if (anterior) {
        setTab(anterior);
        setEtapaAtual(anterior);
      }
      return next;
    });
  }, [podeVoltar]);


  const ouvirImpressora = sessaoAtual.conta.administrador && (fichas || Boolean(localStorage.getItem(chaveDaConta("pdv-fichas-codigo"))));

  return (
    <>
      {ouvirImpressora && (
        <Suspense fallback={fichas ? loadingFallback : null}>
          <Fichas visible={fichas} voltar={() => setFichas(false)} />
        </Suspense>
      )}
      {fichasPinOpen && <div className="pin-overlay"><form className="pin-dialog" onSubmit={confirmarAcessoFichas} role="dialog" aria-modal="true" aria-label="Acesso à impressora dos sócios">
        <h2>Área restrita</h2><p className="muted">Informe a senha da impressora dos sócios.</p>
        <label htmlFor="fichas-pin">Senha de acesso</label>
        <input id="fichas-pin" className="input" autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={fichasPin} onChange={e=>{setFichasPin(e.target.value.replace(/\D/g,"").slice(0,8));setFichasPinError(false)}} />
        {fichasPinError && <p className="pin-error" role="alert">Senha incorreta.</p>}
        <div className="pin-actions"><button type="button" className="btn" onClick={()=>{setFichasPin("");setFichasPinOpen(false)}}>Cancelar</button><button type="submit" className="btn primary" disabled={fichasPin.length!==8}>Entrar</button></div>
      </form></div>}
    <div hidden={fichas} className="pdv-shell" style={{ minHeight: "100vh", background: "#f5f7f9" }}>
      <TopBar
        tab={tab}
        onTabClick={handleTabClick}
        evento={eventoTela}
        resumo={resumoEvento}
        allowedTabs={allowedTabs}
        notice={tabNotice}
        onZerarTudo={zerarTudo}
      />

      <main className="appMain" data-etapa={etapaAtual}>
        {podeVoltar && (
          <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
            <Button variant="ghost" onClick={handleVoltar}>
              ← Voltar
            </Button>
          </div>
        )}
        {tab === "evento" && (
          <Suspense fallback={loadingFallback}>
            <Evento
              evento={eventoTela}
              abrirEvento={abrirEvento}
              onEncerrarSemCaixa={finalizarCaixaEvento}
              vendas={vendas}
              caixa={caixa}
              flowState={flowState}
              readOnly={readOnlyWizard}
              setEvento={setEvento}
              setCaixa={setCaixa}
              setVendas={setVendas}
              setProdutos={setProdutos}
              ajustes={ajustes}
              setAjustes={setAjustes}
              setTab={goToTab}
            />
          </Suspense>
        )}

        {tab === "produtos" && (
          <Suspense fallback={loadingFallback}>
            <Produtos
              produtos={produtos}
              setProdutos={setProdutos}
              setTab={goToTab}
              readOnly={!hasEventoAberto}
              senhaObrigatoria={ofertaProtegida(evento, caixaAberto)}
              vendasEvento={vendasEvento}
              itensFinalizados={Boolean(evento?.itensFinalizados)}
              onSalvarOfertaDoEvento={(novosProdutos) => {
                const oferta = Array.isArray(novosProdutos) ? novosProdutos : [];
                setProdutos(oferta);
                setEvento((prev) => ({
                  ...prev,
                  produtos: oferta,
                  itensFinalizados: true,
                  produtosConfirmados: true,
                  ajustesConfirmados: caixaAberto || prev?.ajustesConfirmados,
                }));
              }}
              onFinalizarItens={() => {
                goToTab(caixaAberto ? "venda" : "ajustes");
              }}
            />
          </Suspense>
        )}

        {tab === "venda" && (
          <Suspense fallback={loadingFallback}>
            <Venda
              registrarMovimentoFicha={registrarMovimentoFicha}
              evento={eventoTela}
              produtos={produtos}
              vendas={vendas}
              setVendas={setVendas}
              setTab={goToTab}
              ajustes={ajustes}
            />
          </Suspense>
        )}

        {tab === "caixa" && (
          <Suspense fallback={loadingFallback}>
            <Caixa
              evento={eventoTela}
              caixa={caixa}
              setCaixa={setCaixa}
              resumoEvento={resumoEvento}
              vendas={vendas}
              flowState={flowState}
              disabled={!hasEventoAberto}
              onAbrirCaixaOk={() => {
                setEvento((prev) =>
                  prev
                    ? {
                        ...prev,
                        caixaAberto: true,
                      }
                    : prev
                );
                goToTab("venda");
              }}
              onFinalizarCaixa={finalizarCaixaEvento}
            />
          </Suspense>
        )}

        {tab === "relatorio" && (
          <Suspense fallback={loadingFallback}>
            <Relatorio
              evento={eventoTela}
              vendas={vendas}
              produtos={produtos}
              caixa={caixa}
              ajustes={ajustes}
              resumoEvento={resumoEvento}
              onZerarVendas={zerarVendasEvento}
              disabled={!hasEventoAberto}
            />
          </Suspense>
        )}

        {tab === "ajustes" && (
          <>
            <NomeMaquininha ajustes={ajustes} setAjustes={setAjustes} />
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
              {sessaoAtual.conta.administrador && <Button small variant="ghost" onClick={abrirAcessoFichas}>Impressora dos sócios</Button>}
            </div>
            {caixaAberto && <Devolucao vendas={vendas} evento={eventoTela} caixa={caixa} registrar={registrarMovimentoFicha}/>}
            {eventSettingsAvailable ? (
              <Suspense fallback={loadingFallback}>
                <Ajustes
                  ajustes={ajustes}
                  setAjustes={setAjustes}
                  hasEventoAberto={hasEventoAberto}
                  readOnly={false}
                  onSalvar={() => {
                    const deveAvancarParaCaixa = !caixaAberto && !evento?.ajustesConfirmados;
                    setEvento((prev) =>
                      prev
                        ? {
                            ...prev,
                            ajustesSalvos: true,
                            ajustesConfirmados: true,
                          }
                        : prev
                    );
                    if (deveAvancarParaCaixa) {
                      goToTab("caixa");
                    }
                  }}
                />
              </Suspense>
            ) : <p className="muted">Finalize os produtos para ajustar as fichas de venda.</p>}
            <footer className="conta-rodape"><span>{sessaoAtual.conta.email}</span><button type="button" onClick={async()=>{
              if(!confirm('Sair da conta nesta maquininha?'))return;
              try{if(navigator.onLine!==false)await painelPDV('sair',{})}
              finally{removerSessao()}
            }}>Sair da conta</button></footer>
          </>
        )}
      </main>
    </div>
    </>
  );
}
  const loadingFallback = (
    <div style={{ padding: 12, color: "#6b7280", fontWeight: 700 }}>Carregando tela…</div>
  );