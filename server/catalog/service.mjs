import {readFileSync} from 'node:fs';
import {makers,supplierFor} from '../../client/src/utils/makerLedger.js';
import {candidate,checkStatus,fresh,makerCheck} from '../../client/src/utils/productLedger.js';
import {checkCatalog} from './monitor.mjs';
import {screenTreasury} from './treasury.mjs';
import {directory} from './directory.mjs';
import {inventory,targets} from './inventory.mjs';

const seed=JSON.parse(readFileSync(new URL('./seed.json',import.meta.url),'utf8'));
const treasurySeed=JSON.parse(readFileSync(new URL('./treasury-seed.json',import.meta.url),'utf8'));
const interval=12*3600000;
const copy=(out,from,fields)=>{
 for(const key of fields){
  if(Object.hasOwn(from,key))out[key]=from[key];
  else delete out[key];
 }
};
// Partial failures cannot convert a hold into an approval or reset the
// timestamp on a previous positive. Agency and merchant clocks are separate.
export function mergeSnapshot(old={},next={}){
 const out={...next};
 if(next.availability==='unknown'&&old.availability&&old.availability!=='unknown'){
  copy(out,old,['availability','link','checked_at','available_variants','available_colors','product_id']);
 }
 if(old.recall==='review'||(next.recall==='unknown'&&old.recall)){
  copy(out,old,['recall','recall_source','recall_since','recall_checked_at','recall_url']);
 }
 // Do not let a recycled storefront URL inherit a prior editorial review.
 if(old.availability==='review'||(old.product_id&&next.product_id&&old.product_id!==next.product_id))
  out.availability='review';
 return out;
}

export function projection(states,now=Date.now(),treasury=treasurySeed){
 const items=Object.create(null),active=new Set();
 for(const p of inventory){
  if(treasury.reviews.includes(p.maker_id)||treasury.reviews.includes(supplierFor(p)?.entity_id))continue;
  const status=states[p.sku_id];
  if(!status||!checkStatus(status,now)||!candidate(p,''))continue;
  if(p.merchant_product_id&&status.product_id&&p.merchant_product_id!==status.product_id)continue;
  const {sku_id,maker_id,merchant_product_id,name,availability_url,material_source,material_claims,category,last_verified,labor_source,review_status}=p;
  const snapshot={...status};
  // A stale online offer is never exported as current.
  if(!fresh(snapshot.checked_at,now)){
   snapshot.availability='unknown';snapshot.link='unknown';
   delete snapshot.available_variants;delete snapshot.available_colors;
  }
  if(!fresh(snapshot.recall_checked_at,now))snapshot.recall='unknown';
  items[sku_id]={sku_id,maker_id,merchant_product_id,supplier:supplierFor(p),name,availability_url,material_source,material_claims,
   category,last_verified,labor_source,review_status,status:snapshot};
  active.add(maker_id);
 }
 const activeMakers=makers.filter(m=>active.has(m.entity_id)).map(m=>{
  const {group,actions}=makerCheck(m);
  return {...m,group:group||null,action_keys:actions.map(f=>f.attribution_key)};
 });
 return {version:1,treasury,scope:'Selected listings. Availability is online only. US recall screen covers the preceding 365 days and may miss a notice.',
  makers:activeMakers,items};
}

export function catalogService(app,{refresh=true,monitor=checkCatalog}={}){
 let state=seed,treasury=treasurySeed,running=false,lastRun=0;
 const tick=async()=>{
  if(running||!refresh||Date.now()-lastRun<interval)return;
  running=true;
  lastRun=Date.now();
  try{
   const [result,check]=await Promise.all([monitor(targets),screenTreasury(directory)]);
   if(check.status==='ok'){
    treasury={...check,checked_ids:directory.map(e=>e.entity_id),
     reviews:[...new Set([...treasury.reviews,...check.reviews])]};
   }
   const next={...state};
   for(const [id,s] of Object.entries(result))next[id]=mergeSnapshot(state[id],s);
   state=next;
   const counts={};
   for(const s of Object.values(state)){
    const k=s.availability+'/'+s.recall;
    counts[k]=(counts[k]||0)+1;
   }
   console.log('Catalog check finished',counts);
  }catch{console.warn('Catalog check interrupted. Keeping earlier timestamps.')}
  finally{running=false}
 };
 app.get('/api/v1/catalog',(_,res)=>{
  void tick();
  res.set('Cache-Control','no-store');
  res.json(projection(state,Date.now(),treasury));
 });
 if(refresh){
  void tick();
  setInterval(tick,interval).unref();
 }
}
