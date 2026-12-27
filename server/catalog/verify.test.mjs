import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collect} from './import.mjs';
import {recheck} from './recheck.mjs';
import {prepare,reviewBatch,evaluate} from './verify.mjs';
import {specification,checkStock} from './monitor.mjs';
import {mergeSnapshot,mergeTreasury,dueStock,projection,exclusion} from './service.mjs';
import {inventory} from './inventory.mjs';
import {candidate} from '../../client/src/utils/productLedger.js';
const product={id:18,title:'Unisex tee - Black',handle:'test-tee',vendor:'KNOWN SUPPLY',
 body_html:'<ul><li>95% Organic Cotton / 5% Spandex</li></ul>',product_type:'T-Shirt',
 options:[{name:'Size',values:['S','M'],position:1}],variants:[
  {id:201,product_id:18,title:'S',option1:'S',available:true},
  {id:202,product_id:18,title:'M',option1:'M',available:false}]};
const makerId='known-supply';
const response=(p=product)=>async()=>Response.json({products:[p]});
const stamp=new Date().toISOString();
const screen={status:'ok',checked_at:stamp,checked_ids:[makerId],reviews:[],possible:[]};
const status={availability:'available',link:'reachable',product_id:'18',available_variants:['201','202'],checked_at:stamp,
 recall:'no_match',recall_source:'cpsc',recall_since:'2025-12-27',recall_checked_at:stamp,specification:specification(product)};
