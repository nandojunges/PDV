import {chaveDaConta} from '../services/conta.js';
import React,{useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {SunmiWoyou,withPrinter} from '../utils/sunmiPrinter';

import {printMemberMealTickets,prepareMealTemplate} from '../print/memberMealTickets';
import Button from '../components/Button';

const transport=registerPlugin('MealTransport');
const journal=chaveDaConta('pdv-fichas-tentativa'),deviceKey=chaveDaConta('pdv-fichas-codigo');
function randomHex(length){
 return Array.from(crypto.getRandomValues(new Uint8Array(length)),v=>v.toString(16).padStart(2,'0')).join('');
}
function getCode(){
 const saved=localStorage.getItem(deviceKey);
 if(saved)return saved;
 const code=randomHex(12);localStorage.setItem(deviceKey,code);return code;
}
export default function Fichas({visible,voltar}){
 const [manual,setManual]=useState(()=>localStorage.getItem(chaveDaConta('pdv-fichas-manual'))==='sim');
 const [code]=useState(getCode),[message,setMessage]=useState('Conectando à tesouraria…'),[busy,setBusy]=useState(false);
 const [lastResult,setLastResult]=useState(''),[connected,setConnected]=useState(false);
 const [showCode,setShowCode]=useState(false),[needsPairing,setNeedsPairing]=useState(false);
 const manualConfirmation=useRef(false);
 const ticketScreen=useRef(visible);
 useEffect(()=>{ticketScreen.current=visible;if(!visible)setShowCode(false)},[visible]);
 useEffect(()=>{manualConfirmation.current=visible&&manual},[visible,manual]);
 useEffect(()=>{
  if(Capacitor.getPlatform()!=='android'){setMessage('Abra esta tela no aplicativo Android da Sunmi.');return}
  let stopped=false,timer,askedUsb=false,approveUsb=false,routeHint='',failures=0;
  // Pré-aquece a arte do bilhete sem usar internet nem aguardar o primeiro sócio.
  prepareMealTemplate().catch(()=>{});
  transport.keepAwake({enabled:true}).catch(()=>{});
  const send=async payload=>{
   let reply;
   try{reply=await transport.request({payload:{...payload,code,approveUsb}})}
   catch{throw Error('Sunmi desconectada da tesouraria. Confira o Wi-Fi da máquina ou o cabo USB.')}
   if(reply.usbPair&&!askedUsb&&!stopped&&ticketScreen.current){
    askedUsb=true;approveUsb=window.confirm('Vincular esta Sunmi à tesouraria pelo computador conectado ao cabo USB?');
   }
   if(reply.error){
    if(reply.httpStatus===403&&!stopped)setNeedsPairing(true);
    throw Error(reply.error);
   }
   approveUsb=false;askedUsb=false;
   if(!stopped)setNeedsPairing(false);
   return reply;
  };
  async function poll(){
   // A tela dedicada consulta com mais frequência. Cada consulta termina antes da próxima.
   let delay=document.hidden?1500:routeHint==='USB'?100:ticketScreen.current?450:850;
   try{
    let record=JSON.parse(localStorage.getItem(journal)||'null');
    if(!record){
     record={request:randomHex(18),stage:'claim'};
     localStorage.setItem(journal,JSON.stringify(record));
    }
    if(record.stage==='claim'){
     const {job,reset,transport:route}=await send({action:'claim',request:record.request,supportsYear:true});
     failures=0;
     if(stopped)return;
     routeHint=route||'';
     // USB mantém uma consulta longa no computador; reduz apenas o intervalo entre elas.
     delay=document.hidden?1500:routeHint==='USB'?100:ticketScreen.current?450:850;
     const connection=route==='USB'?'USB conectado':'Conectada pela rede';
     setConnected(true);setMessage(job?connection:connection+' · aguardando fichas');
     if(!job){if(reset)localStorage.removeItem(journal);return}
     setBusy(true);
     record={...record,id:job.id,stage:'printing',name:job.name};
     localStorage.setItem(journal,JSON.stringify(record));
     try{
      const printStart=performance.now();
      await withPrinter(()=>printMemberMealTickets(SunmiWoyou,job));
      record.printMs=Math.round(performance.now()-printStart);
      const manual=manualConfirmation.current;
      if(manual&&!window.confirm('As duas fichas de '+job.name+' saíram legíveis?')){
       throw Error('Operador não confirmou as duas fichas.');
      }
      record.status='printed';
      record.detail=manual?'Saída confirmada pelo operador.':'Duas fichas enviadas à impressora. Confira o papel.';
     }catch(e){record.status='failed';record.detail=e.message||'Confira o papel.'}
    }else if(record.stage==='printing'){
     record.status='failed';record.detail='Aplicativo interrompido. Confira as fichas antes de reimprimir.';
    }
    record.stage='finish';localStorage.setItem(journal,JSON.stringify(record));
    await send({action:'finish',id:record.id,request:record.request,status:record.status,detail:record.detail});
    localStorage.removeItem(journal);delay=0;failures=0;
    if(!stopped)setLastResult(record.name+' · '+(record.status==='printed'?(record.detail||'Duas fichas enviadas.')+(Number.isFinite(record.printMs)?' · '+(record.printMs/1000).toFixed(2)+' s na impressora':''):(record.detail||'Confira o papel.')));
   }catch(e){delay=Math.min(6500,1250*2**Math.min(failures++,3));if(!stopped){setConnected(false);setMessage(e.message||'Aguardando conexão')}}
   finally{if(!stopped){setBusy(false);timer=setTimeout(poll,delay)}}
  }
  timer=setTimeout(poll,0);return ()=>{stopped=true;clearTimeout(timer);transport.keepAwake({enabled:false}).catch(()=>{})};
 },[code]);
 if(!visible)return null;
 return <main className="meal-screen">
  <header className="meal-header"><Button small variant="ghost" disabled={busy} onClick={voltar}>← Voltar</Button><div><small>TESOURARIA</small><h1>Fichas dos sócios</h1></div></header>
  <section className="meal-card meal-connection">
   <div className="meal-overline">CONEXÃO</div>
   <div className="meal-status" role="status"><span className={connected?"meal-dot connected":"meal-dot"}/><strong>{busy?"Imprimindo fichas":connected?"Sunmi conectada":"Aguardando conexão"}</strong></div>
   <p>{message}</p>
   <div className="meal-divider"/>
   {needsPairing?<p><b>Vínculo necessário</b></p>:<Button small variant="default" aria-expanded={showCode} onClick={()=>setShowCode(v=>!v)}>{showCode?"Ocultar código":"Mostrar código de vínculo"}</Button>}
   {(needsPairing||showCode)&&<div className="meal-code"><small>Informe na aba Sócios da tesouraria</small><strong>{code.match(/.{4}/g).join(" ")}</strong></div>}
  </section>
  <section className="meal-card"><div className="meal-overline">ÚLTIMA IMPRESSÃO</div><p className="meal-last" role="status">{lastResult||"Nenhum pedido nesta sessão."}</p></section>
  <section className="meal-card"><div className="meal-overline">PREFERÊNCIAS</div><label className="meal-check"><input type="checkbox" disabled={busy} checked={manual} onChange={e=>{setManual(e.target.checked);localStorage.setItem(chaveDaConta('pdv-fichas-manual'),e.target.checked?"sim":"não")}}/><span><b>Confirmar saída do papel</b><small>Quando esta tela estiver aberta, confirme as duas fichas manualmente.</small></span></label></section>
  <p className="meal-hint">A recepção de fichas continua em qualquer aba enquanto o PDV estiver aberto. O cabo USB pode ser usado como transporte quando o computador estiver conectado.</p>
  <Button variant="primary" disabled={busy} onClick={voltar}>Voltar ao PDV</Button>
 </main>;
}
