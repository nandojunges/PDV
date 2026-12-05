// Creates small PNGs for the interface. Printing keeps public/Icons untouched.
import { readdirSync, readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { inflateSync, deflateSync } from "node:zlib";

const signature = Buffer.from([137,80,78,71,13,10,26,10]);
const crcTable = Array.from({length:256}, (_,n)=>{
  for(let i=0;i<8;i++) n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);
  return n>>>0;
});
function chunk(name, data) {
  const type=Buffer.from(name), body=Buffer.concat([type,data]), head=Buffer.alloc(4), tail=Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  let crc=0xffffffff;
  for(const b of body) crc=crcTable[(crc^b)&255]^(crc>>>8);
  tail.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([head,body,tail]);
}
function paeth(a,b,c){
  const p=a+b-c, pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
  return pa<=pb&&pa<=pc?a:pb<=pc?b:c;
}
export function thumbnail(png,max=96){
  if(!png.subarray(0,8).equals(signature))throw Error("Not a PNG");
  const w=png.readUInt32BE(16),h=png.readUInt32BE(20),depth=png[24],type=png[25];
  const channels=({0:1,2:3,3:1,4:2,6:4})[type];
  if(!channels||depth!==8||png[28]!==0||!w||!h||w*h>25000000)throw Error("Unsupported PNG format");
  const compressed=[];let palette,alpha;
  for(let p=8;p+12<=png.length;){
    const len=png.readUInt32BE(p),name=png.toString("ascii",p+4,p+8),data=png.subarray(p+8,p+8+len);
    if(name==="IDAT")compressed.push(data);
    if(name==="PLTE")palette=data;
    if(name==="tRNS")alpha=data;
    p+=len+12;
    if(name==="IEND")break;
  }
  const stride=w*channels,raw=inflateSync(Buffer.concat(compressed),{maxOutputLength:(stride+1)*h});
  if(raw.length!==(stride+1)*h)throw Error("Invalid PNG length");
  const pixels=Buffer.alloc(stride*h);
  for(let y=0;y<h;y++){
    const row=y*stride,source=y*(stride+1),filter=raw[source];
    if(filter>4)throw Error("Invalid PNG filter");
    for(let x=0;x<stride;x++){
      const a=x>=channels?pixels[row+x-channels]:0,b=y?pixels[row+x-stride]:0,c=y&&x>=channels?pixels[row+x-stride-channels]:0;
      pixels[row+x]=(raw[source+1+x]+(filter===1?a:filter===2?b:filter===3?((a+b)>>1):filter===4?paeth(a,b,c):0))&255;
    }
  }
  const scale=Math.min(1,max/Math.max(w,h)),tw=Math.max(1,Math.round(w*scale)),th=Math.max(1,Math.round(h*scale));
  const out=Buffer.alloc((tw*4+1)*th);
  for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
    const p=(Math.min(h-1,Math.floor((y+.5)*h/th))*w+Math.min(w-1,Math.floor((x+.5)*w/tw)))*channels;
    const q=y*(tw*4+1)+1+x*4;
    if(type===6){out[q]=pixels[p];out[q+1]=pixels[p+1];out[q+2]=pixels[p+2];out[q+3]=pixels[p+3];}
    else if(type===2){out[q]=pixels[p];out[q+1]=pixels[p+1];out[q+2]=pixels[p+2];out[q+3]=alpha&&pixels[p]===alpha.readUInt16BE(0)&&pixels[p+1]===alpha.readUInt16BE(2)&&pixels[p+2]===alpha.readUInt16BE(4)?0:255;}
    else if(type===3){const index=pixels[p];out[q]=palette[index*3];out[q+1]=palette[index*3+1];out[q+2]=palette[index*3+2];out[q+3]=alpha?.[index]??255;}
    else{out[q]=out[q+1]=out[q+2]=pixels[p];out[q+3]=type===4?pixels[p+1]:alpha&&pixels[p]===alpha.readUInt16BE(0)?0:255;}
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(tw);header.writeUInt32BE(th,4);header[8]=8;header[9]=6;
  return Buffer.concat([signature,chunk("IHDR",header),chunk("IDAT",deflateSync(out,{level:9})),chunk("IEND",Buffer.alloc(0))]);
}

const from="public/Icons",to="public/Icons-ui";
mkdirSync(to,{recursive:true});
let count=0,original=0,reduced=0;
for(const name of readdirSync(from).filter(n=>/\.png$/i.test(n))){
  try{
    const src=readFileSync(join(from,name)),dst=thumbnail(src);
    writeFileSync(join(to,name),dst);count++;original+=src.length;reduced+=dst.length;
  }catch(e){rmSync(join(to,name),{force:true});console.warn("Icon kept original:",name,e.message);}
}
console.log("UI icons:",count,"|",original,"->",reduced,"bytes");
