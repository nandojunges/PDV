const base = "https://irtkpdfmmjtjotidabyb.supabase.co";
const chave = "sb_publishable_n79-u31lbdrzhIzMehfacw_-eEM_Lnz";

export async function consultar(caminho, dados, token) {
  const headers = { apikey: chave };
  if (token) headers.Authorization = "Bearer " + token;
  if (dados) headers["Content-Type"] = "application/json";
  const resposta = await fetch(base + caminho, {
    headers, method: dados ? "POST" : "GET", body: dados ? JSON.stringify(dados) : undefined
  });
  const texto = await resposta.text();
  if (!resposta.ok) {
    if (resposta.status === 401) throw new Error("Entre novamente com seu e-mail e senha.");
    throw new Error("Não foi possível concluir. Confira os dados e o acesso da diretoria.");
  }
  return texto ? JSON.parse(texto) : null;
}

export function listarEventos() {
  return consultar("/rest/v1/pdv_eventos?select=id,nome,data_evento&publicado=eq.true&order=data_evento.desc,nome.asc");
}

export async function painelPDV(acao, dados, token, sinal) {
  const url = 'https://pdv-copa-sao-lourenco.vercel.app/api/pdv';
  const resposta = await fetch(url, { method:'POST', signal:sinal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({acao,dados}) });
  if (!resposta.ok) {
    const motivo = await resposta.json().catch(() => ({}));
    const erro = new Error(motivo.erro || 'Falha de conexão com o painel.');
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.json();
}
