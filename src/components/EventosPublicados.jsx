import React,{useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {conectarMaquina} from "../services/painelSync";
import {listarEventos} from "../../hub/conexao.js";

const dia=e=>e.data_evento.split("-").reverse().join("/");
const botao={minHeight:46,padding:"10px 14px",borderRadius:10,border:0,fontSize:15,fontWeight:700,background:"#e8eefb",color:"#153589"};
const azul={...botao,background:"#234bd9",color:"white",width:"100%"};

export default function EventosPublicados({onAbrir,bloqueado}){
 const [aberto,abrir]=useState(false);
 const [eventos,lista]=useState([]);
 const [selecionado,escolher]=useState(null);
 const [pin,digitar]=useState("");
 const [ocupado,ocupar]=useState(false);
 const [aviso,avisar]=useState("");
 const seq=useRef(0);
 const campo=useRef(null);
 const enviando=useRef(false);
 useEffect(()=>{
  if(!aberto)return;
  const scroll=document.body.style.overflow;
  document.body.style.overflow="hidden";
  const online=()=>{if(!selecionado)buscar()};
  window.addEventListener("online",online);
  return ()=>{seq.current++;document.body.style.overflow=scroll;window.removeEventListener("online",online)};
 },[aberto,selecionado]);
 useEffect(()=>{if(selecionado)campo.current?.focus()},[selecionado]);
 async function buscar(){
  const n=++seq.current;
  ocupar(true);avisar("");digitar("");
  try{const dados=await listarEventos();if(n===seq.current)lista(dados)}
  catch(e){if(n===seq.current){lista([]);avisar(e.message)}}
  finally{if(n===seq.current)ocupar(false)}
 }
 function voltar(){
  if(enviando.current)return;
  seq.current++;digitar("");avisar("");ocupar(false);
  if(selecionado){escolher(null)}else{abrir(false);lista([])}
 }
 async function entrar(e){
  e.preventDefault();
  if(enviando.current||bloqueado||pin.length!==8)return;
  enviando.current=true;ocupar(true);avisar("");
  const n=++seq.current;
  try{
   const dados=await conectarMaquina({evento:selecionado.id,pin,v2:true});
   if(n!==seq.current)return;
   if(!dados.publicado||!Array.isArray(dados.produtos))throw Error("Evento indisponível. Volte e atualize a lista.");
   if(onAbrir(selecionado.id,dados)!==false){abrir(false);escolher(null)}
  }catch(err){if(n===seq.current)avisar(err.message)}
  finally{enviando.current=false;ocupar(false);digitar("")}
 }
 return <div style={{flex:"1 1 142px"}}>
  <button type="button" className="btn" disabled={bloqueado} onClick={()=>{abrir(true);buscar()}}>Conectar a um evento</button>
  {aberto&&createPortal(<div role="dialog" aria-modal="true" aria-label="Conectar a um evento"
   style={{position:"fixed",top:0,bottom:0,left:0,right:0,zIndex:999999,overflowY:"auto",background:"#f3f6fc",color:"#17233f",fontFamily:"sans-serif",textAlign:"left"}}>
   <header style={{display:"flex",alignItems:"center",padding:12,background:"white",borderBottom:"1px solid #dce3ef"}}>
    <button type="button" style={botao} disabled={!!selecionado&&ocupado} onClick={voltar}>‹ Voltar</button>
    <strong style={{marginLeft:12,fontSize:17}}>{selecionado?"Conectar":"Eventos disponíveis"}</strong>
   </header>
   <div style={{padding:14,maxWidth:540,margin:"auto"}}>
    {!selecionado?<><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
      <strong style={{fontSize:14}}>Copa Saturno</strong>
      <button style={botao} type="button" disabled={ocupado} onClick={buscar}>{ocupado?"Buscando…":"↻ Atualizar"}</button>
     </div>
     {ocupado&&<p role="status">Buscando eventos publicados…</p>}
     {!ocupado&&!aviso&&!eventos.length&&<p>Nenhum evento publicado no momento. Após publicar no painel, toque em Atualizar.</p>}
     {!ocupado&&eventos.map(e=><button key={e.id} type="button" onClick={()=>{avisar("");escolher(e);digitar("")}}
       style={{display:"flex",alignItems:"center",width:"100%",padding:"16px 12px",marginBottom:8,background:"white",color:"#152348",border:"1px solid #dbe3ef",borderRadius:12,textAlign:"left"}}>
       <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#234bd9" strokeWidth="2"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
       <span style={{flex:1,margin:"0 10px",overflowWrap:"anywhere"}}><strong style={{display:"block",fontSize:17}}>{e.nome}</strong>
       <span style={{display:"block",fontSize:14,color:"#51617e",marginTop:5}}>{dia(e)}</span></span>
       <span style={{fontSize:26,color:"#234bd9"}}>›</span>
      </button>)}</>:<form onSubmit={entrar}>
      <h2 style={{fontSize:20,margin:"4px 0",overflowWrap:"anywhere"}}>{selecionado.nome}</h2>
      <div style={{marginBottom:18}}>{dia(selecionado)}</div>
      <label>Senha do evento · 8 dígitos
      <input ref={campo} type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} required readOnly={ocupado}
        style={{display:"block",width:"100%",boxSizing:"border-box",padding:12,fontSize:21,letterSpacing:5,margin:"8px 0 14px",borderRadius:10,border:"1px solid #9eafc8",background:"white",color:"#111a32"}}
        value={pin} onChange={e=>{digitar(e.target.value.replace(/\D/g,""));avisar("")}}/></label>
      <button type="submit" disabled={ocupado||pin.length!==8} style={{...azul,opacity:(ocupado||pin.length!==8) ? 0.6 : 1}}>{ocupado?"Baixando produtos…":"Conectar e abrir evento"}</button>
     </form>}
     {aviso&&<p role="alert" style={{color:"#a82238",fontSize:15}}>{aviso}</p>}
   </div></div>,document.body)}
 </div>
}
