// O TLS vai da Sunmi até a tesouraria. A porta local só encaminha esse destino.
import http from 'node:http';
import net from 'node:net';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';

const run=promisify(execFile),port=18742,domain='tesouraria-diretoria.vercel.app';
const sdkPaths=[process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT];
if(process.env.LOCALAPPDATA)sdkPaths.push(join(process.env.LOCALAPPDATA,'Android','Sdk'));
const executable=process.platform==='win32'?'adb.exe':'adb';
const adb=process.env.ADB_PATH||sdkPaths.filter(Boolean).map(root=>join(root,'platform-tools',executable)).find(file=>existsSync(file))||executable;
const installation=process.argv[2];
const active=()=>{
 if(!installation)return true;
 try{return readFileSync(new URL('./ativo.txt',import.meta.url),'utf8')===installation}catch{return false}
};
const device=(...args)=>run(adb,['-d',...args],{windowsHide:true,timeout:4000});
const server=http.createServer((req,res)=>{res.writeHead(405);res.end()});
server.on('connect',(req,client,head)=>{
 if(req.url!==domain+':443'){client.end('HTTP/1.1 403 Forbidden\r\n\r\n');return}
 const remote=net.connect(443,domain,()=>{
  client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  if(head.length)remote.write(head);
  remote.pipe(client);client.pipe(remote);
 });
 remote.on('error',()=>client.destroy());client.on('error',()=>remote.destroy());
 client.on('close',()=>remote.destroy());remote.on('close',()=>client.destroy());
});

function listen(){
 return new Promise((resolve,reject)=>{
  const failed=error=>{server.off('listening',ready);reject(error)};
  const ready=()=>{server.off('error',failed);resolve()};
  server.once('error',failed).once('listening',ready).listen(port,'127.0.0.1');
 });
}
while(active()&&!server.listening){
 try{await listen()}
 catch(e){
  if(e.code!=='EADDRINUSE')throw e;
  if(!installation){console.log('A porta da ponte USB já está em uso.');process.exit(0)}
  await wait(4000);
 }
}
let current='',message='';
while(active()&&server.listening){
 let next;
 try{
  const {stdout}=await device('get-serialno'),serial=stdout.trim();
  if(!serial||serial==='unknown')throw Error('Sem dispositivo');
  if(serial!==current){
   const app=await device('shell','pm','path','com.pdvsaoloureco.app');
   if(!app.stdout.includes('package:'))throw Error('PDV indisponível');
  }
  const mapping='tcp:'+port+' tcp:'+port;
  const needsSetup=serial!==current||!(await device('reverse','--list')).stdout.includes(mapping);
  if(needsSetup){
   await device('reverse','tcp:'+port,'tcp:'+port);
   await device('shell','am','start','-n','com.pdvsaoloureco.app/.MainActivity');
   current=serial;
  }
  next='USB pronto.';
 }catch(e){current='';next=e.code==='ENOENT'?'Android SDK Platform-Tools indisponível.':'Aguardando uma Sunmi autorizada com o PDV instalado.'}
 if(next!==message){message=next;console.log(message)}
 await wait(4000);
}
process.exit(0);
