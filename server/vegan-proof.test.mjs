import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../client/src/utils/scanCatalog.js';
import {screeningIds} from '../client/src/utils/productLedger.js';
import {veganProof,veganEvidence} from '../client/src/utils/veganProof.js';

const bySku=new Map(catalog.map(p=>[p.sku_id,p]));
const hoodie=bySku.get('harvest-and-mill:mens-organic-hoodie-sweatshirt-in-black');
const bar=bySku.get('equal-exchange:organic-very-dark-chocolate-71-cacao');
const now=Date.parse('2026-12-27T12:00:00Z');
function policy(p,when=now){
 const checked_at=new Date(when).toISOString();
 const status={product_id:p.merchant_product_id,checked_at,availability:'available',link:'reachable',
  available_variants:p.eligible_variants,recall:'no_match',recall_source:p.category==='food'?'openfda':'cpsc',
  recall_since:'2025-12-27',recall_checked_at:checked_at};
 return {items:{[p.sku_id]:{...p,status}},treasury:{checked_at,status:'ok',checked_ids:screeningIds(p)}};
}

test('every vegan receipt joins one published SKU and points to the maker’s reviewed claim',()=>{
 assert.ok(veganProof.length>=8);
 assert.equal(new Set(veganProof.map(r=>r.sku_id)).size,veganProof.length);
 assert.deepEqual(new Set(veganProof.map(r=>r.scope)),new Set(['line','item']));
 for(const r of veganProof){
  const p=bySku.get(r.sku_id);
  assert.ok(p,r.sku_id);
  assert.match(r.claim,/\bvegan\b/i);
  assert.equal(new URL(r.source).origin,new URL(p.product).origin);
  if(r.scope==='item')assert.equal(r.source,p.product);
  assert.equal(veganEvidence(p,policy(p),'',now),r,r.sku_id);
 }
});

test('materials, related products, and conflicting maker claims cannot establish vegan status',()=>{
 for(const id of ['equal-exchange:organic-milk-chocolate-43-cacao','known-supply:unisex-hoodie-black',
  'la-relaxed:cashmere-kissed-tee','zacks-mighty:nacho-tortilla-chips-1']){
  const p=bySku.get(id);
  assert.equal(veganEvidence(p,policy(p),'',now),undefined,id);
 }
});

test('changes invalidate approval even if both the card and the policy have been updated',()=>{
 for(const p of [hoodie,bar]){
  const url=p.product.replace('/products/','/collections/new/products/');
  for(const update of [
   {merchant_product_id:'123456789'}, {name:'New recipe'}, {material_claims:['Changed']},
   {product:url,availability_url:url,material_source:url}, {review_status:'pending'},
   ...(p.specification?[{specification:'a'.repeat(64)}]:[])
  ]){
   const changed={...p,...update};
   assert.equal(veganEvidence(changed,policy(changed),'',now),undefined);
  }
 }
});

test('missing approval, stock, identity or current checks suppress even hand-reviewed products',()=>{
 for(const p of [hoodie,bar]){
  for(const missing of [undefined,null,{items:{}}])assert.equal(veganEvidence(p,missing,'',now),undefined);
  assert.equal(veganEvidence(p,policy(p),p.maker,now),undefined);
  for(const change of [{availability:'sold_out'},{availability:'unknown'},{link:'gone'},
   {recall:'review'},{recall:'unknown'},{recall_source:p.category==='food'?'cpsc':'openfda'},
   {checked_at:'2026-12-25'},{recall_checked_at:'2026-12-25'},{product_id:'1111'},
   ...(p.verification==='feed'?[{available_variants:[]}]:[])]){
   const active=policy(p);
   Object.assign(active.items[p.sku_id].status,change);
   assert.equal(veganEvidence(p,active,'',now),undefined,JSON.stringify(change));
  }
  for(const change of [{possible:[p.maker_id]},{reviews:[p.maker_id]},{checked_ids:[]},{checked_at:'2026-12-25'}]){
   const active=policy(p);
   Object.assign(active.treasury,change);
   assert.equal(veganEvidence(p,active,'',now),undefined);
  }
 }
});

test('fresh stock cannot extend expired vegan proof or backdate a claim',()=>{
 const checked=Date.parse(veganProof.find(r=>r.sku_id===bar.sku_id).checked);
 for(const time of [checked-1,checked+90*86400000]){
  assert.equal(veganEvidence(bar,policy(bar,time),'',time),undefined);
 }
});
