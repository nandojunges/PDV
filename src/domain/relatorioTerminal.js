const centavos = valor => Math.round((Number(valor) || 0) * 100);

export function resumirTerminal(vendas, caixa={}, fechamento=null) {
  const resumo={estado:fechamento?'fechado':'aberto',bruto:0,reembolso:0,dinheiro:0,pix:0,cartao:0,itens:[]};
  const itens=new Map();
  function item(nome) {
    if(!itens.has(nome)) itens.set(nome,{nome,vendidas:0,devolvidas:0,doadas:0});
    return itens.get(nome);
  }
  for(const venda of vendas) {
    const forma=String(venda.pagamento || venda.formaPagamento || '').toLowerCase();
    const tipo=forma.includes('pix')?'pix':/cart|card|credit|debit/.test(forma)?'cartao':'dinheiro';
    const linhas=venda.itens || venda.carrinho || venda.items || [];
    const total=venda.total ?? venda.valorTotal ?? linhas.reduce((s,it)=>s+Number(it.subtotal ?? it.total ?? Number(it.qtd)*Number(it.unitario)),0);
    resumo.bruto+=centavos(total);resumo[tipo]+=centavos(total);
    for(const it of linhas) {
      const nome=it.nome || it.name;
      if(nome) item(nome).vendidas+=Number(it.totalFichas ?? ((it.qtd ?? it.quantidade ?? 0)*(it.isCombo ? it.comboCount || 1 : 1))) || 0;
    }
  }
  const movimentos=fechamento?.movimentosFichas || fechamento?.movimentos || caixa.movimentos || [];
  for(const m of movimentos) {
    if(!['devolucao','doacao'].includes(m.tipo)) continue;
    resumo.reembolso+=Number(m.reembolsoCentavos)||0;
    for(const it of m.itens||[]) item(it.nome)[m.tipo==='doacao'?'doadas':'devolvidas']+=Number(it.qtd)||0;
  }
  if(fechamento) {
    if(!vendas.length) for(const it of fechamento.itensGeral||[]) item(it.nome).vendidas+=Number(it.qtd)||0;
    for(const k of ['pix','dinheiro','cartao']) {
      if(fechamento.pagamentosGeral?.[k]!=null) resumo[k]=centavos(fechamento.pagamentosGeral[k]);
    }
    if(fechamento.totalVendidoGeral!=null) resumo.bruto=centavos(fechamento.totalVendidoGeral);
    if(fechamento.fichas) {
      resumo.reembolso=centavos(fechamento.fichas.reembolsado);
      for(const it of fechamento.fichas.itens||[]) Object.assign(item(it.nome),{doadas:Number(it.doadas)||0,devolvidas:Number(it.devolvidas)||0});
    }
  }
  resumo.itens=[...itens.values()].sort((a,b)=>a.nome.localeCompare(b.nome));
  return resumo;
}

export function extratoTerminal(vendas,movimentos){
  return [
    ...vendas.map(v=>({
      hora:v.criadoEm||v.createdAt||v.data,tipo:v.pagamento,valor:centavos(v.total),
      itens:(v.itens||[]).map(i=>[i.nome,i.totalFichas??i.qtd,i.comboCount||1,centavos(i.subtotal)])
    })),
    ...movimentos.filter(m=>['devolucao','doacao'].includes(m.tipo)).map(m=>({
      hora:m.criadoEm,tipo:m.tipo,valor:-(m.reembolsoCentavos||0),
      itens:m.itens.map(i=>[i.nome,i.qtd,i.porCombo||1,-(i.centavos||0)])
    }))
  ].sort((a,b)=>String(b.hora).localeCompare(String(a.hora)));
}
