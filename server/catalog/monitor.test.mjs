import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCatalog} from './monitor.mjs';

const now=new Date('2026-12-27T09:00:00Z');
const origin='https://store.example.org';
const base={sku_id:'tee',maker_id:'west',maker:'West Example',name:'Unisex tee',category:'apparel',
 origins:[origin],availability_url:origin+'/products/tee'};
const product={id:12,handle:'tee',available:true,price:800,description:'store text',
 options:[{position:1,name:'Color'}],variants:[
  {id:20,available:true,options:['Red']},{id:21,available:false,options:['Blue']}]};
const notice={RecallDate:'2026-12-20T00:00:00',RecallNumber:'9988',Title:'West Example recalls winter coats',
 Products:[{Name:'Red coat'}],ProductUPCs:[{UPC:'012345678901'}],URL:'https://www.cpsc.gov/Recalls/2026/coats'};
const food={report_date:'20261220',recall_number:'F-1000-2026',event_id:'10550',
 recalling_firm:'West Example',product_description:'Boxed granola'};
const packets=(results,skip=0,total=results.length)=>({meta:{results:{skip,total}},results});
const html=status=>new Response('<html></html>',{status});
const redirect=location=>new Response(null,{status:302,headers:{location}});
const json=data=>Response.json(data);
const run=(items,store,agency=()=>json([notice]))=>checkCatalog(items,{now,spacingMs:0,
 fetcher:async (raw,options)=>{
  const url=new URL(raw);
  assert.equal(options.redirect,'manual');
  assert.equal(options.credentials,'omit');
  assert.ok(options.signal instanceof AbortSignal);
  return url.origin===origin?store(url):agency(url);
 }});