async function fixture(original=product,replay=original){
 const queue=await collect({makerId,fetcher:response(original)});
 const data=await recheck(queue,response(replay));
 return prepare(queue,data,[])[0];
}
test('two size SKUs become one sourced listing, only stock in both observations is approved',async()=>{
 const job=await fixture();
 const result=reviewBatch([job],{[job.row.product_id]:status},screen);
 assert.equal(result.rows[0].verdict,'publish');
 assert.equal(result.approved.length,1);
 assert.deepEqual(result.approved[0].eligible_variants,['201']);
 assert.deepEqual(result.approved[0].material_claims,['95% organic cotton','5% spandex']);
 assert.equal(result.rows[0].variant_count,2);
 assert.ok(result.rows[0].source.sha256);
 assert.ok(!/body_html|merchant_sku|evidence/.test(JSON.stringify(result.approved)));
});
test('no new identities, partners, materials or origins inherit an existing approval',async()=>{
 for(const patch of [{vendor:'Named seller'},{handle:'other'},{variants:product.variants.slice(0,1)}]){
  const job=await fixture(product,{...product,...patch});
  assert.equal(evaluate(job,status,screen).verdict,'review');
 }
 for(const name of ['Origin','Material','Certification','Style']){
  const p={...product,options:[{...product.options[0],name}]};
  assert.equal(evaluate(await fixture(p),status,screen).reason,'variant_dependent');
 }
 const joint={...product,title:'Unisex Tee x Another Maker'};
 assert.equal(evaluate(await fixture(joint),status,screen).reason,'confirm_partner_identity');
 const changed=await fixture({...product,body_html:'<li>100% cotton</li>'});
 assert.equal(evaluate(changed,status,screen).reason,'specification_changed');
 assert.equal(evaluate(await fixture({...product,body_html:''}),status,screen).verdict,'waiting');
});
test('live checks cannot turn pending, stale, conflicting or missing evidence into an approval',async()=>{
 const job=await fixture();
 for(const [patch,expected] of [[{availability:'sold_out'},'excluded'],[{link:'gone'},'excluded'],
  [{recall:'review'},'review'],[{recall:'unknown'},'retry'],[{product_id:'99'},'review'],
  [{available_variants:['999']},'review'],[{checked_at:'2000-01-01'},'retry'],[{specification:null},'retry'],
  [{history:'possible'},'publish'],[{history:'unknown'},'publish']]){
  assert.equal(evaluate(job,{...status,...patch},screen).verdict,expected,JSON.stringify(patch));
 }
 for(const [patch,verdict] of [[{reviews:[makerId]},'review'],[{possible:[makerId]},'review'],[{checked_ids:[]},'retry']])
  assert.equal(evaluate(job,status,{...screen,...patch}).verdict,verdict);
});
test('only approved receipt routes are fetched',async()=>{
 const q=await collect({makerId,fetcher:response()});
 for(const url of ['https://example.net/products.json?limit=10&page=1','https://knownsupply.com/products/example','https://knownsupply.com/products.json?limit=10&page=21']){
  let sent=false;
  await assert.rejects(()=>recheck({...q,receipts:[{...q.receipts[0],source_url:url}]},()=>{sent=true}));
  assert.equal(sent,false);
 }
});
test('a live product check preserves the specification on restock and holds drift',async()=>{
 const target={sku_id:'test',availability_url:'https://knownsupply.com/products/test-tee',
  origins:['https://knownsupply.com'],product_id:'18',specification:specification(product)};
 for(const [description,expected] of [[product.body_html,'available'],['New fabric','review']]){
  const next={...product,body_html:undefined,description,variants:product.variants.map(v=>({...v,available:true}))};
  const {test:s}=await checkStock([target],{spacingMs:0,fetcher:async url=>url.endsWith('.js')?Response.json(next):new Response('ok')});
  assert.equal(s.availability,expected);
  if(expected==='available')assert.equal(s.specification,target.specification);
 }
});
test('independent observations keep prior holds and do not reset unrelated timestamps',()=>{
 const held={...status,history:'possible',history_url:'https://www.cpsc.gov/Recalls/example',recall:'review'};
 const next=mergeSnapshot(held,{history:'no_match',history_count:0});
 assert.equal(next.recall,'review');
 assert.equal(next.checked_at,held.checked_at);
 assert.equal(next.history_url,undefined);
 assert.equal(mergeSnapshot(next,{recall:'no_match'}).recall,'review');
 assert.equal(mergeSnapshot(next,{availability:'unknown',checked_at:'later'}).checked_at,held.checked_at);
 assert.ok(mergeTreasury({...screen,possible:[makerId]},screen).possible.includes(makerId));
});
test('stock refreshes limit each site separately and respect tier freshness and cooldown',()=>{
 const now=Date.now(),list=['a','b','c','d','e'].map((sku_id,i)=>({sku_id,availability_url:'https://'+(i<2?'one':'two')+'.test/product'}));
 const snapshot=hours=>({...status,checked_at:new Date(now-hours*3600000).toISOString()});
 const state={a:snapshot(7),b:snapshot(11),c:snapshot(3),d:{...snapshot(7),available_variants:['1','2','3','4']},e:snapshot(13)};
 assert.deepEqual(dueStock(list,state,new Map(),now,1).map(t=>t.sku_id),['b','e']);
 assert.deepEqual(dueStock(list,state,new Map([['b',now]]),now,1).map(t=>t.sku_id),['a','e']);
});
test('public feed, scanner and variant links use identical exclusions, including stale or replaced variants',()=>{
 const seed=JSON.parse(readFileSync(new URL('./seed.json',import.meta.url)));
 const treasury=JSON.parse(readFileSync(new URL('./treasury-seed.json',import.meta.url)));
 const now=Date.parse(treasury.checked_at);
 const p=inventory.find(p=>p.verification==='feed'&&seed[p.sku_id].availability==='available');
 assert.ok(p);
 const s=seed[p.sku_id];
 const policy=projection(seed,now,treasury);
 const match=candidate(p,'',policy,now);
 assert.ok(match?.offer_url);
 assert.ok(p.eligible_variants.includes(new URL(match.offer_url).searchParams.get('variant')));
 assert.equal(exclusion(p,{...s,available_variants:['999']},treasury,now),'no_approved_option_in_stock');
 assert.equal(exclusion(p,{...s,specification:'wrong'},treasury,now),'specification_review');
 assert.equal(exclusion(p,{...s,checked_at:'2000-01-01'},treasury,now),'stock_check_due');
 const held={...treasury,possible:[p.maker_id]};
 assert.equal(exclusion(p,s,held,now),'identity_review');
 assert.equal(candidate(p,'',{...policy,treasury:held},now),undefined);
 const stale=projection(seed,now+25*3600000,treasury);
 assert.ok(!stale.items[p.sku_id]);
});
