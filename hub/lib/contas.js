import {createHash, randomBytes} from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');
export function falha(status, message) { return Object.assign(new Error(message), {status}); }

export async function limitar(db, namespace, value, max) {
  const {rows:[bucket]}=await db.query(`
    insert into pdv_privado.tentativas as t(chave,quantidade,ate) values($1,1,now()+interval '1 minute')
    on conflict(chave) do update set quantidade=case when t.ate<=now() then 1 else t.quantidade+1 end,
    ate=case when t.ate<=now() then excluded.ate else t.ate end returning quantidade`,[hash(namespace+':'+value)]);
  if(bucket.quantidade===1)await db.query('delete from pdv_privado.tentativas where ate<now()');
  if(bucket.quantidade>max) throw falha(429,'Muitas tentativas. Tente novamente em um minuto.');
}

export async function autenticar(db,acao,d) {
  const email=typeof d.email==='string'?d.email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254) throw falha(400,'Informe um e-mail válido.');
  if(typeof d.senha!=='string'||!d.senha||d.senha.length>256) throw falha(400,'Confira a senha.');
  const senha=hash(d.senha);
  let row;
  if(acao==='cadastrar'){
    if(d.senha.length<8||d.senha!==d.confirmacao) throw falha(400,'Use pelo menos 8 caracteres e repita a mesma senha.');
    const nome=String(d.nome||'').trim().slice(0,80);
    if(typeof d.ativacao==='string'&&/^[a-f0-9]{64}$/.test(d.ativacao)){
      ({rows:[row]}=await db.query(`update pdv_privado.contas set senha=extensions.crypt($2,extensions.gen_salt('bf',12)),
        nome=coalesce(nullif($3,''),nome),ativacao=null,ativacao_ate=null
        where email=$1 and senha is null and ativacao=$4 and ativacao_ate>now() returning id,email,nome,administrador`,
      [email,senha,nome,hash(d.ativacao)]));
    }else{
      ({rows:[row]}=await db.query(`insert into pdv_privado.contas(email,senha,nome)
        values($1,extensions.crypt($2,extensions.gen_salt('bf',12)),$3)
        on conflict(email) do nothing returning id,email,nome,administrador`,[email,senha,nome]));
    }
    if(!row) throw falha(409,'Esse e-mail já está reservado ou cadastrado. Entre com a sua conta.');
  }else{
    ({rows:[row]}=await db.query(`select id,email,nome,administrador from pdv_privado.contas
      where email=$1 and senha=extensions.crypt($2,senha)`,[email,senha]));
    if(!row) throw falha(401,'E-mail ou senha incorretos.');
  }
  await db.query('delete from pdv_privado.sessoes where expira<=now()');
  const sessao=randomBytes(32).toString('hex');
  const terminal=d.cliente==='sunmi';
  const recibo=hash(sessao);
  await db.query(`insert into pdv_privado.sessoes (hash,conta,expira)
    values($1,$2,case when $3::boolean then 'infinity'::timestamptz else now()+interval '180 days' end)`,
    [recibo,row.id,terminal]);
  return terminal?{sessao,conta:row,reciboSaida:recibo}:{sessao,conta:row};
}

export async function identificar(db,token,terminal=false){
  if(!/^[a-f0-9]{64}$/.test(token)) throw falha(401,'Entre com seu e-mail e senha.');
  const {rows:[row]}=await db.query(`select c.id,c.administrador from pdv_privado.sessoes s
    join pdv_privado.contas c on c.id=s.conta where s.hash=$1 and s.expira>now()`,[hash(token)]);
  if(!row) throw falha(401,'Entre novamente com seu e-mail e senha.');
  await db.query("select set_config('pdv.conta',$1,true)",[row.id]);
  // Upgrade an active session from an earlier APK when it next connects.
  if(terminal){
    await db.query("update pdv_privado.sessoes set expira='infinity' where hash=$1 and isfinite(expira)",[hash(token)]);
  }else{
    await db.query(`update pdv_privado.sessoes set expira=now()+interval '180 days'
      where hash=$1 and expira<now()+interval '179 days'`,[hash(token)]);
  }
  return row;
}
