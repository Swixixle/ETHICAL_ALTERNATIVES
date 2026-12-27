import test from 'node:test';
import assert from 'node:assert/strict';
import {collect,reviewHtml} from './import.mjs';
const variant=(id,extra={})=>({id,product_id:18,title:'Black / S',sku:'same-stock-code',available:true,...extra});
const item=(extra={})=>({id:18,title:'Cotton top',handle:'cotton-top',vendor:'KNOWN SUPPLY',variants:[variant(44)],...extra});
const replay=products=>collect({makerId:'known-supply',fixture:JSON.stringify({products}),fetcher:()=>assert.fail('No network on replay')});
const response=products=>Response.json({products});

test('draft variant keys and source receipts are scoped to the storefront',async()=>{
 const q=await replay([item({variants:[variant(44),variant(45,{available:false}),variant('46',{available:'true'})]})]);
 assert.equal(q.summary.products,1);
 assert.equal(q.summary.reported_available,1);
 assert.equal(q.summary.published,0);
 assert.equal(q.summary.source,'local_fixture');
 assert.equal(q.receipts[0].source_url,null);
 assert.match(q.receipts[0].sha256,/^[a-f0-9]{64}$/);
 assert.deepEqual(q.drafts.map(r=>r.reported_available),[true,false,null]);
 assert.deepEqual(q.drafts.map(r=>r.sku_id),['known-supply:shopify:44','known-supply:shopify:45','known-supply:shopify:46']);
 for(const r of q.drafts){
  assert.equal(r.source_receipt,q.receipts[0].id);
  assert.equal(r.maker_id,'known-supply');
  assert.equal(r.product_id,'known-supply:cotton-top');
  assert.equal(r.availability_url,'https://knownsupply.com/products/cotton-top?variant='+r.merchant_variant_id);
  assert.equal(r.review_status,'draft');
  assert.equal(r.last_verified,null);
  assert.deepEqual(r.material_claims,[]);assert.deepEqual(r.labor_citations,[]);
  assert.equal(r.recall_status,'unchecked');
 }
});

test('unknown vendors and conflicting IDs cannot borrow a maker identity or stock',async()=>{
 const q=await replay([
  item(),item(),item({variants:[variant(44,{available:false})]}),
  item({vendor:'Other seller',variants:[variant(45)]}),item({vendor:'none',variants:[variant(46)]}),
  item({vendor:'KNOWN SUPPLY distributor',variants:[variant(47)]}),item({variants:[variant(48)]})
 ]);
 assert.equal(q.summary.duplicates,2);
 assert.equal(q.drafts.length,1);
 assert.equal(q.unresolved[0].hold,'conflicting_variant');
 assert.equal(q.unresolved[0].reported_available,null);
 assert.equal(q.unresolved.length,4);
 for(const r of q.unresolved){
  assert.equal(r.maker_id,null);assert.equal(r.sku_id,null);assert.equal(r.product_id,null);
  assert.equal(r.storefront_id,'known-supply');
 }
});

test('invalid handles, missing identifiers and non-merchandise cannot become draft items',async()=>{
 const q=await replay([item({handle:'//untrusted.test'}),item({handle:'bad?variant=666'}),item({handle:'../redirect'}),
  item({title:'Gift card'}),item({variants:[variant(55,{product_id:19}),variant('1e3'),variant(77,{requires_shipping:false})]}),
  item({title:'<script>alert(1)</script>',vendor:'<b>bad</b>'})]);
 assert.equal(q.drafts.length,0);
 assert.deepEqual(q.summary.skipped,{invalid_product:3,non_goods:1,invalid_variant:2,non_shipping:1});
 const html=reviewHtml(q);
 assert.doesNotMatch(html,/<script>|untrusted\.test|<b>bad<\/b>/i);
 assert.match(html,/&lt;script&gt;/);
});

test('collection uses fixed HTTPS endpoints, bounded pages and stable IDs across pages',async()=>{
 const urls=[];
 const q=await collect({makerId:'known-supply',pages:3,limit:2,fetcher:async(url,options)=>{
  urls.push(url);assert.equal(options.redirect,'error');
  return response(urls.length===1?[item(),item({variants:[variant(45)]})]:[item()]);
 }});
 assert.deepEqual(urls,[1,2].map(page=>'https://knownsupply.com/products.json?limit=2&page='+page));
 assert.equal(q.summary.duplicates,1);
 assert.equal(q.drafts.length,2);
 assert.equal(q.receipts[1].source_url,urls[1]);
 assert.ok(q.receipts[1].observed_at.endsWith('Z'));
 await assert.rejects(collect({makerId:'https://untrusted.test',fetcher:()=>assert.fail()}),/Unsupported/);
 await assert.rejects(collect({pages:21}),/integer/);
 await assert.rejects(collect({limit:0}),/integer/);
 await assert.rejects(collect({fixture:'{}'}),/one maker/);
});

test('a failed or malformed page never fabricates an empty successful import',async()=>{
 for(const res of [new Response(null,{status:429}),new Response('ok'),Response.json({products:{}})]){
  const q=await collect({makerId:'known-supply',fetcher:async()=>res});
  assert.equal(q.failures.length,1);
  assert.equal(q.receipts.length,0);
  assert.equal(q.summary.published,0);
 }
});
