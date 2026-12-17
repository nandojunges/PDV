import React, { useState } from "react";
import Card from "./Card";

export default function NomeMaquininha({ ajustes, setAjustes }) {
  const [nome, setNome] = useState(ajustes?.nomeMaquina || "");
  const [salvo, setSalvo] = useState(false);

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
    </Card>
  );
}
