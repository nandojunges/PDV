import {copyFileSync,existsSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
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
 return {root,bridge:join(root,'fichas-usb.mjs'),flag:join(root,'ativo.txt')};
}
const shortcut="$link=Join-Path ([Environment]::GetFolderPath('Startup')) 'Tesouraria - Sunmi USB.lnk'; ";
function enable({root,bridge,flag}){
 mkdirSync(root,{recursive:true});
 copyFileSync(new URL('./fichas-usb.mjs',import.meta.url),bridge);
 const token=randomUUID();
 // Caminhos passam por variáveis de ambiente; o atalho só executa a ponte instalada.
 powershell("$ErrorActionPreference='Stop'; "+shortcut+
  "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($link); "+
  "$s.TargetPath=$env:SUNMI_NODE; $s.Arguments=([string][char]34+$env:SUNMI_BRIDGE+[char]34+' '+$env:SUNMI_TOKEN); "+
  "$s.WorkingDirectory=$env:SUNMI_FOLDER; $s.WindowStyle=7; $s.Description='Ponte USB do PDV da comunidade'; $s.Save()",
  {SUNMI_NODE:process.execPath,SUNMI_BRIDGE:bridge,SUNMI_FOLDER:root,SUNMI_TOKEN:token});
 writeFileSync(flag,token);
 const helper=spawn(process.execPath,[bridge,token],{cwd:root,detached:true,stdio:'ignore',windowsHide:true});
 helper.unref();
 console.log('USB automático ativado para este usuário do Windows.');
}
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
 const pdv=String(target(['shell','pm','path','com.pdvsaoloureco.app'],{stdio:'pipe'}));
 const manufacturer=String(target(['shell','getprop','ro.product.manufacturer'],{stdio:'pipe'})).trim();
 if(!pdv.includes('package:')&&!/sunmi/i.test(manufacturer))throw Error('O dispositivo conectado não foi identificado como a Sunmi do PDV.');
 const repo=join(root,'PDV'),url='https://github.com/nandojunges/PDV.git';
 if(!existsSync(repo))run('git',['clone','--depth','1','--branch','main',url,repo]);
 else{
  const get=(...args)=>String(run('git',args,{cwd:repo,stdio:'pipe'})).trim();
  if(get('remote','get-url','origin')!==url||get('branch','--show-current')!=='main'||get('status','--porcelain'))
   throw Error('A pasta de atualização contém alterações. Sua cópia foi preservada.');
  run('git',['pull','--ff-only','origin','main'],{cwd:repo});
 }
 const options={cwd:repo,env:{...process.env,JAVA_HOME:jdk,ANDROID_HOME:sdk,ANDROID_SDK_ROOT:sdk}};
 const cmd=(command)=>run('cmd.exe',['/d','/c',command],options);
 cmd('npm.cmd ci --no-fund --no-audit');
 cmd('npm.cmd run android:build');
 cmd('android\\gradlew.bat -p android assembleDebug');
 const out=join(repo,'android','app','build','outputs','apk','debug');
 const {elements}=JSON.parse(readFileSync(join(out,'output-metadata.json'),'utf8'));
 const prop=(name)=>String(target(['shell','getprop',name],{stdio:'pipe'})).trim();
 const abis=(prop('ro.product.cpu.abilist')||prop('ro.product.cpu.abi')).split(',');
 let apk;
 for(const abi of abis){
  apk=elements.find(e=>e.filters.some(f=>f.filterType==='ABI'&&f.value===abi));
  if(apk)break;
 }
 apk??=elements.find(e=>!e.filters.length);
 if(!apk)throw Error('Nenhum APK compatível com a Sunmi conectada.');
 target(['install','-r',join(out,apk.outputFile)]);
 target(['shell','am','start','-n','com.pdvsaoloureco.app/.MainActivity']);
 console.log('PDV atualizado. Pode usar o cabo ou o Wi-Fi com internet.');
}
try{
 const paths=mainPaths();
 if(process.argv.includes('--desativar'))disable(paths);
 else{enable(paths);await update(paths.root)}
}catch(error){console.error('Não foi possível concluir:',error.message);process.exitCode=1}
