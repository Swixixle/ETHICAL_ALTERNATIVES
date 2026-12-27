import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCatalog,checkStock,checkRecalls} from './monitor.mjs';

const now=new Date('2026-12-27T09:00:00Z');
const origin='https://store.example.org';
const base={sku_id:'tee',maker_id:'west',maker:'West Example',name:'Unisex tee',category:'apparel',
 origins:[origin],availability_url:origin+'/products/tee'};
const product={id:12,handle:'tee',available:true,price:800,description:'store text',
 options:[{position:1,name:'Color'}],variants:[
  {id:20,available:true,options:['Red']},{id:21,available:false,options:['Blue']}]};
const notice={RecallDate:'2026-12-20T00:00:00',RecallNumber:'9988',Title:'West Example recalls winter coats',
 Products:[{Name:'Red coat'}],ProductUPCs:[{UPC:'012345678905'}],URL:'https://www.cpsc.gov/Recalls/2026/coats'};
const food={report_date:'20261220',recall_number:'F-1000-2026',event_id:'10550',
 recalling_firm:'West Example',product_description:'Boxed granola'};
const packets=(results,skip=0,total=results.length)=>({meta:{results:{skip,total}},results});
const html=status=>new Response('<html></html>',{status});
const redirect=location=>new Response(null,{status:302,headers:{location}});
const json=data=>Response.json(data);
const run=(items,store,agency=()=>json([notice]))=>checkCatalog(items,{now,spacingMs:0,includeHistory:false,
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
  {now,spacingMs:0,includeHistory:false,fetcher:async url=>{calls.push(new URL(url).hostname);return json([notice])}});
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
  {...base,sku_id:'upc',maker:'Different maker',upc:'012345678905'}];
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

const oldNotice={...notice,RecallDate:'2025-12-26T00:00:00',RecallNumber:'9001',
 URL:'https://www.cpsc.gov/Recalls/2025/winter-coats'};
const coat={...base,name:'Winter coat'};
const bar={...base,category:'food',name:'Chocolate bar'};
const historyFood={...food,report_date:'20240220',recall_number:'F-1122-2024',
 event_id:'112233',product_description:'Chocolate bar'};

test('CPSC historical leads are separate from the current blocker and carry the latest matching notice',async()=>{
 const windows=[];
 const data=await checkRecalls([coat,{...base,sku_id:'tee-2'}],{now,spacingMs:0,fetcher:async raw=>{
  const url=new URL(raw);
  windows.push([url.searchParams.get('RecallDateStart'),url.searchParams.get('RecallDateEnd')]);
  return windows.length===1?json([{...notice,Title:'Different maker recalls a coat'}]):
   json([{...oldNotice,RecallDate:'2023-12-28',RecallNumber:'7999',URL:'https://cpsc.gov/Recalls/2023/coat'},oldNotice]);
 }});
 assert.deepEqual(windows,[['2025-12-27','2026-12-27'],['2023-12-28','2025-12-26']]);
 assert.equal(data.tee.recall,'no_match');
 assert.equal(data.tee.recall_url,undefined);
 assert.equal(data.tee.history,'possible');
 assert.equal(data.tee.history_count,2);
 assert.equal(data.tee.history_url,oldNotice.URL);
 assert.equal(data.tee.history_date,'2025-12-26');
 assert.equal(data.tee.history_checked_at,now.toISOString());
 assert.equal(data.tee.history_source,'cpsc');
 assert.equal(data['tee-2'].history,'no_match');
 assert.equal(data['tee-2'].history_count,0);
 assert.equal(data.tee.availability,undefined);
 assert.ok(!JSON.stringify(data).includes(notice.Title));
});

test('bad or incomplete history cannot clear an active blocker, and history-only never touches the active result',async()=>{
 for(const bad of [[],[notice],[{...oldNotice,RecallDate:'2024-02-31'}],[oldNotice,oldNotice]]){
  const data=await checkRecalls([coat],{now,spacingMs:0,fetcher:async url=>
   json(url.includes('RecallDateStart=2025-12-27')?[{...notice,RecallDate:'2025-12-27'}]:bad)});
  assert.equal(data.tee.recall,'review');
  assert.equal(data.tee.recall_date,'2025-12-27');
  assert.equal(data.tee.history,'unknown');
  assert.equal(data.tee.history_count,null);
  assert.equal(data.tee.history_url,undefined);
 }
 const calls=[];
 const result=await checkRecalls([coat],{now,historyOnly:true,fetcher:async raw=>{calls.push(raw);return json([oldNotice])}});
 assert.equal(calls.length,1);
 assert.equal(result.tee.recall,undefined);
 assert.equal(result.tee.recall_checked_at,undefined);
 assert.equal(result.tee.history,'possible');
});

