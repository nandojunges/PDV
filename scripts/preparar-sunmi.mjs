import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
async function sha(file){
 const h=createHash('sha256');
 for await(const data of createReadStream(file))h.update(data);
 return h.digest('hex');
}
import {setTimeout as wait} from 'node:timers/promises';

function run(file,args,options={}){
 return execFileSync(file,args,{stdio:'inherit',windowsHide:true,...options});
}
function powershell(command,env){
 run('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{env:{...process.env,...env}});
}
function mainPaths(){
 if(process.platform!=='win32')throw Error('Abra este assistente no computador Windows.');
 const root=join(process.env.LOCALAPPDATA,'Tesouraria-Sunmi');
 return {root,flag:join(root,'ativo.txt')};
}
const shortcut="$link=Join-Path ([Environment]::GetFolderPath('Startup')) 'Tesouraria - Sunmi USB.lnk'; ";
function disable({flag}){
 powershell("$ErrorActionPreference='Stop'; "+shortcut+"if(Test-Path -LiteralPath $link){Remove-Item -LiteralPath $link}");
 rmSync(flag,{force:true});console.log('USB automático desativado.');
}
async function update(root){
 const sdk=[process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT,join(process.env.LOCALAPPDATA,'Android','Sdk')]
  .find(p=>p&&existsSync(join(p,'platform-tools','adb.exe')));
 if(!sdk)throw Error('Instale Android SDK Platform-Tools pelo Android Studio neste computador.');
 const adb=join(sdk,'platform-tools','adb.exe');
 const roots=[process.env.JAVA_HOME,join(process.env.ProgramFiles,'Android','Android Studio','jbr')];
 const jdk=roots.find(p=>p&&existsSync(join(p,'bin','javac.exe')));
 if(!jdk)throw Error('O JDK do Android Studio não foi encontrado.');
 console.log('Aguardando a Sunmi por USB. Se aparecer uma solicitação de depuração, toque em Permitir.');
 const until=Date.now()+90000;
 let online=false;
 do{
  try{online=String(run(adb,['-d','get-state'],{stdio:'pipe',timeout:3500})).trim()==='device'}catch{}
  if(!online)await wait(1500);
 }while(!online&&Date.now()<until);
 if(!online)throw Error('Conecte uma única Sunmi com depuração USB autorizada e abra o assistente novamente.');
 const serial=String(run(adb,['-d','get-serialno'],{stdio:'pipe'})).trim();
 const target=(args,options={})=>run(adb,['-s',serial,...args],options);
 const id='com.pdvsaoloureco.app';
 const read=(...args)=>String(target(['shell',...args],{stdio:'pipe',timeout:15000})).trim();
 const prop=name=>read('getprop',name);
 const version=()=>read('dumpsys','package',id).match(/versionName=([^\s]+)/)?.[1];
 const before=version();
 if(!before&&!/sunmi/i.test(prop('ro.product.manufacturer')))throw Error('Aparelho não reconhecido como Sunmi do PDV.');
 console.log('Aparelho:',prop('ro.product.model'),'| Versão antes:',before||'não instalada');
 mkdirSync(root,{recursive:true});
 const temp=mkdtempSync(join(root,'pdv-'));
 const local=process.argv.includes('--checkout');
 const repo=local?dirname(dirname(fileURLToPath(import.meta.url))):join(temp,'main');
 try{
 const remote='https://github.com/nandojunges/PDV.git';
 if(!local)run('git',['clone','--depth','1','--branch','main',remote,repo]);
 const git=(...args)=>String(run('git',args,{cwd:repo,stdio:'pipe'})).trim();
 const rev=git('rev-parse','HEAD');
 if(git('remote','get-url','origin')!==remote||git('rev-parse','origin/main')!==rev||git('status','--porcelain'))throw Error('Use uma cópia limpa da main do PDV.');
 const gradle=readFileSync(join(repo,'android','app','build.gradle'),'utf8');
 const expected=gradle.match(/versionName\s+"([^"]+)"/)?.[1];
 if(!expected)throw Error('Não foi possível identificar a versão do projeto.');
 console.log('Compilando PDV',expected,'| main',rev.slice(0,8),'|',repo);
 const options={cwd:repo,env:{...process.env,JAVA_HOME:jdk,ANDROID_HOME:sdk,ANDROID_SDK_ROOT:sdk,VITE_PDV_VERSION:expected,VITE_PDV_REV:rev.slice(0,8)}};
 const cmd=(command)=>run('cmd.exe',['/d','/c',command],options);
 cmd('npm.cmd ci --no-fund --no-audit');
 cmd('npm.cmd run android:build');
 const web=join(repo,'dist'),assets=join(repo,'android','app','src','main','assets','public');
 const html=readFileSync(join(web,'index.html'),'utf8');
 const js=html.match(/src="(?:\.\/|\/)?(assets\/[^"]+\.js)"/)?.[1];
 const chunks=readdirSync(join(web,'assets')).filter(name=>name.endsWith('.js')).map(name=>'assets/'+name);
 if(!js||!chunks.includes(js)||!chunks.some(file=>readFileSync(join(web,file),'utf8').includes(rev.slice(0,8))))throw Error('O build não contém a revisão esperada.');
 for(const file of ['index.html',...chunks]){
   if(await sha(join(web,file))!==await sha(join(assets,file)))throw Error('O Capacitor não copiou a versão atual.');
 }
 cmd('android\\gradlew.bat -p android assembleDebug');
 const out=join(repo,'android','app','build','outputs','apk','debug');
 const {elements,applicationId}=JSON.parse(readFileSync(join(out,'output-metadata.json'),'utf8'));

 const abis=(prop('ro.product.cpu.abilist')||prop('ro.product.cpu.abi')).split(',');
 let apk;
 for(const abi of abis){
  apk=elements.find(e=>e.filters.some(f=>f.filterType==='ABI'&&f.value===abi));
  if(apk)break;
 }
 apk??=elements.find(e=>!e.filters.length);
 if(!apk)throw Error('Nenhum APK compatível com a Sunmi conectada.');
 if(applicationId!==id||apk.versionName!==expected)throw Error('O APK não corresponde à versão esperada.');
 const file=join(out,apk.outputFile);
 console.log('Instalando',apk.outputFile,'sem apagar dados...');
 target(['install','-r',file]);
 const after=version();
 const installed=read('pm','path',id).split(/\r?\n/).find(x=>x.startsWith('package:')&&x.endsWith('/base.apk'))?.slice(8);
 if(!installed||after!==expected)throw Error('Instalação não confirmada. Versão lida: '+(after||'indisponível'));
 const copy=join(temp,'conferencia.apk');
 target(['pull',installed,copy]);
 if(await sha(file)!==await sha(copy))throw Error('O APK instalado difere do arquivo gerado.');
 console.log('APK confirmado por SHA-256 | PDV '+after+' | '+rev.slice(0,8));
 target(['shell','am','start','-W','-n',id+'/.MainActivity']);
 }finally{try{rmSync(temp,{recursive:true,force:true,maxRetries:2})}catch{}}
 console.log('Atualização confirmada. Confira a versão no topo da tela.');
}
try{
 const paths=mainPaths();
 if(process.argv.includes('--desativar'))disable(paths);
 else await update(paths.root);
}catch(error){console.error('Não foi possível concluir:',error.message);process.exitCode=1}

