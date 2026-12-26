import {autenticar, identificar, limitar, hash, falha} from '../lib/contas.js';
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
function validar(produtos){
  if(!Array.isArray(produtos)||!produtos.length||produtos.length>250||produtos.some(p=>
    !p?.nome?.trim()||p.nome.length>100||!(p.preco>0)||!Number.isFinite(p.preco)||
    (p.comboQtd!=null&&(!Number.isInteger(p.comboQtd)||p.comboQtd<2))||
    (p.estoque!=null&&(!Number.isSafeInteger(p.estoque)||p.estoque<0))))throw Object.assign(Error(),{code:'P0001'});
}
async function evento(db,id){
  const {rows:[row]}=await db.query('select id,nome,publicado,produtos,revisao as rev from public.pdv_eventos where id=$1',[id]);
  if(!row) throw falha(404,'Evento indisponível nesta conta.');
  return row;
}

async function eventos(db,acao,d,conta){
  if(acao==='lista'||acao==='painel'){
    const {rows}=await db.query(`select id,nome,data_evento::text,publicado from public.pdv_eventos
      where pin_hash<>'' and ($1::boolean=false or publicado) order by data_evento desc,nome`,[acao==='lista']);
    if(acao==='lista') return rows;
    let id=d.id;
    if(id && !rows.some(e=>e.id===id)){
      // An already-open panel may still have an imported event selected.
      const old=await db.query("select id from public.pdv_eventos where id=$1 and pin_hash=''",[id]);
      if(!old.rowCount)throw falha(404,'Evento indisponível nesta conta.');
      id=null;
    }
    id=id||rows.find(e=>e.publicado)?.id||rows[0]?.id;
    if(!id)return {eventos:rows,linhas:[]};
    const cat=await evento(db,id);
    const {rows:linhas}=await db.query(`select left(hash,8) as codigo,nome,visto,resumo,
      resumo->>'estado'='aberto' and visto>now()-interval '65 seconds' as online
      from pdv_privado.relatorios where evento=$1 and hash<>'catalogo-v2' order by nome,hash`,[id]);
    return {eventos:rows,id,cat,linhas};
  }
  if(acao==='publicar'){
    validar(d.produtos);
    if(!/^[0-9]{8}$/.test(d.pin||''))throw falha(400,'Informe os 8 dígitos da senha do evento.');
    const {rows:[e]}=await db.query(`insert into public.pdv_eventos(conta_id,nome,data_evento,publicado,produtos,pin_hash)
      values($1,trim($2),$3,true,$4,extensions.crypt($5,extensions.gen_salt('bf'))) returning id`,
      [conta.id,d.nome,d.data,JSON.stringify(d.produtos),d.pin]);
    return e.id;
  }
  if(acao==='editar'){
    validar(d.produtos);
    const result=await db.query(`update public.pdv_eventos set produtos=$3,revisao=revisao+1
      where id=$1 and revisao=$2 and publicado`,[d.id,d.rev,JSON.stringify(d.produtos)]);
    if(!result.rowCount)throw falha(409,'O evento está indisponível ou mudou. Atualize o painel.');
    return true;
  }
  if(acao==='arquivar'){
    const result=await db.query('update public.pdv_eventos set publicado=false where id=$1',[d.id]);
    if(!result.rowCount)throw falha(404,'Evento indisponível nesta conta.');
    return true;
  }
  if(!['conectar','enviar'].includes(acao))throw falha(400,'Operação desconhecida.');
  if(!/^[a-f0-9]{64}$/.test(d.terminal||''))throw falha(400,'Identificação da maquininha inválida.');
  // Existing administrator terminals retain the hash already present in their reports.
  const maquina=hash(conta.administrador?d.terminal:conta.id+':'+d.terminal);
  if(acao==='conectar'){
    if(!d.evento||!/^\d{8}$/.test(d.pin||''))return false;
    await db.query('insert into pdv_privado.maquinas(hash,conta_id) values($1,$2) on conflict do nothing',[maquina,conta.id]);
    const {rowCount}=await db.query(`insert into pdv_privado.vinculos(hash,evento)
      select $1,id from public.pdv_eventos where id=$2 and publicado and pin_hash<>'' and pin_hash=extensions.crypt($3,pin_hash)
      on conflict(hash,evento) do update set hash=excluded.hash`,[maquina,d.evento,d.pin]);
    return rowCount?evento(db,d.evento):false;
  }
  const r=d.resumo;
  if(!r||!['aberto','fechado'].includes(r.estado)||!Array.isArray(r.itens)||!Array.isArray(r.extrato)||
    ![r.bruto,r.reembolso].every(v=>Number.isSafeInteger(v)&&v>=0)||!Number.isSafeInteger(d.versao)||d.versao<1)
    throw falha(400,'Resumo da maquininha inválido.');
  const id=d.evento;
  // Older APKs retry closed reports unless the server acknowledges them.
  if(!id)return {id:null,catalogo:null};
  const {rows:[destino]}=await db.query(`select pin_hash='' as importado,
    exists(select 1 from pdv_privado.vinculos v where v.evento=e.id and v.hash=$2) as vinculado
    from public.pdv_eventos e where id=$1`,[id,maquina]);
  if(destino?.importado)return {id:null,catalogo:null};
  if(!destino?.vinculado)throw falha(403,'Conecte esta maquininha ao evento.');
  await db.query(`insert into pdv_privado.relatorios as r(evento,hash,versao,nome,resumo) values($1,$2,$3,left($4,48),$5)
    on conflict(evento,hash) do update set versao=excluded.versao,nome=excluded.nome,resumo=excluded.resumo,visto=now()
    where excluded.versao>=r.versao and not(r.resumo->>'estado'='fechado' and excluded.resumo->>'estado'='aberto')`,
    [id,maquina,d.versao,d.maquina,r]);
  return {id,catalogo:await evento(db,id)};
}

