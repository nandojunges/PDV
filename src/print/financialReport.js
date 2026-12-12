import { Capacitor } from "@capacitor/core";
import { SunmiWoyou, withPrinter } from "../utils/sunmiPrinter";
const WIDTH=384, PAD=15, INNER=WIDTH-PAD*2, MAX_HEIGHT=720;
const money=value=>value==null?"—":Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const date=value=>value?new Date(value).toLocaleString("pt-BR"):"—";
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function reportBlocks(data){
 const blocks=[{type:"title",text:data.title||"RELATÓRIO DE VENDAS"},{type:"event",text:data.eventName||"Evento"}];
 if(data.openedAt)blocks.push({type:"text",text:"Início: "+date(data.openedAt)});
 if(data.closedAt)blocks.push({type:"text",text:"Encerramento: "+date(data.closedAt)});
 if(data.period)blocks.push({type:"text",text:data.period});
 const section=text=>blocks.push({type:"section",text});
 const row=(text,value,emphasis=false)=>blocks.push({type:emphasis?"total":"row",text,value:money(value)});
 section("RESUMO FINANCEIRO");
 row("Total vendido",data.sales,true);
 row("Abertura do caixa",data.opening);
 if(data.payments){section("FORMAS DE PAGAMENTO");row("Dinheiro",data.payments.dinheiro);row("Pix",data.payments.pix);row("Cartão",data.payments.cartao);}
 section("MOVIMENTO DO CAIXA");
 if(Array.isArray(data.withdrawals)&&data.withdrawals.length){data.withdrawals.forEach((mov,i)=>row("Sangria "+(i+1)+(mov.criadoEm?" · "+date(mov.criadoEm):""),mov.valor));}
 row("Total sangrias",data.withdrawalTotal);
 if(data.reinforcement!=null)row("Reforços",data.reinforcement);
 if(data.fichas?.itens?.length){
   section("MOVIMENTO DE FICHAS");
   for(const item of data.fichas.itens){
     blocks.push({type:"text",text:item.nome+" · Doadas "+item.doadas+" · Devolvidas "+item.devolvidas});
   }
   row("Reembolsos em dinheiro",data.fichas.reembolsado);
   row("Vendas após reembolsos",data.sales-data.fichas.reembolsado);
 }
 row("Saldo final em dinheiro",data.cashBalance,true);
 section("PRODUTOS DO EVENTO");
 if(!data.items?.length)blocks.push({type:"text",text:"Nenhum item registrado."});
 for(const item of data.items||[]){
   blocks.push({type:"item",text:item.nome||"Produto",detail:"Qtd. "+(item.qtd??0)+"  ×  "+money(item.preco??item.unitario),value:money(item.total)});
 }
 row("Total dos itens",data.itemTotal??data.sales,true);
 blocks.push({type:"section",text:"SÃO LOURENÇO"},{type:"text",text:"Impresso em "+date(new Date())});
 return blocks;
}
function splitWords(ctx,value,width,font){
 ctx.font=font;
 const lines=[];let line="";
 for(const word of String(value??"").trim().split(/\s+/)){
  if(!word)continue;
  if(ctx.measureText(line?line+" "+word:word).width<=width){line=line?line+" "+word:word;continue;}
  if(line){lines.push(line);line="";}
  for(const char of word){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line="";}line+=char;}
 }
 if(line)lines.push(line);return lines.length?lines:[""];
}
export function renderReportPages(data){
 const probe=document.createElement("canvas").getContext("2d");
 const measured=reportBlocks(data).map(b=>{
  const font=b.type==="title"?"bold 25px Arial":b.type==="event"?"bold 21px Arial":b.type==="section"?"bold 17px Arial":b.type==="total"?"bold 21px Arial":b.type==="item"?"bold 19px Arial":"18px Arial";
  const row=b.type==="row"||b.type==="total";
  probe.font=font;
  const valWidth=row?Math.min(INNER-90,Math.ceil(probe.measureText(b.value).width)+10):0;
  const lines=splitWords(probe,b.text,INNER-valWidth,font);
  probe.font="bold 19px Arial";
  const itemValueWidth=b.type==="item"?Math.min(INNER-90,Math.ceil(probe.measureText(b.value).width)+9):0;
  const detail=b.type==="item"?splitWords(probe,b.detail,INNER-itemValueWidth,"17px Arial"):[];
  const height=b.type==="section"?34:b.type==="item"?lines.length*23+Math.max(detail.length,1)*22+13:lines.length*(b.type==="title"?31:b.type==="event"?27:25)+(row?12:8);
  return {...b,font,lines,detail,height,valWidth,itemValueWidth};
 });
 const groups=[];let group=[],height=14;
 for(const b of measured){if(group.length&&height+b.height+12>MAX_HEIGHT){groups.push(group);group=[];height=14;}group.push(b);height+=b.height;}
 if(group.length)groups.push(group);
 return groups.map(group=>{
  const canvas=document.createElement("canvas");canvas.width=WIDTH;canvas.height=14+group.reduce((n,b)=>n+b.height,0)+12;
  const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";ctx.textBaseline="top";let y=14;
  const draw=(txt,x,yy,font,align="left",max=INNER)=>{ctx.font=font;ctx.textAlign=align;ctx.fillText(txt,x,yy,max);};
  for(const b of group){
   if(b.type==="section"){ctx.fillRect(PAD,y+2,INNER,2);draw(b.text,PAD,y+9,b.font);y+=b.height;continue;}
   const centered=b.type==="title"||b.type==="event";
   const step=b.type==="title"?31:b.type==="event"?27:b.type==="item"?23:25;
   if(b.type==="total")ctx.fillRect(PAD,y,INNER,2);
   const offset=b.type==="total"?6:0;
   b.lines.forEach((line,i)=>draw(line,centered?WIDTH/2:PAD,y+offset+i*step,b.font,centered?"center":"left",b.type==="row"||b.type==="total"?INNER-b.valWidth:INNER));
   if(b.type==="row"||b.type==="total")draw(b.value,WIDTH-PAD,y+offset,b.font,"right",b.valWidth-6);
   if(b.type==="item"){
    const dy=y+b.lines.length*step;
    b.detail.forEach((line,i)=>draw(line,PAD,dy+i*22,"17px Arial","left",INNER-b.itemValueWidth));
    draw(b.value,WIDTH-PAD,dy,"bold 19px Arial","right",b.itemValueWidth-5);
    ctx.fillRect(PAD,y+b.height-5,INNER,1);
   }
   y+=b.height;
  }
  return canvas.toDataURL("image/png").split(",")[1];
 });
}
async function checked(op,fallback){
 const result=await op;
 if(!result?.ok)throw Error(result?.error||fallback);
}
export async function printFinancialReport(data){
 if(Capacitor.getPlatform()!=="android"||!Capacitor.isNativePlatform())return {ok:false,error:"A impressão do relatório está disponível na Sunmi."};
 return withPrinter(async()=>{
  try{
   const pages=renderReportPages(data);
   await checked(SunmiWoyou.connect(),"Impressora desconectada.");
   await pause(200);await checked(SunmiWoyou.initPrinter(),"Falha ao inicializar.");await pause(100);
   for(const base64 of pages){await checked(SunmiWoyou.printBitmap({base64}),"Falha ao imprimir o relatório.");await pause(80);}
   await checked(SunmiWoyou.lineWrap({lines:4}),"Confira o avanço do papel.");
   return {ok:true};
  }catch(error){return {ok:false,error:error?.message||"Falha na impressão."};}
 });
}
