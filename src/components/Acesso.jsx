import React,{useState} from 'react';
import {painelPDV} from '../../hub/conexao.js';
import {salvarSessao} from '../services/conta.js';

export default function Acesso(){
  const [cadastro,alternar]=useState(false);
  const [ocupado,aguardar]=useState(false);
  const [erro,avisar]=useState('');
  async function enviar(e){
    e.preventDefault();
    if(ocupado)return;
    const campos=new FormData(e.currentTarget);
    const dados={email:campos.get('email'),senha:campos.get('senha')};
    if(cadastro)Object.assign(dados,{nome:campos.get('nome'),confirmacao:campos.get('confirmacao')});
    if(cadastro&&dados.senha!==dados.confirmacao){avisar('As senhas precisam ser iguais.');return}
    if(navigator.onLine===false){avisar('Conecte a maquininha à internet para acessar a conta.');return}
    aguardar(true);avisar('');
    try{salvarSessao(await painelPDV(cadastro?'cadastrar':'entrar',dados))}
    catch(err){avisar(err.message)}finally{aguardar(false)}
  }
  return <main className="acesso-pdv"><form key={String(cadastro)} onSubmit={enviar} className="acesso-form">
    <small>Copa Saturno PDV</small><h1>{cadastro?'Criar conta':'Entrar na conta'}</h1>
    {cadastro&&<label>Como prefere ser chamado? (opcional)<input name="nome" maxLength={80} autoComplete="given-name"/></label>}
    <label>E-mail<input type="email" name="email" maxLength={254} autoCapitalize="none" autoComplete="username" required/></label>
    <label>Senha<input name="senha" type="password" minLength={cadastro?8:1} maxLength={256} autoComplete={cadastro?'new-password':'current-password'} required/></label>
    {cadastro&&<label>Confirme a senha<input name="confirmacao" type="password" autoComplete="new-password" minLength={8} maxLength={256} required/></label>}
    {erro&&<p role="alert">{erro}</p>}
    <button className="btn primary" disabled={ocupado}>{ocupado?'Aguarde…':cadastro?'Cadastrar e entrar':'Entrar'}</button>
    <button className="btn" type="button" disabled={ocupado} onClick={()=>{alternar(!cadastro);avisar('')}}>{cadastro?'Já tenho conta':'Criar conta'}</button>
  </form></main>;
}