test('food history deduplicates matching product lines by event and links the newest matching line',async()=>{
 const calls=[];
 const data=await checkRecalls([bar],{now,spacingMs:0,fetcher:async raw=>{
  const url=new URL(raw);
  const query=url.searchParams.get('search');
  calls.push([query,url.searchParams.get('skip')]);
  if(query.includes('20251227'))return html(500);
  if(url.searchParams.get('skip')==='0')return json(packets([historyFood],0,2));
  return json(packets([{...historyFood,recall_number:'F-1123-2024',report_date:'20240222'}],1,2));
 }});
 assert.deepEqual(calls,[
  ['report_date:[20251227 TO 20261227]','0'],
  ['report_date:[20231228 TO 20251226]','0'],
  ['report_date:[20231228 TO 20251226]','1']
 ]);
 assert.equal(data.tee.recall,'unknown');
 assert.equal(data.tee.history,'possible');
 assert.equal(data.tee.history_source,'openfda');
 assert.equal(data.tee.history_date,'2024-02-22');
 assert.equal(data.tee.history_count,1);
 assert.equal(new URL(data.tee.history_url).searchParams.get('search'),'recall_number:"F-1123-2024"');
});

test('truncated food history and missing product identity remain unknown',async()=>{
 let count=0;
 const data=await checkRecalls([bar,{...bar,sku_id:'generic',name:'Organic cotton'}],{historyOnly:true,now,spacingMs:0,fetcher:async()=>{
  count++;
  return json(packets([{...historyFood,recall_number:'F-11'+count+'-2024'}],count-1,7));
 }});
 assert.equal(count,6);
 assert.equal(data.tee.history,'unknown');
 assert.equal(data.tee.history_count,null);
 assert.equal(data.generic.history,'unknown');
});

test('stock work is agency-independent and emits each SKU once, including failed or skipped checks',async()=>{
 const seen=[],requests=[];
 const data=await checkStock([base,{...base,sku_id:'variant',variant_id:'21'},
  {...base,sku_id:'denied',availability_url:origin+'/products/denied'},
  {...base,sku_id:'blocked',availability_url:origin+'/products/blocked'},
  {...base,sku_id:'invalid',availability_url:'http://untrusted.example/'}],
  {now,spacingMs:0,onStatus:async(id,snapshot)=>seen.push([id,snapshot.availability]),
   fetcher:async raw=>{
    requests.push(raw);
    if(raw.endsWith('/denied'))return html(429);
    return raw.endsWith('.js')?json(product):html(200);
   }});
 assert.deepEqual(requests,[base.availability_url,base.availability_url+'.js',origin+'/products/denied']);
 assert.deepEqual(seen.sort(),[
  ['blocked','unknown'],['denied','unknown'],['invalid','unknown'],['tee','available'],['variant','sold_out']
 ]);
 assert.ok(Object.values(data).every(s=>s.recall===undefined&&s.checked_at===now.toISOString()));
});

test('one agency rate limit stops its historical pass without suppressing the other feed',async()=>{
 const calls=[];
 const data=await checkRecalls([coat,{...bar,sku_id:'food'},{...bar,sku_id:'code',upc:'012345678905',name:''}],
  {now,spacingMs:0,fetcher:async raw=>{
   const url=new URL(raw);
   calls.push(url.hostname);
   if(url.hostname==='www.saferproducts.gov')return html(429);
   return json(packets([url.searchParams.get('search').includes('20251227')?food:historyFood]));
  }});
 assert.equal(calls.filter(v=>v==='www.saferproducts.gov').length,1);
 assert.equal(data.tee.history,'unknown');
 assert.equal(data.food.history,'possible');
 assert.equal(data.code.history,'unknown');
});

test('a short two-word product name needs both syllables and a matching organization or known alias',async()=>{
 const item={...bar,maker:'Little Red Cup Tea Co.',aliases:['Little Red Cup Tea'],name:'Organic Yu Lu Green'};
 const request=async(recalling_firm,product_description)=>{
  const result=await run([item],()=>html(200),()=>json(packets([{...food,recalling_firm,product_description}])));
  return result.tee.recall;
 };
 assert.equal(await request('Little Red Cup Tea','Organic Yu Lu Green'),'review');
 assert.equal(await request('Little Red Cup Tea','Yu Long'),'no_match');
 assert.equal(await request('Other seller','Organic Yu Lu Green'),'no_match');
});

