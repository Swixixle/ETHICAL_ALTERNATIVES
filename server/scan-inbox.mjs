import {checkpointStore} from './catalog/fda-checkpoint.mjs';

const path='/scan-tests/reports-v1.json';
const maxReports=24,maxBytes=999999,maxWrites=4;
const bytes=value=>Buffer.byteLength(JSON.stringify(value));
const reportShape=r=>typeof r?.id==='string'&&r.id.length>0&&Array.isArray(r.rows)&&typeof r.trimmed==='boolean';
const dated=r=>typeof r.receivedAt==='string'&&Number.isFinite(Date.parse(r.receivedAt))&&
 new Date(r.receivedAt).toISOString()===r.receivedAt;
const unavailable=()=>Error('Scan report storage unavailable');

function storedReports(saved){
 if(!saved)return [];
 const {data,etag}=saved,reports=data?.reports;
 // Never overwrite a broken or newer format with a fresh object.
 if(!etag||data?.version!==1||!Array.isArray(reports)||reports.length>maxReports||
    !reports.every(r=>reportShape(r)&&dated(r))||new Set(reports.map(r=>r.id)).size!==reports.length)
  throw unavailable();
 return reports;
}

// The route validates the timing rows. Storage never receives a camera
// image, a request object, device metadata or a user-selected storage key.
export function createInbox({env=process.env,send=globalThis.fetch,now=Date.now}={}){
 let store;
 try{store=checkpointStore(env,send,path)}catch{/* Keep the rest of the site available. */}
 return async function save(report){
  try{
   if(!store||!reportShape(report))throw unavailable();
   const {id,rows,trimmed}=report;
   const entry={id,receivedAt:new Date(now()).toISOString(),rows:structuredClone(rows),trimmed};
   if(bytes({version:1,reports:[entry]})>maxBytes)throw unavailable();
   for(let writes=0;writes<=maxWrites;writes++){
    const saved=await store.read();
    const previous=storedReports(saved);
    // A timed-out PUT may already have succeeded. Even after the final
    // attempt, check the durable copy before reporting a failure.
    if(previous.some(r=>r.id===id))return;
    if(writes===maxWrites)throw unavailable();
    const reports=[...previous.slice(1-maxReports),entry];
    const data={version:1,reports};
    while(bytes(data)>maxBytes)reports.shift();
    try{
     await store.write(data,saved?.etag??null);
     return;
    }catch(error){
     // Re-read after concurrent replacements, transport failures and
     // ambiguous acknowledgements. Do not retry rejected credentials.
     const status=error?.status;
     if(status>=400&&status<500&&![408,409,412].includes(status))throw error;
    }
   }
  }catch{
   // Transport and JSON errors can contain fragments of private data.
   throw unavailable();
  }
 };
}
