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

const copa='https://copa-saturno-pdv.rifelatch.chatgpt.site/sunmi';
const direto='https://pdv-copa-sao-lourenco.vercel.app/api/pdv';
let nativo;
export function usarHttpAndroid(http){nativo=http}

export async function listarEventos(){
 const lista=await painelPDV('lista',{},'');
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
    return {status:r.status,body:typeof r.data==='string'&&r.data.startsWith('[')?JSON.parse(r.data):r.data};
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
 const tentativas=nativo?[[copa,true,6500],[copa,false,5000],[direto,true,7500]]:[[copa,false,8500],[direto,false,8500]];
 for(const [url,android,ms] of tentativas){
  if(sinal?.aborted)break;
  try{return await enviar(url,acao,dados,token,sinal,android,ms)}
  catch(e){if(e.status)throw e}
 }
 throw Error('O serviço da Copa não respondeu. Tente atualizar ou use outra rede.');
}
