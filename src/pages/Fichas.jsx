import React,{useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {SunmiWoyou,withPrinter} from '../utils/sunmiPrinter';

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
function ticket(job,number){
 return ['FICHA DE ALMOÇO',job.eventName,job.name,job.spouse?'Cônjuge: '+job.spouse:'',number+' de 2 · Anuidade '+job.year].filter(Boolean).join('\n');
}
function deadline(action,ms){
 let timer;
 return Promise.race([action,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Sem confirmação da impressora. Confira as duas fichas.')),ms)})]).finally(()=>clearTimeout(timer));
}

export default function Fichas({visible,voltar}){
 const [manual,setManual]=useState(()=>localStorage.getItem('pdv-fichas-manual')==='sim');
 const [code]=useState(getCode),[message,setMessage]=useState('Aguardando conexão…'),[busy,setBusy]=useState(false);
 const manualConfirmation=useRef(false);
 useEffect(()=>{manualConfirmation.current=visible&&manual},[visible,manual]);
 useEffect(()=>{
  if(Capacitor.getPlatform()!=='android'){setMessage('Abra esta tela no aplicativo Android da Sunmi.');return}
  let stopped=false,timer;
  transport.keepAwake({enabled:true}).catch(()=>{});
  const send=async payload=>{
   const reply=await transport.request({payload:{...payload,code}});
   if(reply.error)throw Error(reply.error);
   return reply;
  };
  async function poll(){
   let delay=3500;
   try{
    let record=JSON.parse(localStorage.getItem(journal)||'null');
    if(!record){
     record={request:randomHex(18),stage:'claim'};
     localStorage.setItem(journal,JSON.stringify(record));
    }
    if(record.stage==='claim'){
     const {job,reset,transport:route}=await send({action:'claim',request:record.request,supportsYear:true});
     if(stopped)return;
     if(!job){if(reset)localStorage.removeItem(journal);setMessage(route+' conectado · aguardando fichas');return}
     setBusy(true);
     record={...record,id:job.id,stage:'printing',name:job.name};
     localStorage.setItem(journal,JSON.stringify(record));
     try{
      await withPrinter(async()=>{
       const connection=await deadline(SunmiWoyou.connect(),5000);
       if(!connection.ok)throw Error('Impressora desconectada');
       const text=ticket(job,1)+'\n\n\n-------------------------------\n'+ticket(job,2)+'\n\n\n';
       if(manualConfirmation.current){
        const result=await deadline(SunmiWoyou.printText({text}),10000);
        if(!result.ok)throw Error(result.error||'Falha ao enviar as fichas');
        if(!window.confirm('As duas fichas de '+job.name+' saíram legíveis?'))throw Error('Operador não confirmou as duas fichas.');
       }else{
        const result=await deadline(SunmiWoyou.printMealPair({text}),30000);
        if(!result.ok)throw Error(result.error||'Confira a saída das fichas.');
       }
      });
      record.status='printed';record.detail='';
     }catch(e){record.status='failed';record.detail=e.message||'Confira o papel.'}
    }else if(record.stage==='printing'){
     record.status='failed';record.detail='Aplicativo interrompido. Confira as fichas antes de reimprimir.';
    }
    record.stage='finish';localStorage.setItem(journal,JSON.stringify(record));
    await send({action:'finish',id:record.id,request:record.request,status:record.status,detail:record.detail});
    localStorage.removeItem(journal);delay=100;
    if(!stopped)setMessage(record.name+' · '+(record.status==='printed'?'duas fichas impressas':record.detail));
   }catch(e){delay=6500;if(!stopped)setMessage(e.message||'Aguardando conexão')}
   finally{if(!stopped){setBusy(false);timer=setTimeout(poll,delay)}}
  }
  timer=setTimeout(poll,0);return ()=>{stopped=true;clearTimeout(timer);transport.keepAwake({enabled:false}).catch(()=>{})};
 },[code]);
 if(!visible)return null;
 return <main className="appMain"><h2>Fichas de almoço</h2><p>Em Sócios, selecione Vincular Sunmi e informe este código.</p>
  <strong style={{fontFamily:'monospace'}}>{code.match(/.{4}/g).join(' ')}</strong>
  <p role="status">{busy?'Imprimindo…':message}</p>
  <label><input type="checkbox" disabled={busy} checked={manual} onChange={e=>{
   setManual(e.target.checked);localStorage.setItem('pdv-fichas-manual',e.target.checked?'sim':'não');
  }}/> Confirmar o papel manualmente enquanto esta tela estiver aberta</label>
  <p>Após vincular, você pode voltar ao PDV. A impressora recebe fichas em qualquer aba enquanto o aplicativo estiver aberto.</p><button disabled={busy} onClick={voltar}>Voltar ao PDV</button></main>;
}
