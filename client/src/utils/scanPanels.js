import {kind} from './veganScan.js';
import {differentBrands} from './foodIdentity.js';

// Keep the scope of claims, free-from wording, lot codes and precautionary
// warnings within each angle. Never manufacture a sentence by joining OCR.
export const maxPanels=4;
const unique=(items,key)=>[...new Map(items.map(x=>[key(x),x])).values()];
const terms=items=>unique(items,n=>n.term);
const rows=items=>unique(items,n=>[n.key,n.term,n.trace].join('|'));
const distinct=list=>[...new Set(list.filter(Boolean))];
const canonical=values=>distinct(values.map(c=>c.padStart(14,'0')));
export function sameSide(before,reading){
 if(!before||!reading)return false;
 const normalize=x=>x.text.toLowerCase().replace(/\s+/g,' ').trim();
 const key=x=>[normalize(x),...canonical(x.codes).sort(),x.mark||''].join('|');
 return (before.sides||[before]).some(side=>key(side)===key(reading));
}
export function incompatible(a,b,panels){
 if(!a||!b)return false;
 if(differentBrands(a,b,panels))return true;
 if(a.item&&b.item&&!a.visual&&!b.visual&&kind(a.item)!==kind(b.item))return true;
 const before=canonical(a.codes);
 return !!(before.length&&b.codes.length&&distinct([...before,...canonical(b.codes)]).length>1);
}

export function combinePanels(panels){
 const all=panels.filter(Boolean);
 if(all.length<=1)return all[0]||null;
 const collect=key=>rows(all.flatMap(p=>p[key]));
 const hits=terms(all.flatMap(p=>p.analysis.hits));
 const ambiguous=terms(all.flatMap(p=>p.analysis.ambiguous));
 const traces=distinct(all.flatMap(p=>p.analysis.traces));
 const claim=all.find(p=>p.analysis.claim)?.analysis.claim||'';
 const status=hits.length?'animal':ambiguous.length?'uncertain':claim?'claimed':'unknown';
 const item=all.find(p=>p.item&&!p.visual)||all.find(p=>p.item);
 const brand=all.find(p=>p.brand)?.brand||'';
 let materials=collect('materials');
 const blends=materials.filter(m=>m.key==='blend');
 const partial=materials.some(m=>m.key==='blend-incomplete');
 if(blends.length>1||partial&&blends.length){
  materials=materials.filter(m=>!['blend','blend-incomplete','synthetic'].includes(m.key));
  materials.unshift({key:'blend-incomplete',term:'Check the fiber panels',reason:'Separate views may describe different parts. Scan the full body composition together for a percentage.'});
 }
 const conflicting=all.some((p,i)=>all.slice(i+1).some(q=>incompatible(p,q,all)));
 return {...all[0],sides:all,brand:conflicting?'':brand,mark:brand||conflicting?'':all.find(p=>p.mark)?.mark||'',
  item:conflicting?'':item?.item||'',visual:!!item?.visual,
  // Use a single heading for the maker question. Each transcript remains independently editable.
  text:item?.text||all[0].text,panel:all.some(p=>p.panel),
  conflict:all.some(p=>p.conflict),mixed:conflicting,
  boundary:all.some(p=>p.boundary),
  analysis:{hits,ambiguous,traces,claim,status},codes:distinct(all.flatMap(p=>p.codes)),
  glosses:unique(all.flatMap(p=>p.glosses||[]),g=>g.meaning),
  ingredients:collect('ingredients'),additional:collect('additional'),menu:collect('menu'),
  supplement:collect('supplement'),origin:collect('origin'),materials,
  testing:all.find(p=>p.testing!=='Unverified')?.testing||'Unverified'};
}
