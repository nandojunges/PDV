import React,{useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {SunmiWoyou,withPrinter} from '../utils/sunmiPrinter';

import {printMemberMealTickets} from '../print/memberMealTickets';

const transport=registerPlugin('MealTransport');
const journal='pdv-fichas-tentativa',deviceKey='pdv-fichas-codigo';
function randomHex(length){
 return Array.from(crypto.getRandomValues(new Uint8Array(length)),v=>v.toString(16).padStart(2,'0')).join('');
}
function getCode(){
 const saved=localStorage.getItem(deviceKey);
 if(saved)return saved;
 const code=randomHex(12);localStorage.setItem(deviceKey,code);return code;
}
export default function Fichas({visible,voltar}){
 const [manual,setManual]=useState(()=>localStorage.getItem('pdv-fichas-manual')==='sim');
 const [code]=useState(getCode),[message,setMessage]=useState('Conectando à tesouraria…'),[busy,setBusy]=useState(false);
 const [lastResult,setLastResult]=useState('');
 const [showCode,setShowCode]=useState(false),[needsPairing,setNeedsPairing]=useState(false);
 const manualConfirmation=useRef(false);
 const ticketScreen=useRef(visible);
 useEffect(()=>{ticketScreen.current=visible},[visible]);
 useEffect(()=>{manualConfirmation.current=visible&&manual},[visible,manual]);
 useEffect(()=>{
  if(Capacitor.getPlatform()!=='android'){setMessage('Abra esta tela no aplicativo Android da Sunmi.');return}
  let stopped=false,timer,askedUsb=false,approveUsb=false;
  transport.keepAwake({enabled:true}).catch(()=>{});
  const send=async payload=>{
   let reply;
   try{reply=await transport.request({payload:{...payload,code,approveUsb}})}
   catch{throw Error('Sunmi desconectada da tesouraria. Confira o Wi-Fi da máquina ou o cabo USB.')}
   if(reply.usbPair&&!askedUsb&&!stopped){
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
   let delay=document.hidden?3500:ticketScreen.current?800:1800;
   try{
    let record=JSON.parse(localStorage.getItem(journal)||'null');
    if(!record){
     record={request:randomHex(18),stage:'claim'};
     localStorage.setItem(journal,JSON.stringify(record));
    }
    if(record.stage==='claim'){
     const {job,reset,transport:route}=await send({action:'claim',request:record.request,supportsYear:true});
     if(stopped)return;
     const connection=route==='USB'?'USB conectado':'Conectada pela rede';
     setMessage(job?connection:connection+' · aguardando fichas');
     if(!job){if(reset)localStorage.removeItem(journal);return}
     setBusy(true);
     record={...record,id:job.id,stage:'printing',name:job.name};
     localStorage.setItem(journal,JSON.stringify(record));
     try{
      await withPrinter(()=>printMemberMealTickets(SunmiWoyou,job));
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
    localStorage.removeItem(journal);delay=100;
    if(!stopped)setLastResult(record.name+' · '+(record.status==='printed'?(record.detail||'Duas fichas enviadas.'):(record.detail||'Confira o papel.')));
   }catch(e){delay=6500;if(!stopped)setMessage(e.message||'Aguardando conexão')}
   finally{if(!stopped){setBusy(false);timer=setTimeout(poll,delay)}}
  }
  timer=setTimeout(poll,0);return ()=>{stopped=true;clearTimeout(timer);transport.keepAwake({enabled:false}).catch(()=>{})};
 },[code]);
 if(!visible)return null;
 return <main className="appMain"><h2>Fichas de almoço dos sócios</h2>
  <p role="status">{busy?'Imprimindo…':message}</p>
  {!needsPairing&&<button type="button" aria-expanded={showCode} onClick={()=>setShowCode(!showCode)}>{showCode?'Ocultar código':'Mostrar código de vínculo'}</button>}
  {(needsPairing||showCode)&&<div><p>Em Sócios, use este código para vincular a Sunmi.</p>
   <strong style={{fontFamily:'monospace'}}>{code.match(/.{4}/g).join(' ')}</strong></div>}
  {lastResult&&<p role="status">Último pedido: {lastResult}</p>}
  <label><input type="checkbox" disabled={busy} checked={manual} onChange={e=>{
   setManual(e.target.checked);localStorage.setItem('pdv-fichas-manual',e.target.checked?'sim':'não');
  }}/> Confirmar o papel manualmente enquanto esta tela estiver aberta</label>
  <p>Após vincular, você pode voltar ao PDV. A impressora recebe fichas em qualquer aba enquanto o aplicativo estiver aberto.</p><button disabled={busy} onClick={voltar}>Voltar aos ajustes</button></main>;
}
