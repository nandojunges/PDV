export function saldoDeFichas(vendas, evento, movimentos = []) {
  const saldos = new Map();
  for (const venda of vendas) {
    const pertence = evento.id && venda.eventoId
      ? evento.id === venda.eventoId
      : evento.nome === venda.eventoNome;
    if (!pertence) continue;
    for (const item of venda.itens ?? venda.carrinho ?? []) {
      const porCombo = item.isCombo ? Number(item.comboCount) || 1 : 1;
      const preco = Number(item.unitario ?? item.preco);
      const qtd = Number(item.qtd ?? item.quantidade) * porCombo;
      if (!Number.isSafeInteger(qtd) || qtd <= 0 || !Number.isFinite(preco) || preco < 0) continue;
      const chave = JSON.stringify([item.produtoId || item.nome, item.nome, Math.round(preco * porCombo * 100), porCombo]);
      const linha = saldos.get(chave) || { chave, nome: item.nome, porCombo, preco, vendidas: 0, devolvidas: 0 };
      linha.vendidas += qtd;
      saldos.set(chave, linha);
    }
  }
  for (const mov of movimentos) {
    if (mov.tipo !== "devolucao") continue;
    for (const item of mov.itens) {
      const linha = saldos.get(item.chave);
      if (linha) linha.devolvidas += item.qtd;
    }
  }
  return [...saldos.values()].sort((a,b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function itensParaDevolver(saldos, quantidades) {
  return saldos.flatMap(({chave, nome, porCombo, preco, vendidas, devolvidas}) => {
    const qtd = quantidades[chave] || 0;
    if (!Number.isSafeInteger(qtd) || qtd < 0 || qtd + devolvidas > vendidas) throw Error("Quantidade superior às fichas disponíveis.");
    if (!qtd) return [];
    const centavos = Math.round((devolvidas + qtd) * preco * 100) - Math.round(devolvidas * preco * 100);
    return [{chave, nome, porCombo, qtd, centavos}];
  });
}

export function resumoDasFichas(movimentos = []) {
  const linhas = new Map();
  let reembolsado = 0;
  for (const mov of movimentos) {
    if (mov.tipo !== "doacao" && mov.tipo !== "devolucao") continue;
    reembolsado += Number(mov.reembolsoCentavos || 0);
    for (const item of mov.itens) {
      const linha = linhas.get(item.nome) || {nome:item.nome, doadas:0, devolvidas:0};
      if (mov.tipo === "doacao") linha.doadas += item.qtd;
      else linha.devolvidas += item.qtd;
      linhas.set(item.nome, linha);
    }
  }
  return { itens:[...linhas.values()], reembolsado:reembolsado / 100 };
}
