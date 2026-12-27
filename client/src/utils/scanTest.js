// Timing only. Neither camera results nor product identifiers enter this API.
// Elapsed times use a monotonic clock. Wall time is for labels and expiry.
const key='ethicalalt.scan-timing.v1';
export const rowLimit=150;
const idle=2*60*60*1000;
const modes=['company','vegan','ingredients','materials','clothing'];
export const outcomes={
 saved:'Saved',partial:'Partial read',stopped:'Stopped',denied:'Camera blocked',
 error:'Read error',paused:'Paused',timeout:'Timed out',cancelled:'Cancelled',
 duplicate:'Same side',mismatch:'Different item',unreadable:'No reading'
};
const number=n=>Number.isSafeInteger(n)&&n>=0;
const validMode=m=>modes.includes(m);
function clean(row){
 if(!row||!validMode(row.mode)||!validMode(row.firstMode)||typeof row.outcome!=='string'||
  !Object.hasOwn(outcomes,row.outcome)||![row.at,row.item,row.side,row.elapsedMs,row.itemMs,row.frames,row.retries].every(number)||
  row.at>8640000000000000||row.item<1||row.side<1||row.side>4||row.retries>row.frames||
  ![row.readyMs,row.snapMs].every(n=>n===null||number(n)&&n<=row.elapsedMs))return null;
 const {at,item,side,mode,firstMode,elapsedMs,itemMs,readyMs,snapMs,frames,retries,outcome}=row;
 return {at,item,side,mode,firstMode,elapsedMs,itemMs,readyMs,snapMs,frames,retries,retake:row.retake===true,outcome};
}

export function createScanTest({clock=()=>performance.now(),wall=()=>Date.now(),storage}={}){
 const listeners=new Set();
 let active=false,rows=[],temporary=false,updated=0,trimmed=false;
 let current=null,groupStart=null,newGroup=false;
 const now=wall();
 try{
  storage??=window.localStorage;
  const raw=storage.getItem(key);
  if(raw){
   const saved=JSON.parse(raw);
   if(Array.isArray(saved?.rows))rows=saved.rows.slice(-rowLimit).map(clean).filter(Boolean);
   updated=number(saved?.updated)?saved.updated:0;
   active=saved?.active===true&&now>=updated&&now-updated<idle;
   trimmed=saved?.trimmed===true;
  }
 }catch{temporary=true}
 let state={active,rows,temporary,trimmed,busy:false};
 function emit(write=true){
  if(write){
   updated=wall();
   try{
    if(!active&&!rows.length)storage.removeItem(key);
    else storage.setItem(key,JSON.stringify({active,rows,updated,trimmed}));
    temporary=false;
   }catch{temporary=true}
  }
  state={active,rows,temporary,trimmed,busy:!!current};
  for(const listener of listeners)listener();
 }
 function start(){
  if(active)return;
  active=true;newGroup=rows.length>0;emit();
 }
 function stop(){
  if(!active)return;
  active=false;
  if(current)current.finish('cancelled');
  else emit();
 }
 function expire(){
  if(active&&!current&&wall()-updated>=idle)stop();
 }
 function clear(){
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
   mode(next){if(current===attempt&&validMode(next))row.mode=next},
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
    trimmed||=rows.length>=rowLimit;
    rows=[...rows.slice(1-rowLimit),row];
    emit();
   }
  };
  current=attempt;emit(false);
  return attempt;
 }
 return {getSnapshot:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
  start,stop,clear,expire,begin,interrupt(){current?.finish('paused')},newItem(){newGroup=true}};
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
 const lines=rows.map(clean).filter(Boolean).map(r=>[
  new Date(r.at).toISOString(),r.item,r.side,r.firstMode,r.mode,r.outcome,r.elapsedMs,r.readyMs,
  r.frames,r.retries,+r.retake,+(r.snapMs!==null),r.snapMs,r.snapMs===null?null:r.elapsedMs-r.snapMs,r.itemMs
 ]);
 return [columns,...lines].map(line=>line.join(',')).join('\r\n')+'\r\n';
}
