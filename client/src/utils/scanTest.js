// Timing and scan events only. No label content or product identifiers.
// Elapsed times use a monotonic clock. Wall time is for labels and expiry.
import {modes,outcomes,rowLimit,makeReport,validReport,deliver,priceTagStatus} from './scanReport.js';
export {outcomes,rowLimit};
const key='ethicalalt.scan-timing.v1';
const idle=2*60*60*1000;
const validToken=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const number=n=>Number.isSafeInteger(n)&&n>=0;
const validMode=m=>modes.includes(m);
function clean(row){
 if(!row||!validMode(row.mode)||!validMode(row.firstMode)||typeof row.outcome!=='string'||
  !Object.hasOwn(outcomes,row.outcome)||![row.at,row.item,row.side,row.elapsedMs,row.itemMs,row.frames,row.retries].every(number)||
  row.at>8640000000000000||row.item<1||row.side<1||row.side>4||row.retries>row.frames||
  (Object.hasOwn(row,'priceTag')&&!priceTagStatus(row))||
  ![row.readyMs,row.snapMs].every(n=>n===null||number(n)&&n<=row.elapsedMs))return null;
 const {at,item,side,mode,firstMode,elapsedMs,itemMs,readyMs,snapMs,frames,retries,outcome}=row;
 return {at,item,side,mode,firstMode,elapsedMs,itemMs,readyMs,snapMs,frames,retries,retake:row.retake===true,outcome,
  ...(priceTagStatus(row)?{priceTag:row.priceTag}:{})};
}

