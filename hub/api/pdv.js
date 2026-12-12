import { createHmac, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import pg from 'pg';

const certificado = 'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt';
let conexao;
async function abrirPool() {
  const resposta = await fetch(certificado, {signal: AbortSignal.timeout(5000)});
  if (!resposta.ok) throw new Error('Certificado indisponível');
  const ca = await resposta.text();
  return new pg.Pool({ connectionString: process.env.PDV_DATABASE_URL,
    ssl: { ca, rejectUnauthorized:true }, max:2, connectionTimeoutMillis:6500, idleTimeoutMillis:15000 });
}
function banco() {
  if (!conexao) conexao = abrirPool().catch(e=>{conexao=null;throw e;});
  return conexao;
}
const origens = new Set(['https://copa-saturno-pdv.rifelatch.chatgpt.site','https://pdv-copa-sao-lourenco.vercel.app','http://localhost','https://localhost','capacitor://localhost']);
const tentativas=new Map();
const digest=x=>createHash('sha256').update(x).digest();
function assinar(id){
 return createHmac('sha256',process.env.COPA_ADMIN).update(id).update(digest(process.env.COPA_PALAVRA)).digest('hex');
}
function acessoAdmin(token){
 if(!process.env.COPA_PALAVRA||!process.env.COPA_ADMIN)return false;
 const [id,fim,mac]=token.split('.');
 return /^([a-f0-9]{32})[.]([0-9]{13})[.]([a-f0-9]{64})$/.test(token)&&+fim>Date.now()&&
   timingSafeEqual(Buffer.from(mac),Buffer.from(assinar(id+'.'+fim)));
}
function entrar(req,res){
 const chave=process.env.COPA_PALAVRA;
 if(!chave||!process.env.COPA_ADMIN)return res.status(503).json({erro:'Acesso indisponível.'});
 const ip=req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'local';
 const now=Date.now();
 for(const [end,t] of tentativas)if(t.ate<=now)tentativas.delete(end);
 const t=tentativas.get(ip)||{q:0,ate:now+60000};
 if(t.q>=6)return res.status(429).json({erro:'Aguarde um minuto para tentar novamente.'});
 const valor=req.body.dados?.palavra;
 if(typeof valor!=='string'||!timingSafeEqual(digest(chave),digest(valor))){
   t.q++;tentativas.set(ip,t);
   return res.status(401).json({erro:'Palavra-chave incorreta.'});
 }
 tentativas.delete(ip);
 const id=randomBytes(16).toString('hex')+'.'+(now+30*86400000);
 return res.json({sessao:id+'.'+assinar(id)});
}
// The database role can read event products but cannot modify them.
// Reserve a non-token key for event settings, excluded from terminal reports.
const settings='catalogo-v2';
async function catalogo(db,id){
  const {rows:[e]}=await db.query(`select e.nome,e.publicado,e.produtos,r.resumo
    from public.pdv_eventos e left join pdv_privado.relatorios r on r.evento=e.id and r.hash=$2 where e.id=$1`,[id,settings]);
  if(!e)throw Object.assign(Error(),{code:'P0001'});
  return {nome:e.nome,publicado:e.publicado,produtos:e.resumo?.produtos??e.produtos,rev:e.resumo?.rev||0};
}
function validar(produtos){
  if(!Array.isArray(produtos)||!produtos.length||produtos.length>250||produtos.some(p=>
    !p?.nome?.trim()||p.nome.length>100||!(p.preco>0)||!Number.isFinite(p.preco)||
    (p.comboQtd!=null&&(!Number.isInteger(p.comboQtd)||p.comboQtd<2))||
    (p.estoque!=null&&(!Number.isSafeInteger(p.estoque)||p.estoque<0))))throw Object.assign(Error(),{code:'P0001'});
}
async function enviar(pool,token,d){
  const db=await pool.connect();
  try{
    await db.query('begin');
    const hash=createHash('sha256').update(token).digest('hex');
    // A general history import never grants access to an event with a PIN.
    if(d.evento){
      const permit=await db.query(`select 1 from public.pdv_eventos e
        where id=$1 and (pin_hash='' or exists(
          select 1 from pdv_privado.vinculos v where v.evento=e.id and v.hash=$2))`,[d.evento,hash]);
      if(!permit.rowCount)throw Object.assign(Error(),{code:'42501'});
    }else{
      const conflict=await db.query(`select 1 from public.pdv_eventos where nome=trim($1) and data_evento=$2 and pin_hash<>''`,[d.nome,d.data]);
      if(conflict.rowCount)throw Object.assign(Error(),{code:'42501'});
    }
    const {extrato=[],...resumo}=d.resumo;
    if(!Array.isArray(extrato))throw Object.assign(Error(),{code:'P0001'});
    const {rows:[{id}]}=await db.query('select pdv_privado.pdv_sincronizar($1,$2,$3,$4,$5,$6,$7) as id',
      [token,d.evento,d.nome,d.data,d.maquina,d.versao,resumo]);
    await db.query(`update pdv_privado.relatorios set resumo=jsonb_set(resumo,'{extrato}',$4::jsonb)
      where evento=$1 and hash=$2 and versao=$3 and resumo->>'estado'=$5`,[id,hash,d.versao,JSON.stringify(extrato),resumo.estado]);
    const cat=d.v2&&d.evento?await catalogo(db,id):null;
    await db.query('commit');
    return d.v2?{id,catalogo:cat}:id;
  }catch(e){await db.query('rollback');throw e}finally{db.release()}
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control','private, no-store');
  const origem = req.headers.origin;
  if (origens.has(origem)) {
    res.setHeader('Access-Control-Allow-Origin',origem);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if(req.method==='GET'){
    try{
      const db=await banco();
      await db.query("select pdv_privado.pdv_admin('eventos','{}')");
      await db.query("select hash,resumo from pdv_privado.relatorios limit 0");
      if(!process.env.COPA_PALAVRA||process.env.COPA_ADMIN?.length!==64)throw Error();
      return res.json({ok:true});
    }catch{return res.status(503).json({ok:false})}
  }
  if (req.method !== 'POST') return res.status(405).end();
  const token = (req.headers.authorization || '').replace(/^Bearer /,'');
  if (req.body?.acao==='lista') {try{const db=await banco();return res.json((await db.query('select id,nome,data_evento::text from public.pdv_eventos where publicado order by data_evento desc,nome')).rows)}catch{return res.status(503).json({erro:'Eventos indisponíveis.'})}}
  const {acao,dados={}}=req.body||{};
  if(acao==='entrar')return entrar(req,res);
  if(['conectar','enviar'].includes(acao)){
    if(!/^[a-f0-9]{64}$/.test(token))return res.status(403).json({erro:'Acesso não reconhecido.'});
  }else if(!acessoAdmin(token))return res.status(401).json({erro:'Informe a palavra-chave.'});
  try {
    const pool=await banco();
    let consulta;
    if (acao === 'conectar') {
      if(dados.evento && (dados.codigo || !/^[0-9]{8}$/.test(String(dados.pin||''))))return res.json(false);
      consulta = await pool.query('select pdv_privado.pdv_vincular($1,$2,$3,$4) as resultado',[token,dados.codigo || null,dados.evento || null,dados.pin || null]);
      if(dados.v2 && dados.evento && consulta.rows[0].resultado)return res.json(await catalogo(pool,dados.evento));
    } else if (acao === 'enviar') {
      return res.json(await enviar(pool,token,dados));
    } else if(acao==='painel'){
      const eventos=(await pool.query("select pdv_privado.pdv_admin('eventos','{}') as lista")).rows[0].lista;
      const id=eventos.find(e=>e.id===dados.id)?.id??eventos.find(e=>e.publicado)?.id??eventos[0]?.id;
      if(!id)return res.json({eventos,linhas:[]});
      const cat=await catalogo(pool,id);
      const {rows:linhas}=await pool.query(`select left(hash,8) as codigo,nome,visto,resumo,
       resumo->>'estado'='aberto' and visto>now()-interval '65 seconds' as online
       from pdv_privado.relatorios where evento=$1 and hash<>$2 order by nome,hash`,[id,settings]);
      return res.json({eventos,id,cat,linhas});
    } else if(acao==='editar'){
      validar(dados.produtos);
      await pool.query('insert into pdv_privado.maquinas(hash) values($1) on conflict do nothing',[settings]);
      const result=await pool.query(`insert into pdv_privado.relatorios as r(evento,hash,nome,versao,resumo)
        select $1,$2,'Catálogo',$3::bigint+1,$4::jsonb where exists(select 1 from public.pdv_eventos where id=$1 and publicado)
        on conflict(evento,hash) do update set versao=excluded.versao,resumo=excluded.resumo,visto=now() where r.versao=$3`,
        [dados.id,settings,dados.rev,{rev:dados.rev+1,produtos:dados.produtos,estado:'config',bruto:0,reembolso:0}]);
      if(!result.rowCount)return res.status(409).json({erro:'O evento mudou. Atualize o painel e tente de novo.'});
      return res.json(true);
    } else {
      if(acao==='publicar')validar(dados.produtos);
      consulta = await pool.query('select pdv_privado.pdv_admin($1,$2) as resultado',[acao,dados]);
    }
    return res.json(consulta.rows[0].resultado);
  } catch (err) {
    console.error('PDV',String(acao).slice(0,30),err.code || err.name);
    if (err.code==='23505') return res.status(409).json({erro:'Já existe um evento com esse nome nessa data.'});
    if (err.code==='42501') return res.status(403).json({erro:'Acesso não autorizado.'});
    if (err.code==='P0001'||String(err.code).startsWith('22')||String(err.code).startsWith('23')) return res.status(400).json({erro:'Confira os dados enviados.'});
    return res.status(503).json({erro:'O banco não respondeu. Tente novamente.'});
  }
}
