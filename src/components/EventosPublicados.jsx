import React, { useState } from "react";
import { conectarMaquina } from "../services/painelSync";
import { consultar, listarEventos } from "../../hub/conexao.js";

export default function EventosPublicados({ onAbrir, bloqueado }) {
  const [eventos, setEventos] = useState([]);
  const [selecionado, setSelecionado] = useState("");
  const [pin, setPin] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  async function buscar() {
    setOcupado(true);
    setAviso("");
    setSelecionado("");
    setPin("");
    try {
      const encontrados = await listarEventos();
      setEventos(encontrados);
      if (!encontrados.length) setAviso("Nenhum evento publicado.");
    } catch {
      setEventos([]);
      setAviso("Confira a conexão e tente buscar novamente.");
    } finally { setOcupado(false); }
  }

  async function baixar(event) {
    event.preventDefault();
    if (bloqueado || ocupado) return;
    setOcupado(true);
    try {
      const catalogo = await consultar("/rest/v1/rpc/pdv_catalogo", { p_id: selecionado, p_pin: pin });
      if (!catalogo) { setAviso("Confira a senha e se o evento continua publicado."); return; }
      await conectarMaquina({ evento: selecionado, pin });
      onAbrir(selecionado, catalogo);
    } catch (erro) { setAviso(erro.message || "Não foi possível baixar o evento. Tente novamente."); }
    finally { setOcupado(false); }
  }

  return (
    <div>
      <button className="btn" type="button" disabled={ocupado} onClick={buscar}>Buscar evento do site</button>
      {eventos.length > 0 && <form onSubmit={baixar} style={{ display: "grid", gap: 8, marginTop: 8 }}>
        <label>Evento publicado
          <select className="input" value={selecionado} required onChange={e => { setSelecionado(e.target.value); setPin(""); setAviso(""); }}>
            <option value="">Selecione o evento</option>
            {eventos.map(e => <option key={e.id} value={e.id}>{e.nome} · {e.data_evento.split("-").reverse().join("/")}</option>)}
          </select>
        </label>
        {selecionado && bloqueado && <p role="status">Encerre o evento atual nesta maquininha para abrir o selecionado.</p>}
        {selecionado && !bloqueado && <><label>Senha do evento
          <input className="input" type="password" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
            required value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
        </label><button className="btn" disabled={ocupado || pin.length !== 8}>Baixar e abrir evento</button></>}
      </form>}
      {aviso && <p role="status">{aviso}</p>}
    </div>
  );
}
