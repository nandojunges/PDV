import { consultar, listarEventos } from "./conexao.js";
const el = id => document.getElementById(id);
let token = "";
function sessao(valor) {
  token = valor;
  el("login").hidden = Boolean(token);
  el("publicar").hidden = !token;
}
function produto() {
  const linha = el("produto").content.cloneNode(true);
  linha.querySelector("button").onclick = e => e.target.closest(".linha").remove();
  el("produtos").append(linha);
}
async function atualizar() {
  el("estado").textContent = "Buscando eventos…";
  el("atualizar").disabled = true;
  try {
    const eventos = await listarEventos();
    el("eventos").replaceChildren();
    for (const evento of eventos) {
      const item = document.createElement("li");
      const nome = document.createElement("strong");
      nome.textContent = evento.nome;
      const data = document.createElement("small");
      data.textContent = evento.data_evento.split("-").reverse().join("/");
      item.append(nome, data);
      el("eventos").append(item);
    }
    el("estado").textContent = eventos.length ? "" : "Nenhum evento publicado.";
  } catch { el("estado").textContent = "Falha ao carregar os eventos. Verifique a conexão e atualize a lista."; }
  finally { el("atualizar").disabled = false; }
}
function aoEnviar(formulario, acao) {
  el(formulario).onsubmit = async e => {
    e.preventDefault();
    const botao = e.submitter;
    if (botao) botao.disabled = true;
    el("mensagem").textContent = "";
    try { await acao(e.target); }
    catch (erro) { el("mensagem").textContent = erro.message; }
    finally { if (botao) botao.disabled = false; }
  };
}
aoEnviar("login", async form => {
  const dados = new FormData(form);
  const sess = await consultar("/auth/v1/token?grant_type=password", { email: dados.get("email"), password: dados.get("senha") });
  sessao(sess.access_token);
  form.reset();
});
aoEnviar("publicar", async form => {
  const dados = new FormData(form);
  const produtos = [...el("produtos").children].map(linha => {
    const [nome, preco] = linha.querySelectorAll("input");
    return { nome: nome.value.trim(), preco: Number(preco.value) };
  });
  if (!produtos.length) throw new Error("Inclua ao menos um produto.");
  await consultar("/rest/v1/rpc/pdv_publicar", { p_nome: dados.get("nome"), p_data: dados.get("data"), p_pin: dados.get("pin"), p_produtos: produtos }, token);
  form.reset();
  el("produtos").replaceChildren();
  produto();
  el("mensagem").textContent = "Evento publicado para as maquininhas.";
  await atualizar();
});
el("sair").onclick = () => { sessao(""); el("mensagem").textContent = ""; };
el("atualizar").onclick = atualizar;
el("adicionar").onclick = produto;
produto();
atualizar();