// Only the reserved administrator with a valid panel session can operate support.
// Terminal sessions are perpetual and must never receive this capability.
async function permiteSuporte(db,conta,token){
  if(conta.administrador!==true)return false;
  const result=await db.query(`select 1 from pdv_privado.contas c
    join pdv_privado.sessoes s on s.conta=c.id
    where c.id=$1 and c.email=$2 and c.administrador and s.hash=$3
    and isfinite(s.expira) and s.expira>now()`,[conta.id,'ferjunges@outlook.com',hash(token)]);
  return result.rowCount===1;
}

async function suporte(db,ator,token,d){
  if(!await permiteSuporte(db,ator,token))throw falha(403,'Suporte restrito ao administrador do painel.');
  if(d.operacao==='contas'){
    const {rows}=await db.query(`select id,nome,email from pdv_privado.contas
      where id<>$1 and senha is not null and not administrador order by lower(nome),email`,[ator.id]);
    return rows;
  }
  if(!['painel','publicar','editar','arquivar'].includes(d.operacao)||
     typeof d.destino!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.destino)||
     !d.parametros||typeof d.parametros!=='object'||Array.isArray(d.parametros))
    throw falha(400,'Operação de suporte inválida.');
  const {rows:[destino]}=await db.query(`select id from pdv_privado.contas
    where id=$1 and id<>$2 and senha is not null and not administrador`,[d.destino,ator.id]);
  if(!destino)throw falha(404,'Conta indisponível para suporte.');
  // Same ownership policies as the account's own panel. SET LOCAL expires at commit/rollback.
  await db.query("select set_config('pdv.conta',$1,true)",[destino.id]);
  const result=await eventos(db,d.operacao,d.parametros,destino);
  if(d.operacao==='painel')result.destino=destino.id;
  return result;
}

export async function processar(pool,acao,d,token,ip){
  const login=['entrar','cadastrar'].includes(acao);
  const saidaPendente=acao==='sair' && !token && /^[a-f0-9]{64}$/.test(d.reciboSaida||'');
  if(!login&&!saidaPendente&&!/^[a-f0-9]{64}$/.test(token))throw falha(401,'Entre com seu e-mail e senha.');
  const db=await pool.connect();
  try{
    if(login){
      await limitar(db,'ip',ip,90);
      await limitar(db,'login',String(d.email||'').trim().toLowerCase(),15);
    }
    if(acao==='conectar')await limitar(db,'evento',token,30);
    await db.query('begin');
    let out,auditoria;
    if(login)out=await autenticar(db,acao,d);
    else if(saidaPendente){
      // This receipt only revokes one session. It cannot authorize a PDV request.
      await db.query('delete from pdv_privado.sessoes where hash=$1',[d.reciboSaida]);
      out=true;
    }else {
      const conta=await identificar(db,token,d.cliente==='sunmi');
      if(acao==='sair'){
        await db.query('delete from pdv_privado.sessoes where hash=$1',[hash(token)]);
        out=true;
      }else if(acao==='suporte'){
        out=await suporte(db,conta,token,d);
        auditoria={ator:conta.id,destino:d.operacao==='contas'?null:d.destino,operacao:d.operacao,
          evento:d.operacao==='publicar'?out:d.operacao==='painel'?out.id:d.operacao==='contas'?null:d.parametros.id};
      }else{
        out=await eventos(db,acao,d,conta);
        if(acao==='painel'&&conta.administrador)out.suporteDisponivel=await permiteSuporte(db,conta,token);
      }
    }
    await db.query('commit');
    if(auditoria)console.info('PDV suporte',JSON.stringify(auditoria));
    return out;
  }catch(e){await db.query('rollback');throw e}finally{db.release()}
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(origens.has(req.headers.origin)){
    res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  }
  if(req.method==='OPTIONS')return res.status(204).end();
  if(req.method!=='POST')return res.status(405).end();
  const {acao,dados={}}=req.body||{};
  try{
    const result=await processar(await banco(),acao,dados,(req.headers.authorization||'').replace(/^Bearer /,''),req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'local');
    return res.json(result);
  }catch(e){
    if(e.status)return res.status(e.status).json({erro:e.message});
    if(e.code==='23505')return res.status(409).json({erro:'Já existe um evento com esse nome nessa data.'});
    if(e.code==='42501')return res.status(403).json({erro:'Acesso não autorizado.'});
    if(e.code==='P0001'||/^2[23]/.test(e.code||''))return res.status(400).json({erro:'Confira os dados enviados.'});
    console.error('PDV',String(acao).slice(0,24),e.code||e.name);
    return res.status(503).json({erro:'Serviço da Copa indisponível. Tente novamente.'});
  }
}
