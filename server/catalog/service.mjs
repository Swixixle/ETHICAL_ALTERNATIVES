import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {makers,supplierFor} from '../../client/src/utils/makerLedger.js';
import {candidate,screeningIds,checkStatus,fresh,makerCheck,nameScreen} from '../../client/src/utils/productLedger.js';
import {checkStock,checkRecalls} from './monitor.mjs';
import {refreshFda} from './fda-notices.mjs';
import {checkpointStore,runFdaQueue} from './fda-checkpoint.mjs';
import {refreshUsda} from './usda-notices.mjs';
import {screenTreasury} from './treasury.mjs';
import {directory} from './directory.mjs';
import {inventory,targets} from './inventory.mjs';

const seed=JSON.parse(readFileSync(new URL('./seed.json',import.meta.url),'utf8'));
const treasurySeed=JSON.parse(readFileSync(new URL('./treasury-seed.json',import.meta.url),'utf8'));
const codeSeed=JSON.parse(readFileSync(new URL('./consumer-codes.json',import.meta.url),'utf8'));
const publicSeeds=Object.fromEntries(['fda','usda'].map(k=>[k,JSON.parse(readFileSync(new URL('./'+k+'-notices.json',import.meta.url),'utf8'))]));
const hour=3600000;
export function publicSnapshot(data){
 return Object.fromEntries(Object.entries(data).map(([k,{agency,checked_at,since,until,notices,pending,eligible}])=>
  [k,{agency,checked_at,since,until,notices,pending,eligible}]));
}
const phases={
 availability:['availability','link','checked_at','available_variants','available_colors','product_id','specification'],
 recall:['recall','recall_source','recall_since','recall_until','recall_checked_at','recall_url','recall_date'],
 history:['history','history_source','history_since','history_until','history_checked_at','history_count','history_date','history_url']
};
// Keep independent clocks and never erase a hold on a transient failure.
// A source can remove its own stock flag, but not a pending identity review.
export function mergeSnapshot(old={},next={}){
 const out={...old};
 for(const [key,fields] of Object.entries(phases)){
  if(!next[key]||old[key]==='review'||(next[key]==='unknown'&&old[key]&&old[key]!=='unknown'))continue;
  for(const field of fields){
   if(Object.hasOwn(next,field))out[field]=next[field];
   else delete out[field];
  }
 }
 if(old.product_id&&next.product_id&&old.product_id!==next.product_id)out.availability='review';
 return out;
}
export function mergeTreasury(previous,next){
 if(next?.status!=='ok')return previous;
 const union=k=>[...new Set([...(previous?.[k]||[]),...(next[k]||[])])];
 const reviews=union('reviews');
 return {...next,checked_ids:directory.map(e=>e.entity_id),reviews,possible:union('possible').filter(id=>!reviews.includes(id))};
}

export function exclusion(p,s,treasury,now=Date.now()){
 if(!candidate(p,''))return 'attribution_hold';
 const ids=screeningIds(p);
 const checks=ids.map(id=>nameScreen(treasury,id,now));
 if(checks.some(x=>x==='review'||x==='possible'))return 'identity_review';
 if(!s)return 'missing_observation';
 if(s.recall==='review')return 'recall_review';
 if(s.availability==='review'||p.merchant_product_id&&s.product_id&&p.merchant_product_id!==s.product_id)return 'listing_review';
 if(s.availability==='gone'||s.link==='gone')return 'broken_link';
 if(s.availability==='sold_out')return 'sold_out';
 if(p.verification==='feed'){
  if(checks.includes('unknown'))return 'organization_check_due';
  const flags=checkStatus(s,now);
  if(!flags?.stock)return 'stock_check_due';
  if(!flags.screened||s.recall_source!==(p.category==='food'?'openfda':'cpsc'))return 'recall_check_due';
  if(!s.product_id||p.specification!==s.specification)return 'specification_review';
  if(!s.available_variants?.some(v=>p.eligible_variants.includes(v)))return 'no_approved_option_in_stock';
 }
}

