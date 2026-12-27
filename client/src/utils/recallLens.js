import {printedCodes} from './labelMaterials.js';

const sources={
 CPSC:/^https:\/\/(?:www\.)?cpsc\.gov\//i,
 FDA:/^https:\/\/www\.fda\.gov\/safety\/recalls-market-withdrawals-safety-alerts\/[a-z0-9-]{3,220}$/,
 USDA:/^https:\/\/(?:www\.fsis\.usda\.gov\/recalls-alerts\/[a-z0-9-]{4,300}|content\.govdelivery\.com\/accounts\/USFSIS\/bulletins\/[a-f0-9]{6,12})$/
};
const key=c=>c.padStart(14,'0');
const unique=items=>[...new Set(items)];
const valid=c=>typeof c==='string'&&/^\d{12,14}$/.test(c)&&printedCodes(c).includes(c);
export function codeNotices(codes,snapshot,agency='CPSC'){
 if(!Array.isArray(snapshot?.notices)||!codes.length||!Object.hasOwn(sources,agency))return [];
 const keys=new Set(codes.filter(valid).map(key));
 return snapshot.notices.filter(r=>Array.isArray(r?.upcs)&&sources[agency].test(r.url)&&
  r.upcs.some(c=>valid(c)&&keys.has(key(c))));
}

// Require complete labelled tokens, never substrings or a lot alone. Do not
// infer an establishment from a generic plant name, postcode or numeric line.
export function packageIds(raw){
 const text=String(raw||'').slice(0,10000).toUpperCase().replace(/[‐‑–—]/g,'-');
 const lots=[...text.matchAll(/\b(?:LOT|BATCH)\b(?:[ \t]+(?:CODE|NUMBER|NO\.?))?[ \t#:=]+([A-Z0-9][A-Z0-9-]{1,23}[A-Z0-9])(?![\w/-]|\.\d|[ \t]+(?:[-/]\s*|\d|[A-Z]\b|TO\b|THROUGH\b))/g)]
  .map(m=>m[1]).filter(x=>/\d/.test(x));
 const plants=[...text.matchAll(/\b(?:EST(?:ABLISHMENT)?\b\.?(?:[ \t]+(?:NUMBER|NO\.?))?[ \t#:=]*([PM]?[ -]?\d{1,6}(?:-?[A-Z])?)|P-(\d{1,6}(?:-?[A-Z])?))(?![\w/-]|\.\d|[ \t]+(?:[-/]\s*|\d|[A-Z]\b|TO\b|THROUGH\b))/g)]
  .map(m=>(m[1]||'P'+m[2]).replace(/[ -]/g,''));
 return {lots:unique(lots),plants:unique(plants)};
}
export function recallResults(result,catalog){
 const {fda,usda}=catalog?.publicNotices||{};
 const feeds={CPSC:catalog?.consumerCodes,FDA:fda,USDA:usda};
 const parts=(result.sides||[result]).map(s=>packageIds(s.text));
 const lots=unique(parts.flatMap(p=>p.lots)),plants=unique(parts.flatMap(p=>p.plants));
 const pair=!result.mixed&&lots.length===1&&plants.length===1&&unique(result.codes.map(key)).length<=1;
 const matches=Object.entries(feeds).flatMap(([agency,data])=>
  codeNotices(result.codes,data,agency).map(n=>({...n,agency,method:'Barcode'})));
 if(pair&&Array.isArray(usda?.notices)){
  for(const n of usda.notices){
   if(!sources.USDA.test(n?.url)||!Array.isArray(n.lots)||!Array.isArray(n.establishments)||
     n.establishments.length!==1||n.establishments[0]!==plants[0]||!n.lots.includes(lots[0]))continue;
   const prior=matches.find(m=>m.url===n.url);
   if(prior)prior.method='Barcode, lot and establishment';
   else matches.push({...n,agency:'USDA',method:'Lot and establishment'});
  }
 }
 return {feeds,matches,pair:pair?'Lot '+lots[0]+' · EST '+plants[0]:''};
}
