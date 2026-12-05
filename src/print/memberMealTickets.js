import { drawFrame } from "./ticketBitmap";
import { AMSL_LOGO } from "./amslThermalLogo";
import { abbreviateMealName } from "./mealName";

const width=384, height=544, frameBottom=456;
let prepared=null;
function canvas(){
 const c=document.createElement("canvas");c.width=width;c.height=height;return c;
}
function centered(ctx,value,x,y,font,max=332){
 ctx.font=font;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#000";ctx.fillText(String(value),x,y,max);
}
function linesFor(ctx,value,font,max){
 ctx.font=font;const lines=[];let line="";
 for(const word of String(value||"").trim().split(/\s+/).filter(Boolean)){
  const next=line?line+" "+word:word;
  if(line&&ctx.measureText(next).width>max){lines.push(line);line=word;}else line=next;
 }
 if(line)lines.push(line);
 return lines;
}
function nameLines(ctx,raw){
 const name=String(raw||"").trim().replace(/\s+/g," ");
 const short=abbreviateMealName(name);
 const font="bold 30px Arial, sans-serif",max=240;
 let lines=linesFor(ctx,name,font,max);
 if(lines.length<=2&&lines.every(l=>ctx.measureText(l).width<=max))return {lines,font};
 lines=linesFor(ctx,short,font,max);
 if(lines.length<=2&&lines.every(l=>ctx.measureText(l).width<=max))return {lines,font};
 const smaller="bold 25px Arial, sans-serif";
 lines=linesFor(ctx,short,smaller,max);
 if(lines.length>2)lines=[lines[0],lines.slice(1).join(" ")];
 return {lines,font:smaller};
}
function drawMealIcon(ctx, x, centerY) {
  ctx.save();
  ctx.translate(x, centerY);
  ctx.scale(0.30, 0.30);
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const radius of [68, 51]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-111, -64);
  ctx.lineTo(-111, -31);
  ctx.quadraticCurveTo(-111, -17, -99, -17);
  ctx.quadraticCurveTo(-87, -17, -87, -31);
  ctx.lineTo(-87, -64);
  ctx.moveTo(-99, -64);
  ctx.lineTo(-99, 64);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(101, -65);
  ctx.quadraticCurveTo(82, -46, 84, 2);
  ctx.lineTo(101, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(101, -64);
  ctx.lineTo(101, 64);
  ctx.stroke();
  ctx.restore();
}

// O sorriso é desenhado como glifo monocromático. Não depende da fonte emoji do Android.
function smile(ctx,x,y){
 ctx.save();ctx.translate(x,y);ctx.strokeStyle="#000";ctx.fillStyle="#000";ctx.lineWidth=1.8;ctx.lineCap="round";
 ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.stroke();
 for(const side of [-1,1]){ctx.beginPath();ctx.arc(side*4.3,-3.2,3.2,Math.PI*1.12,Math.PI*1.88);ctx.stroke();}
 ctx.beginPath();ctx.moveTo(-7,2);ctx.lineTo(7,2);ctx.quadraticCurveTo(5,9,0,9);ctx.quadraticCurveTo(-5,9,-7,2);ctx.closePath();ctx.stroke();
 ctx.beginPath();ctx.moveTo(-6,5);ctx.lineTo(6,5);ctx.moveTo(-2,2);ctx.lineTo(-2,5);ctx.moveTo(2,2);ctx.lineTo(2,5);ctx.stroke();ctx.restore();
}
function logoImage(){
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Logo local indisponível."));img.src=AMSL_LOGO;});
}
// Carrega o logo local e desenha a arte fixa apenas uma vez por sessão.
export function prepareMealTemplate(){
 if(!prepared)prepared=logoImage().then(img=>{
  const c=canvas(),ctx=c.getContext("2d");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);ctx.fillStyle="#000";ctx.strokeStyle="#000";
  drawFrame(ctx,8,frameBottom);
  centered(ctx,"FICHA DE ALMOÇO",192,31,"bold 29px Arial, sans-serif");
  ctx.fillRect(24,53,336,2);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(img,84,64,216,216);
  ctx.fillRect(24,290,336,2);
  drawMealIcon(ctx,63,344);
  ctx.fillRect(24,416,336,2);
  centered(ctx,"Obrigado por fazer parte",177,481,"bold 21px Arial, sans-serif",305);
  smile(ctx,319,481);
  // Linha de corte fora do contorno e após o agradecimento.
  for(let x=12;x<372;x+=16)ctx.fillRect(x,522,9,2);
  return c;
 }).catch(error=>{prepared=null;throw error;});
 return prepared;
}
export async function renderMemberMealPair(job){
 const background=await prepareMealTemplate();
 const c=canvas(),ctx=c.getContext("2d");
 return [1,2].map(number=>{
  ctx.drawImage(background,0,0);
  const raw=number===2&&job.spouse?.trim()?job.spouse:job.name;
  const name=nameLines(ctx,raw),cy=344;
  name.lines.forEach((line,i)=>centered(ctx,line,226,cy+(i-(name.lines.length-1)/2)*35,name.font,240));
  const eventFont="bold 19px Arial, sans-serif";
  const event=linesFor(ctx,job.eventName,eventFont,330);
  if(event.length>2)event.splice(1,event.length-1,event.slice(1).join(" "));
  event.forEach((line,i)=>centered(ctx,line,192,390+(i-(event.length-1)/2)*21,eventFont,330));
  centered(ctx,"Anuidade "+job.year+" · "+number+" de 2",192,436,"bold 22px Arial, sans-serif");
  return c.toDataURL("image/png").split(",")[1];
 });
}
async function checked(operation,message,timeout=10000){
 let timer;
 try{
  const result=await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),timeout);})]);
  if(!result?.ok)throw Error(result?.error||message);
 }finally{clearTimeout(timer);}
}
// A fila compartilhada mantém vendas e fichas isoladas. O par usa uma única
// conexão e inicialização, sem esperas artificiais entre os dois bitmaps.
export async function printMemberMealTickets(printer,job){
 const images=await renderMemberMealPair(job);
 let stage="Preparação";
 try{
  await checked(printer.connect(),"Sem conexão com a impressora.",5000);
  await checked(printer.initPrinter(),"Falha ao inicializar a impressora.");
  for(const [index,base64] of images.entries()){
   stage="Ficha "+(index+1)+" de 2";
   await checked(printer.printBitmap({base64}),"Falha ao enviar a imagem.");
  }
  stage="Avanço do papel";
  await checked(printer.lineWrap({lines:4}),"Confira o avanço do papel.");
 }catch(error){throw Error(stage+": "+error.message);}
}
