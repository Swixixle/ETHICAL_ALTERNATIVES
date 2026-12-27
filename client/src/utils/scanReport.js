// Shared wire format. No absolute scan times, free text, device data or product identifiers.
export const rowLimit=150;
export const modes=['company','food','vegan','ingredients','materials','clothing'];
export const outcomes={
 saved:'Saved',partial:'Partial read',stopped:'Stopped',denied:'Camera blocked',
 error:'Read error',paused:'Paused',timeout:'Timed out',cancelled:'Cancelled',
 duplicate:'Same side',mismatch:'Different item',unreadable:'No reading'
};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const exact=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
 Object.keys(obj).length===fields.length&&fields.every(k=>Object.hasOwn(obj,k));
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const columns=['item','side','firstMode','mode','elapsedMs','itemMs','readyMs','snapMs','frames','retries','retake','outcome'];
const priceColumns=[...columns,'priceTag'];
// Missing means no cue was recorded, including reports from older clients.
export function priceTagStatus(r){
 if(r?.mode!=='food'||!Object.hasOwn(r,'priceTag'))return;
 if(r.priceTag==='unclear'||(r.priceTag==='read'&&r.outcome==='saved'))return r.priceTag;
}
function valid(r){
 return (exact(r,columns)||(exact(r,priceColumns)&&!!priceTagStatus(r)))&&
  count(r.item,rowLimit)&&r.item>0&&count(r.side,4)&&r.side>0&&
  modes.includes(r.mode)&&modes.includes(r.firstMode)&&typeof r.outcome==='string'&&Object.hasOwn(outcomes,r.outcome)&&
  typeof r.retake==='boolean'&&count(r.frames,100000)&&count(r.retries,r.frames)&&
  count(r.itemMs,86400000)&&count(r.elapsedMs,r.itemMs)&&
  [r.readyMs,r.snapMs].every(ms=>ms===null||count(ms,r.elapsedMs));
}
export function validReport(report){
 return exact(report,['id','trimmed','rows'])&&typeof report.id==='string'&&uuid.test(report.id)&&
  typeof report.trimmed==='boolean'&&Array.isArray(report.rows)&&report.rows.length>0&&report.rows.length<=rowLimit&&
  report.rows.every(valid);
}
export function makeReport(rows,trimmed,id){
 const items=new Map();
 return {id,trimmed,rows:rows.map(row=>{
  if(!items.has(row.item))items.set(row.item,items.size+1);
  const fields=priceTagStatus(row)?priceColumns:columns;
  return {...Object.fromEntries(fields.map(k=>[k,row[k]])),item:items.get(row.item)};
 })};
}
export async function deliver(report,token,send=globalThis.fetch){
 if(!validReport(report))return 'invalid';
 try{
  const result=await send('/api/scan-reports',{method:'POST',mode:'same-origin',credentials:'omit',
   redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',keepalive:true,
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify(report),signal:AbortSignal.timeout(20000)});
  if(result.status===403)return 'pair';
  if(result.status===400||result.status===413)return 'invalid';
  if(result.ok&&(await result.json()).accepted===report.id)return 'sent';
 }catch{/* Keep the original report ID for a retry after a lost response. */}
 return 'pending';
}
