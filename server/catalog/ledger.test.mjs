import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inventory,targets} from './inventory.mjs';
import {projection,mergeSnapshot} from './service.mjs';
import {candidate,validListing,publishedIndex,checkStatus,receipts} from '../../client/src/utils/productLedger.js';
import {verifiedBatch} from '../../client/src/utils/verifiedBatch.js';
import {reviewedProducts} from '../../client/src/utils/reviewedProducts.js';
import {makers,makerIdentity,supplierFor} from '../../client/src/utils/makerLedger.js';
import {checkCompanies} from '../../client/src/utils/companyCheck.js';
import {partyKey} from '../../client/src/utils/attribution.js';
import {verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {matches,garments} from '../../client/src/utils/garments.js';
import {suggestions} from '../../client/src/utils/scanCatalog.js';
import {shoppingLead} from '../../client/src/utils/shopping.js';
import {worklistCsv} from '../../client/src/utils/worklist.js';

const seed=JSON.parse(readFileSync(new URL('./seed.json',import.meta.url),'utf8'));
const now=Date.now();
const base={checked_at:new Date(now).toISOString(),availability:'available',link:'reachable',
 recall:'no_match',recall_source:'cpsc',recall_since:'2025-12-27',recall_checked_at:new Date(now).toISOString()};
const first=inventory.find(p=>p.maker_id==='known-supply');
const other=inventory.find(p=>p.maker_id===first.maker_id&&p!==first);
const snapshots=Object.fromEntries(inventory.map(p=>[p.sku_id,{...base,product_id:p.merchant_product_id}]));
const policy=projection(snapshots);
const event=(p,update={})=>{
 const f={...verifiedFindings.find(f=>f.disposition==='settlement'),entity_id:p.maker_id,entity:p.maker,slug:p.maker_id,...update};
 f.attribution_key=partyKey(f.event_id,f);
 return f;
};
test('all product cards need dated claims and a known maker. Merchant and SKU IDs remain distinct',()=>{
 assert.ok(makers.length>=25&&inventory.length>=70);
 assert.equal(inventory.length,receipts.length+reviewedProducts.length+verifiedBatch.length);
 assert.equal(new Set(targets.map(p=>p.sku_id)).size,targets.length);
 assert.equal(targets.length,Object.keys(seed).length);
 for(const item of inventory){
  assert.ok(validListing(item),item.name);
  assert.equal(makerIdentity(item.maker).entity_id,item.maker_id);
  assert.ok(Object.hasOwn(seed,item.sku_id));
  if(item.merchant_product_id&&seed[item.sku_id].product_id)assert.equal(item.merchant_product_id,seed[item.sku_id].product_id);
  for(const field of ['material_claims','last_verified','labor_source','material_source','review_status','availability_url','sku_id','maker_id'])
   assert.equal(validListing({...item,[field]:null}),false,field);
 }
});
test('drafts, mismatched merchants, altered materials, missing links and mutable feeds cannot publish',()=>{
 const p=reviewedProducts[0];
 for(const change of [{review_status:'draft'},{maker:'Other'},{maker_id:'unknown'},{product:'https://bad.invalid/thing'},
  {labor_source:'https://example.org/page'},{last_verified:'2024-02-30'},{material_claims:['']},{merchant_product_id:''}]){
  assert.deepEqual(publishedIndex([{...p,...change}],{additional:true}),[]);
 }
 assert.ok(!candidate(first,'',null));
 for(const changed of [{availability_url:other.product},{maker_id:'other'},{material_claims:['other']},{review_status:'draft'}]){
  assert.ok(!candidate(first,'',{items:{[first.sku_id]:{...policy.items[first.sku_id],...changed}}}));
 }
 assert.ok(!candidate(first,'KNOWN SUPPLY',policy));
 assert.ok(!publishedIndex([{...first,review_status:'draft'}]).length);
});
test('single-party gate agrees with Pro and does not count a victim, claimant, dismissal or another party as culpable',()=>{
 for(const [change,display,hold] of [[{},1,true],[{disposition:'dismissed'},1,false],[{actor_role:'victim'},0,false],
  [{actor_role:'plaintiff'},0,false],[{review_status:'draft'},0,false],[{entity_id:'executive',slug:'executive',actor_scope:'individual_executive'},0,false]]){
  const findings=[event(first,change)];
  const {rows}=checkCompanies([first.maker],[],{relationships:[],findings,filings:{}});
  assert.equal(rows[0].findings.length,display);
  assert.equal(!candidate(first,'',{...policy,findings}),hold);
 }
 const relationships=[{brand:first.maker,aliases:[],group:'Shared Inc.'},{brand:'Original',aliases:[],group:'Shared Inc.'}];
 assert.ok(!candidate(first,'Original',{...policy,relationships}));
});
test('supplier and recall holds are local to linked items. One unresolved listing does not remove a maker',()=>{
 const f=event(first,{actor_role:'recalling_firm',disposition:'recall',item_ids:[first.sku_id]});
 assert.ok(!candidate(first,'',{...policy,findings:[f]}));
 assert.ok(candidate(other,'',{...policy,findings:[f]}));
 const supplier=supplierFor(first);
 assert.ok(supplier&&!supplierFor(other));
 const finding=event(first,{entity_id:supplier.entity_id,slug:supplier.entity_id,actor_scope:'supplier'});
 assert.ok(!candidate(first,'',{...policy,findings:[finding]}));
 assert.ok(candidate(other,'',{...policy,findings:[finding]}));
});
test('stale and missing checks cannot advertise stock or enable a pickup. Negative evidence survives an outage',()=>{
 assert.ok(checkStatus(base).nearby);
 assert.ok(!checkStatus({...base,recall:'unknown'}).nearby);
 assert.ok(!checkStatus({...base,availability:'unknown'}).stock);
 assert.ok(!checkStatus(base,now+86400001).nearby);
 const failed={availability:'unknown',link:'unknown',recall:'unknown'};
 for(const patch of [{availability:'gone'},{availability:'sold_out'},{recall:'review'}]){
  const bad={...base,...patch};
  assert.equal(checkStatus(mergeSnapshot(bad,failed)),null);
  const api=projection({...snapshots,[first.sku_id]:bad});
  assert.ok(!api.items[first.sku_id]&&api.items[other.sku_id]);
 }
 assert.equal(mergeSnapshot({...base,product_id:'5'},{...base,product_id:'6'}).availability,'review');
 assert.equal(mergeSnapshot({...base,recall:'review'},base).recall,'review');
});
test('a withdrawn listing is excluded from scanning, Pro exports and specific color options',()=>{
 const p=shoppingLead('Tide',undefined,undefined,policy).product;
 const hidden=projection({...snapshots,[p.sku_id]:{...base,recall:'review'}});
 assert.ok(!shoppingLead('Tide',undefined,undefined,hidden));
 const report=checkCompanies(['Tide'],[],{relationships:[{brand:'Tide',group:'Group',aliases:[],sources:[]}],filings:{},findings:[]});
 assert.ok(!worklistCsv(report,'today',hidden).includes(p.product));
 const input={kind:'Hoodie',color:'black',tag:'100% cotton'};
 const top=matches(input,policy)[0];
 const noSize=projection({...snapshots,[top.sku_id]:{...base,available_variants:['123']}});
 assert.ok(!matches(input,noSize).some(p=>p.sku_id===top.sku_id));
 assert.ok(garments.every(g=>candidate(g,'',policy)));
});
test('the reviewed feed supplies real food, apparel and cleaning options and no raw vendor rows',()=>{
 for(const q of ['almonds','cashews','chai tea','dried mango','sweater','foaming hand soap','stain remover','all purpose cleaner','Ethiopian coffee'])
  assert.ok(shoppingLead(q,undefined,undefined,policy),q);
 assert.ok(suggestions('laundry booster','',policy).every(p=>p.name.includes('booster')));
 assert.ok(!shoppingLead('salted almonds',undefined,undefined,policy));
 const live=projection(seed);
 assert.ok(Object.keys(live.items).length<=targets.length);
 for(const [id,s] of Object.entries(seed))if(['gone','sold_out','review'].includes(s.availability)||s.recall==='review')assert.ok(!live.items[id]);
 assert.doesNotMatch(JSON.stringify(live),/review-queue|merchant_sku|source_receipt|unresolved_vendor/);
});

import {companyScreen} from '../../client/src/utils/productLedger.js';
import {directory} from './directory.mjs';
test('the exact same Treasury name flag is a hold for swaps and a verification lead in Pro',()=>{
 const names=directory.map(e=>e.entity_id);
 assert.equal(new Set(names).size,names.length);
 assert.ok(makers.every(m=>names.includes(m.entity_id)));
 const treasury={status:'ok',checked_ids:names,checked_at:new Date().toISOString(),reviews:[first.maker_id]};
 const before={...policy,treasury};
 assert.equal(candidate(first,'Nike',before),undefined);
 assert.ok(!projection(snapshots,Date.now(),treasury).items[first.sku_id]);
 const row=checkCompanies([first.maker],[],{relationships:[],findings:[],filings:{}}).rows[0];
 assert.equal(companyScreen(row,before)[0].result,'review');
 assert.equal(companyScreen(row,{treasury:{...treasury,status:'unknown',reviews:[]}})[0].result,'unknown');
 assert.ok(!row.findings.length);
});