export function projection(states,now=Date.now(),treasury=treasurySeed,onDecision){
 const items=Object.create(null),active=new Set(),excluded={};
 for(const p of inventory){
  const status=states[p.sku_id],reason=exclusion(p,status,treasury,now);
  onDecision?.(p.sku_id,reason||'listed');
  if(reason){excluded[reason]=(excluded[reason]||0)+1;continue}
  const {sku_id,maker_id,merchant_product_id,name,availability_url,material_source,material_claims,category,last_verified,labor_source,review_status}=p;
  const snapshot={...status};
  delete snapshot.specification;
  if(!fresh(snapshot.checked_at,now)){
   snapshot.availability='unknown';snapshot.link='unknown';
   delete snapshot.available_variants;delete snapshot.available_colors;
  }
  if(!fresh(snapshot.recall_checked_at,now))snapshot.recall='unknown';
  if(!Number.isFinite(Date.parse(snapshot.history_checked_at))||Math.abs(now-Date.parse(snapshot.history_checked_at))>7*24*hour){
   snapshot.history='unknown';snapshot.history_count=null;
   delete snapshot.history_date;delete snapshot.history_url;
  }
  if(p.verification==='feed'){
   snapshot.available_variants=snapshot.available_variants.filter(id=>p.eligible_variants.includes(id));
   delete snapshot.available_colors;
  }
  items[sku_id]={sku_id,maker_id,merchant_product_id,supplier:supplierFor(p),name,availability_url,material_source,material_claims,
   category,last_verified,labor_source,review_status,status:snapshot,...(p.verification&&{
    verification:p.verification,specification:p.specification,eligible_variants:p.eligible_variants})};
  active.add(maker_id);
 }
 const activeMakers=makers.filter(m=>active.has(m.entity_id)).map(m=>{
  const {group,actions}=makerCheck(m);
  return {...m,group:group||null,action_keys:actions.map(f=>f.attribution_key)};
 });
 return {version:1,treasury,excluded,scope:'Online listings only. US recall leads from the preceding 365 days are held for review. The previous two years are context. Checks can miss records.',
  makers:activeMakers,items};
}

const elapsed=(stamp,now)=>Number.isFinite(Date.parse(stamp))?now-Date.parse(stamp):Infinity;
// A small per-shop budget prevents a large shop consuming another's turn.
// Low-stock options get a shorter interval. Failed attempts never renew evidence.
export function dueStock(list,state,attempts,now=Date.now(),limit=10){
 const groups=new Map();
 for(const t of list){
  const s=state[t.sku_id],age=elapsed(s?.checked_at,now);
  const period=s?.availability==='unknown'?4:s?.availability==='available'&&s.available_variants?.length<=3?6:12;
  if(age<period*hour||now-(attempts.get(t.sku_id)??-Infinity)<hour)continue;
  const site=new URL(t.availability_url).origin;
  if(!groups.has(site))groups.set(site,[]);
  groups.get(site).push({t,age});
 }
 return [...groups].flatMap(([,entries])=>entries.sort((a,b)=>b.age-a.age).slice(0,limit).map(e=>e.t));
}