export function createScanTest({clock=()=>performance.now(),wall=()=>Date.now(),storage,send,uuid=()=>crypto.randomUUID()}={}){
 const listeners=new Set();
 let active=false,rows=[],temporary=false,updated=0,trimmed=false;
 let current=null,groupStart=null,newGroup=false;
 let token='',batch=0,queue=[],delivery='',inFlight=false,delivered=0;
 const now=wall();
 try{
  storage??=window.localStorage;
  const raw=storage.getItem(key);
  if(raw){
   const saved=JSON.parse(raw);
   const restored=Array.isArray(saved?.rows)?saved.rows.slice(-rowLimit).map(clean):[];
   rows=restored.filter(Boolean);
   updated=number(saved?.updated)?saved.updated:0;
   active=saved?.active===true&&now>=updated&&now-updated<idle;
   trimmed=saved?.trimmed===true;
   if(validToken(saved?.token)){
    token=saved.token;
    if(active&&number(saved.batch)&&saved.batch){
     // Count inside the original session boundary. Dropping a corrupt row
     // must never pull a previously private result into the outgoing batch.
     batch=restored.slice(-saved.batch).filter(Boolean).length;
     if(batch===rowLimit&&saved.batch>rowLimit)batch++;
    }
    if(active&&batch===0)newGroup=true;
    if(Array.isArray(saved.queue))queue=saved.queue.filter(validReport);
    if(number(saved.delivered))delivered=saved.delivered;
    delivery=queue.length?'pending':delivered?'sent':'';
   }
  }
 }catch{temporary=true}
 const snapshot=()=>({active,rows,temporary,trimmed,busy:!!current,paired:!!token,
  batch:Math.min(batch,rowLimit),delivery,pending:queue.length,delivered,inFlight});
 let state=snapshot();
 function emit(write=true,activity=true){
  if(write){
   if(activity)updated=wall();
   try{
    if(!active&&!rows.length&&!token)storage.removeItem(key);
    else storage.setItem(key,JSON.stringify({active,rows,updated,trimmed,token,batch,queue,delivered}));
    temporary=false;
   }catch{temporary=true}
  }
  state=snapshot();
  for(const listener of listeners)listener();
 }
 // Only an explicit finish queues a report. An idle stop, a new pairing or
 // the first visit after upgrading can never send previously private scans.
 function pair(value){
  if(!validToken(value)||value===token)return;
  token=value;batch=0;newGroup=true;delivery=queue.length?'pending':'';delivered=0;emit();
 }
 function disconnect(){
  if(active||queue.length||inFlight)return;
  token='';batch=0;delivery='';delivered=0;emit();
 }
 async function flush(){
  if(!token||inFlight||!queue.length)return;
  inFlight=true;delivery='sending';emit(false);
  try{
   while(queue.length){
    const report=queue[0];
    const result=await deliver(report,token,send);
    if(queue[0]!==report)return;
    if(result!=='sent'){delivery=result;break}
    queue.shift();delivered=report.rows.length;
    delivery=queue.length?'sending':'sent';
    emit(true,false);
   }
  }finally{inFlight=false;emit(false)}
 }
 function submit(){
  if(!active||current||!token||!batch)return;
  queue.push(makeReport(rows.slice(-batch),batch>rowLimit,uuid()));
  delivery='pending';stop();
  return flush();
 }
 function start(){
  if(active)return;
  active=true;batch=0;newGroup=rows.length>0;
  if(!queue.length){delivery='';delivered=0}
  emit();
 }
 function stop(){
  if(!active)return;
  active=false;batch=0;
  if(current)current.finish('cancelled');
  else emit();
 }
 function expire(){
  if(active&&!current&&wall()-updated>=idle)stop();
 }
 function clear(){
  if(inFlight)return;
  queue=[];delivery='';delivered=0;batch=0;
  current=null;active=false;rows=[];trimmed=false;groupStart=null;newGroup=false;emit();
 }
 function begin({mode,side=1,add=false,retry=false,requestedAt}){
  expire();
  if(!active||!validMode(mode)||!Number.isInteger(side)||side<1||side>4)return;
  current?.finish('cancelled');
  const tick=clock();
  const start=Number.isFinite(requestedAt)&&requestedAt>=0&&requestedAt<=tick?requestedAt:tick;
  const elapsed=()=>Math.max(0,Math.round(clock()-start));
  const at=Math.max(0,Math.round(wall()-(tick-start)));
  const previous=rows.at(-1);
  const again=previous&&!newGroup&&(retry||(
   previous.side===side&&previous.mode===mode&&!['saved','partial'].includes(previous.outcome)&&
   at>=previous.at&&at-previous.at-previous.elapsedMs<120000));
  const same=previous&&!newGroup&&(add||again);
  const item=same?previous.item:(previous?.item||0)+1;
  if(!same)groupStart=start;
  else if(groupStart===null)groupStart=start-Math.max(0,at-previous.at+previous.itemMs-previous.elapsedMs);
  newGroup=false;
  const row={at,item,side,firstMode:mode,mode,readyMs:null,snapMs:null,frames:0,retries:0,retake:!!again};
  const attempt={
   ready(){if(current===attempt)row.readyMs??=elapsed()},
   mode(next){
    if(current!==attempt||!validMode(next))return;
    row.mode=next;
    if(next!=='food')delete row.priceTag;
   },
   priceTag(accepted){
    if(current===attempt&&row.mode==='food'&&typeof accepted==='boolean')row.priceTag=accepted?'read':'unclear';
   },
   frame(retry){
    if(current!==attempt)return;
    row.frames++;
    if(retry===true)row.retries++;
   },
   snap(){if(current===attempt)row.snapMs??=elapsed()},
   finish(outcome){
    if(current!==attempt)return;
    current=null;
    row.elapsedMs=elapsed();
    row.itemMs=Math.max(row.elapsedMs,Math.round(clock()-groupStart));
    row.outcome=typeof outcome==='string'&&Object.hasOwn(outcomes,outcome)?outcome:'error';
    if(row.priceTag==='read'&&row.outcome!=='saved')row.priceTag='unclear';
    trimmed||=rows.length>=rowLimit;
    rows=[...rows.slice(1-rowLimit),row];
    if(token&&active)batch++;
    emit();
   }
  };
  current=attempt;emit(false);
  return attempt;
 }
 return {getSnapshot:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
  start,stop,clear,expire,begin,pair,disconnect,flush,submit,interrupt(){current?.finish('paused')},newItem(){newGroup=true}};
}

export function testSummary(rows){
 const saved=rows.filter(r=>r.outcome==='saved').map(r=>r.elapsedMs).sort((a,b)=>a-b);
 const mid=Math.floor(saved.length/2);
 return {count:rows.length,saved:saved.length,
  median:saved.length?(saved[mid]+saved[Math.floor((saved.length-1)/2)])/2:null,
  retries:rows.reduce((sum,row)=>sum+row.retries,0),
  retakes:rows.filter(row=>row.retake).length,
  snaps:rows.filter(row=>row.snapMs!==null).length};
}
export function timingCsv(rows){
 const columns=['started_utc','item','side','start_mode','end_mode','outcome','elapsed_ms','camera_ready_ms',
  'frames','auto_retries','retake','snap_still','snap_at_ms','still_processing_ms','item_elapsed_ms'];
 const cleaned=rows.map(clean).filter(Boolean);
 const tagged=cleaned.some(priceTagStatus);
 if(tagged)columns.push('price_tag');
 const lines=cleaned.map(r=>[
  new Date(r.at).toISOString(),r.item,r.side,r.firstMode,r.mode,r.outcome,r.elapsedMs,r.readyMs,
  r.frames,r.retries,+r.retake,+(r.snapMs!==null),r.snapMs,r.snapMs===null?null:r.elapsedMs-r.snapMs,r.itemMs,
  ...(tagged?[r.priceTag]:[])
 ]);
 return [columns,...lines].map(line=>line.join(',')).join('\r\n')+'\r\n';
}