test('one public link and Ajax request per product, with variant stock and no merchant payload',async()=>{
 const seen=[];
 const result=await run([base,{...base,sku_id:'blue',availability_url:base.availability_url+'?variant=21'},
  {...base,sku_id:'changed',product_id:'100'},{...base,sku_id:'red',product_id:'12',variant_id:'20'}],url=>{
   seen.push(url.pathname);
   return url.pathname.endsWith('.js')?json(product):html(200);
  });
 assert.deepEqual(seen,['/products/tee','/products/tee.js']);
 assert.equal(result.tee.availability,'available');
 assert.equal(result.blue.availability,'sold_out');
 assert.equal(result.red.availability,'available');
 assert.equal(result.changed.availability,'review');
 assert.deepEqual(result.tee.available_colors,['Red']);
 assert.deepEqual(result.tee.available_variants,['20']);
 assert.doesNotMatch(JSON.stringify(result),/price|store text/);
});
test('check the collection first and accept only same-product locale redirects',async()=>{
 const item={...base,availability_url:origin+'/collections/sale/products/tee',product_id:'12'};
 const seen=[];
 const result=await run([item],url=>{
  seen.push(url.pathname);
  if(url.pathname.includes('sale'))return redirect('/en-us/products/tee');
  if(url.pathname.endsWith('.js'))return json(product);
  return html(200);
 });
 assert.deepEqual(seen,['/collections/sale/products/tee','/en-us/products/tee','/en-us/products/tee.js']);
 assert.equal(result.tee.availability,'available');
 for(const code of [404,410]){
  const gone=await run([item],()=>html(code));
  assert.equal(gone.tee.availability,'gone');
 }
 for(const location of ['/','/products/other','https://other.example.com/products/tee']){
  const calls=[];
  const hidden=await run([item],url=>{calls.push(url.href);return redirect(location)});
  assert.deepEqual(calls,[item.availability_url]);
  assert.equal(hidden.tee.link,'unknown');
  assert.equal(hidden.tee.availability,'unknown');
 }
});
test('unapproved origins and credentials cannot cause storefront requests',async()=>{
 const calls=[];
 const urls=['http://store.example.org/products/tee','https://user@store.example.org/products/tee',
  'https://store.example.org.bad.example.com/products/tee','https://127.0.0.1/products/tee','bad-url'];
 const result=await checkCatalog(urls.map((availability_url,i)=>({...base,sku_id:String(i),availability_url})),
  {now,spacingMs:0,fetcher:async url=>{calls.push(new URL(url).hostname);return json([notice])}});
 assert.deepEqual(calls,['www.saferproducts.gov']);
 assert.ok(Object.values(result).every(x=>x.availability==='unknown'));
 await assert.rejects(checkCatalog([base,base]),/duplicate/);
});
test('unsupported, mismatched and oversized merchant data remain unknown',async()=>{
 for(const feed of [()=>html(404),()=>html(200),()=>json({...product,handle:'another'}),
   ()=>json({...product,variants:[{id:10,available:'yes'}]}),
   ()=>json({...product,variants:[product.variants[0],product.variants[0]]}),
   ()=>json({...product,raw:'x'.repeat(1048576)})]){
  const result=await run([base],url=>url.pathname.endsWith('.js')?feed():html(200));
  assert.equal(result.tee.availability,'unknown');
  assert.equal(result.tee.link,'reachable');
 }
 const sold=await run([base],url=>url.pathname.endsWith('.js')?
   json({...product,variants:[product.variants[1]],available:false}):html(200));
 assert.equal(sold.tee.availability,'sold_out');
});
test('rate limits stop the site for this pass and failed agencies never clear a candidate',async()=>{
 let hits=0;
 const items=[base,{...base,sku_id:'coat',availability_url:origin+'/products/coat'}];
 const res=await run(items,()=>{hits++;return html(429)},()=>{throw Error('offline')});
 assert.equal(hits,1);
 assert.ok(Object.values(res).every(x=>x.recall==='unknown'&&x.availability==='unknown'));
});
test('CPSC uses product and maker together or exact UPC, without inheriting another product’s notice',async()=>{
 let request;
 const items=[base,{...base,sku_id:'coat',name:'Winter coat'},
  {...base,sku_id:'other',maker:'North Example',name:'Winter coat'},
  {...base,sku_id:'upc',maker:'Different maker',upc:'012345678901'}];
 const data=await run(items,()=>html(404),url=>{request=url;return json([notice])});
 assert.equal(request.searchParams.get('RecallDateStart'),'2025-12-27');
 assert.equal(data.coat.recall,'review');
 assert.equal(data.upc.recall_url,notice.URL);
 assert.equal(data.tee.recall,'no_match');
 assert.equal(data.other.recall,'no_match');
 assert.equal(data.tee.recall_source,'cpsc');
 for(const invalid of [[],[{}],[notice,notice],[{...notice,URL:'https://cpsc.gov.example.com/path'}],
   [{...notice,RecallDate:'not-a-date'}]]){
  const partial=await run([base],()=>html(200),()=>json(invalid));
  assert.equal(partial.tee.recall,'unknown');
 }
});
test('openFDA reads every page and falls back to event IDs for unnumbered records',async()=>{
 const item={...base,category:'food',name:'Chocolate bar'};
 const calls=[];
 const feed=await run([item],()=>html(404),url=>{
  calls.push(url.hostname);
  const skip=Number(url.searchParams.get('skip'));
  return json(packets(skip?[{...food,recall_number:'N/A',product_description:'Milk chocolate'}]:[food],skip,2));
 });
 assert.deepEqual(calls,['api.fda.gov','api.fda.gov']);
 assert.equal(feed.tee.recall,'review');
 assert.equal(new URL(feed.tee.recall_url).searchParams.get('search'),'event_id:10550');
 const okay=await run([item],()=>html(404),()=>json(packets([food])));
 assert.equal(okay.tee.recall,'no_match');
 for(const invalid of [packets([food],0,2),packets([{...food,event_id:null,recall_number:''}]),packets([]),{}]){
  const partial=await run([item],()=>html(404),()=>json(invalid));
  assert.equal(partial.tee.recall,'unknown');
 }
});