export function catalogService(app,{refresh=true,stock=checkStock,recalls=checkRecalls,screen=screenTreasury}={}){
 const publicNotices={...publicSeeds};
 // Read once on boot and again when due. Catalog requests never initiate
 // a crawl or wait for a batch. A failed restore leaves the bundled leads
 // available for display and retries without overwriting remote state.
 let nextFda=0,restored;
 const durable=refresh&&Object.keys(process.env).some(key=>key.startsWith('EA_FDA_'));
 const ready=durable?new Promise(resolve=>{restored=resolve}):null;
 async function resumeFda(){
  const publish=snapshot=>{
   publicNotices.fda=snapshot;
   cache=null;
   restored();
  };
  try{
   const store=checkpointStore();
   if(!store)throw Error('Missing FDA storage configuration');
   nextFda=await runFdaQueue({previous:publicNotices.fda,store,publish});
  }catch(error){
   // Never log credential material or SDK request/response bodies.
   console.warn('FDA checkpoint unavailable',/^FDA checkpoint (?:GET|PUT) failed \(\d+\)$/.test(error.message)?error.message:'retry scheduled');
  }finally{restored()}
 }
 const state={...seed},attempts=new Map(),last=new Map(),running=new Set(),decisions=new Map();
 let treasury=treasurySeed,consumerCodes=codeSeed,cache;
 function current(){
  const now=Date.now();
  if(!cache||now-cache.at>=30000){
   cache={at:now,data:projection(state,now,treasury,(sku,reason)=>{
    const before=decisions.get(sku);
    if(before!==reason&&(before||reason!=='listed'))console.log('Catalog decision',JSON.stringify({sku,reason,at:new Date(now)}));
    decisions.set(sku,reason);
   })};
   cache.data.consumerCodes=consumerCodes;
   cache.data.publicNotices=publicSnapshot(publicNotices);
  }
  return cache.data;
 }
 const update=(id,s)=>{state[id]=mergeSnapshot(state[id],s);cache=null};
 function schedule(key,wait,job){
  if(running.has(key)||Date.now()-(last.get(key)??-Infinity)<wait)return;
  running.add(key);last.set(key,Date.now());
  void Promise.resolve().then(job).catch(()=>console.warn('Catalog refresh interrupted',key))
   .finally(()=>{running.delete(key);current()});
 }
 function tick(){
  if(!refresh)return;
  const now=Date.now();
  // Each source keeps its own last good snapshot. No on-demand barcode requests.
  for(const [key,fetchIndex] of [['fda',refreshFda],['usda',refreshUsda]]){
   if(key==='fda'&&durable){
    if(now>=nextFda)schedule('notices-fda',5*60000,resumeFda);
    continue;
   }
   const previous=publicNotices[key];
   const due=key==='fda'&&previous.pending>0?2:24;
   if(elapsed(previous.checked_at,now)>=due*hour)schedule('notices-'+key,hour,async()=>{
    const next=await fetchIndex(previous);
    if(next!==previous){publicNotices[key]=next;cache=null}
   });
  }
  if(elapsed(treasury.checked_at,now)>=12*hour)
   schedule('treasury',hour,async()=>{treasury=mergeTreasury(treasury,await screen(directory));cache=null});
  for(const [key,period] of [['recall',12],['history',72]]){
   if(!targets.some(t=>elapsed(state[t.sku_id]?.[key+'_checked_at'],now)>=period*hour))continue;
   schedule(key,hour,async()=>{
    const result=await recalls(targets,key==='history'?{historyOnly:true}:{
     includeHistory:false,onConsumerCodes:data=>{consumerCodes=data;cache=null}
    });
    for(const [id,s] of Object.entries(result))update(id,s);
   });
  }
  schedule('stock',60000,async()=>{
   const batch=dueStock(targets,state,attempts,now);
   if(!batch.length)return;
   for(const t of batch)attempts.set(t.sku_id,now);
   await stock(batch,{spacingMs:500,onStatus:update});
  });
 }
 app.get('/api/v1/catalog',async (req,res)=>{
  if(ready)await ready;
  const data=current();
  res.set('Cache-Control','no-store').vary('Accept-Encoding');
  if(req.acceptsEncodings('gzip','identity')==='gzip'){
   cache.zip??=gzipSync(JSON.stringify(data),{level:4});
   res.type('json').set('Content-Encoding','gzip').send(cache.zip);
  }else res.json(data);
 });
 if(refresh){
  current();tick();
  setInterval(tick,5*60000).unref();
 }
}
