import { createHash, timingSafeEqual } from 'node:crypto';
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
const origens = new Set(['https://pdv-copa-sao-lourenco.vercel.app','http://localhost','https://localhost','capacitor://localhost']);
function acessoAdmin(token) {
  const esperado = Buffer.from(process.env.PDV_ADMIN_DIGEST || '', 'hex');
  return esperado.length === 32 && timingSafeEqual(esperado, createHash('sha256').update(token).digest());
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
  if (req.method !== 'POST') return res.status(405).end();
  const token = (req.headers.authorization || '').replace(/^Bearer /,'');
  if (!/^[a-f0-9]{64}$/.test(token)) return res.status(403).json({ erro:'Acesso não reconhecido.' });
  const { acao, dados = {} } = req.body || {};
  if (!['conectar','enviar'].includes(acao) && !acessoAdmin(token))
    return res.status(403).json({erro:'Abra o link pessoal de administração.'});
  try {
    const pool=await banco();
    let consulta;
    if (acao === 'conectar') {
      consulta = await pool.query('select pdv_privado.pdv_vincular($1,$2,$3,$4) as resultado',[token,dados.codigo || null,dados.evento || null,dados.pin || null]);
    } else if (acao === 'enviar') {
      consulta = await pool.query('select pdv_privado.pdv_sincronizar($1,$2,$3,$4,$5,$6,$7) as resultado',
        [token,dados.evento,dados.nome,dados.data,dados.maquina,dados.versao,dados.resumo]);
    } else {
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
