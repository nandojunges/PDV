// Preserva primeiro e último sobrenome; abrevia somente os intermediários.
export function abbreviateMealName(value){
 const parts=String(value||"").trim().split(/\s+/).filter(Boolean);
 if(parts.length<=2)return parts.join(" ");
 const particles=new Set(["de","da","do","das","dos","e"]);
 const middle=parts.slice(1,-1).filter(p=>!particles.has(p.toLowerCase())).map(p=>Array.from(p)[0].toLocaleUpperCase("pt-BR")+".");
 return [parts[0],...middle,parts[parts.length-1]].join(" ");
}
