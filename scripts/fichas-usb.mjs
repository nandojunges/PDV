// Ponte USB para a Sunmi. O TLS segue da maquininha até o domínio da tesouraria.
import http from 'node:http';
import net from 'node:net';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const domain='tesouraria-diretoria.vercel.app',port=18742;
const sdkPaths=[process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT];
if(process.env.LOCALAPPDATA)sdkPaths.push(join(process.env.LOCALAPPDATA,'Android','Sdk'));
const executable=process.platform==='win32'?'adb.exe':'adb';
const adb=process.env.ADB_PATH||sdkPaths.filter(Boolean).map(root=>join(root,'platform-tools',executable)).find(file=>existsSync(file))||'adb';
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
server.listen(port,'127.0.0.1',async()=>{
 console.log('Conecte uma Sunmi por USB e autorize este computador. Ctrl+C encerra a ponte.');
 let message='';
 while(server.listening){
  let next;
  try{await run(adb,['-d','reverse','tcp:'+port,'tcp:'+port],{timeout:3500});next='USB pronto. Mantenha o PDV aberto na Sunmi.'}
  catch(e){next=e.code==='ENOENT'?'Instale o Android SDK Platform-Tools e adicione adb ao PATH.':'Aguardando uma Sunmi com depuração USB autorizada.'}
  if(message!==next){message=next;console.log(message)}
  await new Promise(resolve=>setTimeout(resolve,4000));
 }
});