test('only complete current CPSC responses contribute structured UPCs to the scanner',async()=>{
 const snapshots=[];
 const onConsumerCodes=data=>snapshots.push(data);
 const options={now,spacingMs:0,onConsumerCodes,includeHistory:true};
 await checkRecalls([base],{...options,fetcher:async url=>{
  const history=new URL(url).searchParams.get('RecallDateEnd')<'2026-01-01';
  return json([{...notice,...(history?{RecallDate:'2024-01-30'}:{})},
   {...notice,RecallDate:history?'2024-02-13':'2026-12-21',RecallNumber:'1234',Title:'Fake barcode 123456789012',ProductUPCs:[]}]);
 }});
 assert.equal(snapshots.length,1);
 assert.equal(snapshots[0].latest,'2026-12-21');
 assert.deepEqual(snapshots[0].notices,[{upcs:['012345678905'],title:notice.Title,
  url:notice.URL,date:'2026-12-20',number:'9988'}]);
 for(const invalid of [[],[notice,notice],[{...notice,URL:'https://example.org'}]]){
  await checkRecalls([base],{...options,includeHistory:false,fetcher:async()=>json(invalid)});
 }
 assert.equal(snapshots.length,1);
});

test('public scanner snapshots omit private crawler metadata and retain the observation date',async()=>{
 const {publicSnapshot}=await import('./service.mjs');
 const report={agency:'FDA',checked_at:'2026-12-25T00:00:00Z',notices:[],pending:6,eligible:8,checked_pages:{example:'revision'},failed:1};
 const data=publicSnapshot({fda:report});
 assert.equal(data.fda.checked_at,report.checked_at);
 assert.equal(data.fda.pending,6);
 assert.ok(!('checked_pages' in data.fda));
 assert.ok(!('failed' in data.fda));
});

test('correct the three reviewed CPSC discrepancies on refresh, scoped to the original cases',async()=>{
 const {readFileSync}=await import('node:fs');
 const seed=JSON.parse(readFileSync(new URL('./consumer-codes.json',import.meta.url)));
 const row=(id,upcs,description,title)=>{
  const n=seed.notices.find(x=>x.number===id);
  return {...notice,RecallDate:n.date,RecallNumber:id,URL:n.url,Title:title||n.title,
   ProductUPCs:upcs.map(UPC=>({UPC})),Description:description};
 };
 const pools=['191127003606','191127003613','191127003804'];
 const rows=[
  row('26419',[...pools,'822843828494'],'RGV3-366-N UPC 822843820023'),
  row('26227',pools,'Blue Bay pools','Hobby Lobby Recalls Giraffe and Llama Plush Toys'),
  row('26386',['860012923930'],'Watermelon 860012913930'),
  {...notice,ProductUPCs:[{UPC:pools[0]},{UPC:'860012923930'}],Description:'860012913930'}
 ];
 let snapshot;
 const scans=await checkRecalls([{...base,upc:'822843820023'}],{now,spacingMs:0,
  includeHistory:false,fetcher:async()=>json(rows),onConsumerCodes:s=>{snapshot=s}});
 assert.equal(scans.tee.recall,'review');
 const get=id=>snapshot.notices.find(n=>n.number===id);
 assert.deepEqual(get('26419').upcs,['822843828494','822843820023']);
 assert.match(get('26227').title,/Blue Bay/);
 assert.deepEqual(get('26227').upcs,pools);
 assert.deepEqual(get('26386').upcs,['860012913930']);
 assert.deepEqual(get('9988').upcs,[pools[0]]);
});

test('every bundled CPSC code resolves to its own public notice',async()=>{
 const {readFileSync}=await import('node:fs');
 const {recallResults}=await import('../../client/src/utils/recallLens.js');
 const {labelResult}=await import('../../client/src/utils/labelLens.js');
 const consumerCodes=JSON.parse(readFileSync(new URL('./consumer-codes.json',import.meta.url)));
 const hits=code=>recallResults(labelResult('UPC '+code),{consumerCodes}).matches.map(m=>m.number);
 for(const n of consumerCodes.notices)for(const code of n.upcs)assert.ok(hits(code).includes(n.number),code);
 assert.deepEqual(hits('191127003613'),['26227']);
 assert.deepEqual(hits('822843820023'),['26419']);
 assert.deepEqual(hits('860012913930'),['26386']);
});
