// Summarize a single timing report. Only fixed names and measured counts or
// durations can appear here, even when a restored row has extra fields.
import {priceTagStatus} from './scanReport.js';
const modes={company:'Company',food:'Food',vegan:'Vegan',materials:'Materials',ingredients:'Ingredients',clothing:'Clothing'};
const issues={
 denied:['blocked camera request','blocked camera requests'],
 timeout:['timeout','timeouts'],error:['read error','read errors'],
 unreadable:['unreadable scan','unreadable scans'],partial:['partial reading','partial readings'],
 duplicate:['duplicate side','duplicate sides'],mismatch:['item mismatch','item mismatches']
};
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const saved=r=>r.outcome==='saved';
const sum=(rows,key)=>rows.reduce((total,r)=>total+r[key],0);
function median(numbers){
 const sorted=[...numbers].sort((a,b)=>a-b);
 const i=Math.floor(sorted.length/2);
 return (sorted[i]+sorted[Math.floor((sorted.length-1)/2)])/2;
}
const duration=ms=>ms<100?Math.round(ms)+' ms':Number((ms/1000).toFixed(1))+' s';

function priceFinding(rows){
 const food=rows.filter(r=>r.mode==='food'&&valid(r.retries)&&
  (r.snapMs===null||(valid(r.snapMs)&&r.snapMs>=r.readyMs&&r.snapMs<=r.elapsedMs)));
 const tagged=food.filter(priceTagStatus);
 if(!tagged.length)return;
 const other=food.filter(r=>!Object.hasOwn(r,'priceTag'));
 const read=tagged.filter(r=>r.priceTag==='read').length;
 const usage=list=>list.filter(r=>r.retries>0).length+'/'+list.length+' retried automatically, '+
  list.filter(r=>r.snapMs!==null).length+'/'+list.length+' used Snap still.';
 return 'Food · '+count(read,'unit price')+' read, '+(tagged.length-read)+' unclear. With a price cue, '+usage(tagged)+
  (other.length?' With no cue recorded, '+usage(other):'');
}

// Compare whole items only when their first side is present. A restored
// report can start halfway through a scan when the row limit was reached.
function itemFinding(rows){
 const items=new Map();
 for(const r of rows){
  if(!valid(r.item)||!r.item||!valid(r.side)||r.side<1||r.side>4)continue;
  if(!items.has(r.item))items.set(r.item,[]);
  items.get(r.item).push(r);
 }
 const groups=[...items.values()].filter(g=>g[0].side===1&&!g[0].retake);
 const multiple=groups.filter(g=>g.some(r=>r.side>1));
 const single=groups.filter(g=>g.every(r=>r.side===1));
 const retaken=g=>g.some(r=>r.retake===true);
 const repeats=groups.filter(retaken).length;
 if(repeats){
  if(groups.length===1)return {affected:1,text:'This item had '+count(groups[0].filter(r=>r.retake===true).length,'retake')+'.'};
  const fraction=list=>list.filter(retaken).length+' of '+list.length;
  return {affected:repeats,text:multiple.length&&single.length?
   'Retakes occurred on '+fraction(multiple)+' '+(multiple.length===1?'item':'items')+' scanned from multiple sides and '+fraction(single)+' scanned from one side.':
   'Retakes occurred on '+fraction(groups)+' items.'};
 }
 // Compare saved item times separately from failed or paused attempts.
 const totals=list=>list.filter(g=>g.every(saved)&&valid(g.at(-1).itemMs)).map(g=>g.at(-1).itemMs);
 const multi=totals(multiple),one=totals(single);
 if(!multi.length)return;
 return {affected:0,text:'Median time including turns was '+duration(median(multi))+' for '+count(multi.length,'item')+
  ' scanned from multiple sides'+(one.length?' and '+duration(median(one))+' for '+count(one.length,'item')+' scanned from one side':'')+'.'};
}

export function scanInsights(rows){
 if(!Array.isArray(rows))return [];
 const scans=rows.filter(r=>r&&typeof r.mode==='string'&&Object.hasOwn(modes,r.mode)&&valid(r.elapsedMs)&&
  typeof r.outcome==='string'&&(saved(r)||Object.hasOwn(issues,r.outcome)||['stopped','paused','cancelled'].includes(r.outcome)));
 if(!scans.length)return [];
 const findings=[];
 // Voluntary stops and interruptions do not count as failed reads.
 const problems=Object.entries(issues).map(([key,names])=>({names,n:scans.filter(r=>r.outcome===key).length}))
  .filter(x=>x.n).sort((a,b)=>b.n-a.n);
 if(problems.length){
  const top=problems.slice(0,2).map(({n,names})=>count(n,...names));
  findings.push(top.join(' and ')+' in '+count(scans.length,'attempt')+'.');
 }
 const candidates=[];
 const retries=scans.filter(r=>valid(r.retries)&&r.retries>0);
 if(retries.length){
  const total=sum(retries,'retries');
  const byMode=Object.entries(modes).map(([key,name])=>({name,n:sum(retries.filter(r=>r.mode===key),'retries')}))
   .sort((a,b)=>b.n-a.n);
  const main=byMode[0];
  const text=count(retries.length,'attempt')+(main.n===total?' ending in '+main.name:'')+' needed '+
   count(total,'automatic retry','automatic retries')+'.';
  // A lens can change mid-read. Only the ending mode is known for each row.
  candidates.push({affected:retries.length,text:text+(main.n<total&&main.n>byMode[1].n?
   ' Scans ending in '+main.name+' accounted for '+main.n+' of '+total+'.':'')});
 }
 const item=itemFinding(scans);
 if(item)candidates.push(item);

 // The clothing camera has no shutter. Keep permissions and voluntary
 // interruptions out of the comparison of still and automatic readings.
 const ready=scans.filter(r=>valid(r.readyMs)&&r.readyMs<=r.elapsedMs);
 const comparable=ready.filter(r=>r.mode!=='clothing'&&!['paused','stopped','cancelled','denied'].includes(r.outcome));
 const price=priceFinding(comparable);
 if(price)findings.push(price);
 const still=comparable.filter(r=>valid(r.snapMs)&&r.snapMs>=r.readyMs&&r.snapMs<=r.elapsedMs);
 if(still.length){
  const auto=comparable.filter(r=>r.snapMs===null);
  const ratio=list=>list.filter(saved).length+' of '+list.length;
  const tap=median(still.map(r=>r.snapMs-r.readyMs));
  candidates.push({affected:still.length,text:'Snap still saved '+ratio(still)+'.'+
   (auto.length?' Automatic scanning saved '+ratio(auto)+'.':'')+
   (still.length===1?' The tap came '+duration(tap)+' after the camera was ready.':' Median time from camera ready to tap was '+duration(tap)+'.')});
 }
 const timed=ready.filter(r=>saved(r)&&r.snapMs===null);
 if(timed.length){
  const startup=median(timed.map(r=>r.readyMs));
  const read=median(timed.map(r=>r.elapsedMs-r.readyMs));
  const phases=['camera startup took '+duration(startup),'reading took '+duration(read)];
  if(read>startup)phases.reverse();
  candidates.push({affected:0,text:'For '+count(timed.length,'automatic save')+', '+phases.join(' and ')+
   (timed.length>1?' (median times).':'.')});
 }
 // Surface observed issues first, then actions used on the most scans.
 candidates.sort((a,b)=>b.affected-a.affected);
 return [...findings,...candidates.map(c=>c.text)].slice(0,3);
}
