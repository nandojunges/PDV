import {sessaoAtual} from '../src/services/conta.js';
const copa='https://copa-saturno-pdv.rifelatch.chatgpt.site/sunmi';
const direto='https://pdv-copa-sao-lourenco.vercel.app/api/pdv';
let nativo;
export function usarHttpAndroid(http){nativo=http}

export async function listarEventos(){
 const lista=await painelPDV('lista',{});
 if(!Array.isArray(lista))throw Error('A lista recebida é inválida. Atualize os eventos.');
 return lista;
}

async function enviar(url,acao,dados,token,sinal,android,ms){
 const viaCopa=url===copa;
 const headers={'Content-Type':viaCopa&&!android?'text/plain;charset=UTF-8':'application/json'};
 if(!viaCopa&&token)headers.Authorization='Bearer '+token;
 const data={acao,dados,...(viaCopa&&token?{sessao:token}:{})};
 const abort=new AbortController();
 let timer;
 const stop=()=>abort.abort();
 sinal?.addEventListener('abort',stop);
 try{
  const request=async()=>{
   if(android){
    const r=await nativo.request({url,method:'POST',headers,data,connectTimeout:ms,readTimeout:ms,disableRedirects:true,responseType:'json'});
    return {status:r.status,body:typeof r.data==='string'?JSON.parse(r.data):r.data};
   }
   const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(data),signal:abort.signal,credentials:'omit',redirect:'error'});
   return {status:r.status,body:await r.json()};
  };
  const {status,body}=await Promise.race([request(),new Promise((_,reject)=>{
   timer=setTimeout(()=>{stop();reject(Error('Tempo de resposta excedido.'))},ms);
  })]);
  if(status>=400&&status<500&&body?.erro){
   const erro=Error(body.erro);erro.status=status;throw erro;
  }
  if(status!==200||body==null||typeof body==='string'||(acao==='lista'&&!Array.isArray(body)))throw Error('Resposta inválida do servidor.');
  return body;
 }finally{clearTimeout(timer);sinal?.removeEventListener('abort',stop)}
}

export async function painelPDV(acao,dados,token,sinal){
 const acesso=acao==='entrar'||acao==='cadastrar';
 const saidaPendente=acao==='sair'&&!!dados.reciboSaida;
 if(!acesso&&!saidaPendente&&!sessaoAtual?.sessao)throw Error('Entre na sua conta.');
 dados={...dados,cliente:'sunmi'};
 if(token)dados={...dados,terminal:token};
 token=acesso||saidaPendente?'':sessaoAtual.sessao;
 const tentativas=nativo?[[copa,true,6500],[copa,false,5000],[direto,true,7500]]:[[copa,false,8500],[direto,false,8500]];
 for(const [url,android,ms] of tentativas){
  if(sinal?.aborted)break;
  try{return await enviar(url,acao,dados,token,sinal,android,ms)}
  catch(e){if(e.status)throw e;if(acao==='cadastrar')break}
 }
 throw Error('O serviço da Copa não respondeu. Tente atualizar ou use outra rede.');
}
