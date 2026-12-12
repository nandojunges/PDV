import React, { useState } from "react";
import { conectarMaquina, vinculoGeral } from "../services/painelSync";
import Card from "./Card";

export default function NomeMaquininha({ ajustes, setAjustes }) {
  const [nome, setNome] = useState(ajustes?.nomeMaquina || "");
  const [salvo, setSalvo] = useState(false);

  const [codigo, setCodigo] = useState("");
  const [conectado, setConectado] = useState(vinculoGeral);
  const [vinculando, setVinculando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  async function vincular(e) {
    e.preventDefault();
    setVinculando(true);
    try {
      await conectarMaquina({ codigo: codigo.trim() });
      setConectado(true);
      setMensagem("Histórico disponível para sincronização.");
    } catch (erro) { setMensagem(erro.message); }
    finally { setVinculando(false); }
  }
  function salvar(event) {
    event.preventDefault();
    const nomeMaquina = nome.trim();
    if (!nomeMaquina) return;
    setAjustes(prev => ({ ...prev, nomeMaquina }));
    setNome(nomeMaquina);
    setSalvo(true);
  }

  return (
    <Card title="Nome da maquininha">
      <form onSubmit={salvar} style={{ display: "grid", gap: 8 }}>
        <label htmlFor="nome-maquininha">Nome que aparece nos relatórios</label>
        <input id="nome-maquininha" className="input" maxLength={48} placeholder="Ex.: Maquininha 1"
          value={nome} onChange={event => { setNome(event.target.value); setSalvo(false); }} />
        <button className="btn" type="submit" disabled={!nome.trim()}>Salvar nome</button>
        {salvo && <span role="status">Nome salvo nesta maquininha.</span>}
      </form>
      {conectado ? <p>Maquininha vinculada ao painel.</p> : <details><summary>Importar histórico local (opcional)</summary>
        <form onSubmit={vincular}><label>Código gerado no painel
          <input className="input" value={codigo} onChange={e=>setCodigo(e.target.value)} maxLength={12} required autoCapitalize="none" />
        </label><button className="btn" disabled={vinculando || codigo.trim().length!==12}>Vincular maquininha</button></form>
      </details>}
      <p role="status">{mensagem}</p>
    </Card>
  );
}
