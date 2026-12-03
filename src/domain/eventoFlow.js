import { loadJSON } from "../storage/storage.js";
import { LS_KEYS } from "../storage/keys.js";

function getEventosMeta() {
  const meta = loadJSON(LS_KEYS.eventosMeta, []);
  return Array.isArray(meta) ? meta : [];
}

export function getEncerradoMeta(nome) {
  const nm = String(nome || "").trim();
  if (!nm) return null;
  return getEventosMeta().find((m) => String(m?.nome || "").trim() === nm) || null;
}

export function caixaEmOperacao(caixa) {
  return !caixa?.encerradoEm && (caixa?.abertura != null || Boolean(caixa?.abertoEm));
}

export function getFlowState({ evento, produtos, caixa, archive = getEncerradoMeta(evento?.nome) }) {
  const nomeEvento = String(evento?.nome || "").trim();
  if (!nomeEvento) return "SEM_EVENTO";

  const produtosEvento = Array.isArray(produtos) ? produtos : [];
  const itensFinalizados = Boolean(evento?.itensFinalizados);
  const ajustesConfirmados = Boolean(evento?.ajustesConfirmados);

  const archivedAt = archive?.encerradoEm || archive?.fechamento?.fechadoEm;
  if (caixa?.encerradoEm || (archivedAt && (!evento.abertoEm || archivedAt >= evento.abertoEm))) return "ENCERRADO";

  if (caixaEmOperacao(caixa)) return "CAIXA_ABERTO";

  if (!itensFinalizados) return "ITENS_NAO_FINALIZADOS";

  if (produtosEvento.length === 0) return "EVENTO_ABERTO_SEM_PRODUTOS";

  if (!ajustesConfirmados) return "PRODUTOS_FINALIZADOS";

  return "AJUSTES_CONFIRMADOS";
}

export function getAllowedTabs(flowState, evento, hasEventoAberto) {
  const baseTabs = ["evento", "produtos", "venda", "caixa", "relatorio", "ajustes"];
  if (!hasEventoAberto) return baseTabs;
  if (flowState === "SEM_EVENTO" || flowState === "ENCERRADO") return baseTabs;

  if (flowState === "ITENS_NAO_FINALIZADOS" || flowState === "EVENTO_ABERTO_SEM_PRODUTOS") {
    return ["evento", "produtos", "relatorio"];
  }
  if (flowState === "PRODUTOS_FINALIZADOS") {
    return ["evento", "produtos", "ajustes", "relatorio"];
  }
  if (flowState === "AJUSTES_CONFIRMADOS") {
    return ["evento", "produtos", "ajustes", "caixa", "relatorio"];
  }
  if (flowState === "CAIXA_ABERTO") {
    return ["evento", "produtos", "ajustes", "caixa", "venda", "relatorio"];
  }
  if (!String(evento?.nome || "").trim()) return baseTabs;
  return baseTabs;
}