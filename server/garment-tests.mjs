import test from 'node:test';
import assert from 'node:assert/strict';
import {readBlend,matches,fabricMatches,garments,visualMatches} from '../client/src/utils/garments.js';
import index from '../client/src/utils/garmentIndex.js';
import {catalog} from '../client/src/utils/scanCatalog.js';
import {supplierFor} from '../client/src/utils/makerLedger.js';

const tee={kind:'T-shirt',color:'black',tag:'95% cotton, 5% elastane'};
test('separate body, lining, equivalent fibers and sourcing',()=>{
 assert.deepEqual(readBlend('Shell: 95% organic cotton 5% elastane\nLining: 100% polyester').blend,{cotton:95,spandex:5});
 assert.deepEqual(readBlend('50% recycled cotton 50% cotton').blend,{cotton:100});
 assert.deepEqual(readBlend('80% polyamide 20% lycra').blend,{nylon:80,spandex:20});
 assert.deepEqual(readBlend('48% upcycled cotton, 46% recycled PET, 6% viscose').blend,{cotton:48,polyester:46,viscose:6});
 assert.deepEqual(readBlend('48% alpaca 30% polyamide 20% wool 2% elastane').blend,{alpaca:48,nylon:30,wool:20,spandex:2});
 assert.deepEqual(readBlend('90% cotton, 10% merino wool').blend,{cotton:90,wool:10});
 assert.deepEqual(readBlend('55% lambswool 25% cashmere 20% mohair').blend,{wool:55,cashmere:25,mohair:20});
});

// Use the actual seller listings with controlled stock, recall and name checks.
function feedPolicy(){
 const now=new Date().toISOString(),items={},ids=new Set();
 for(const p of catalog){
  if(p.verification!=='feed'||!['t-shirt','hoodie','sweatshirt'].includes(p.type))continue;
  ids.add(p.maker_id);
  if(supplierFor(p))ids.add(supplierFor(p).entity_id);
  items[p.sku_id]={...p,status:{checked_at:now,link:'reachable',availability:'available',
   recall:'no_match',recall_source:'cpsc',recall_since:'2022-01-01',recall_checked_at:now,
   product_id:p.merchant_product_id,available_variants:p.eligible_variants.slice(-1)}};
 }
 return {items,treasury:{status:'ok',checked_at:now,checked_ids:[...ids]}};
}
test('the camera offers additional adult tops by shared body fiber, then color',()=>{
 const policy=feedPolicy();
 const options=fabricMatches(tee,policy);
 assert.equal(options.length,2);
 for(const {product:p,overlap,exact} of options){
  assert.equal(p.verification,'feed');
  assert.equal(p.type,'t-shirt');
  assert.ok(!p.tags.includes('kids')&&!garments.some(g=>g.sku_id===p.sku_id));
  assert.equal(overlap,95);
  assert.ok(exact);
  assert.equal(new URL(p.offer_url).searchParams.get('variant'),p.eligible_variants.at(-1));
 }
 const polyester=fabricMatches({...tee,tag:'95% polyester 5% cotton'},policy);
 assert.ok(polyester.length&&polyester.every(p=>p.overlap>5));
 const sleeves=fabricMatches({...tee,kind:'Long sleeve'},policy);
 assert.ok(sleeves.length&&sleeves.every(p=>/long[- ]sleeve/i.test(p.product.name)));
 const unparsed=fabricMatches({...tee,tag:'95% cotton'},policy);
 assert.ok(unparsed.length&&unparsed.every(p=>p.overlap===null));
});
test('extra suggestions honor exclusions and abstain when filters cannot be checked',()=>{
 const policy=feedPolicy();
 for(const patch of [{kind:''},{budget:'100'},{priority:'workers'},{tag:'100% silk'},{tag:'100% polyester',preference:'plastic'}]){
  assert.deepEqual(fabricMatches({...tee,...patch},policy),[]);
 }
 const recovered=fabricMatches({...tee,preference:'recovered'},policy);
 assert.ok(recovered.length&&recovered.every(p=>/upcycled|recycled/.test(p.product.material_claims.join(' '))));
 const organic=fabricMatches({...tee,preference:'organic',brand:'Faherty Brand LLC'},policy);
 assert.ok(organic.length&&organic.every(p=>p.product.maker!=='Faherty'&&p.product.material_claims.join(' ').includes('organic cotton')));
});
test('missing checks, recalled products and unavailable variants stay out of camera offers',()=>{
 assert.deepEqual(fabricMatches(tee,null),[]);
 const policy=feedPolicy();
 const {product}=fabricMatches(tee,policy)[0];
 const row=policy.items[product.sku_id];
 policy.items={[product.sku_id]:row};
 assert.equal(fabricMatches(tee,policy).length,1);
 row.status.recall='review';
 assert.deepEqual(fabricMatches(tee,policy),[]);
 row.status.recall='no_match';
 row.status.available_variants=[];
 assert.deepEqual(fabricMatches(tee,policy),[]);
});
test('abstain on unusable fiber totals, retain color matches',()=>{
 for(const tag of ['','95% cotton','100% unknown','9S% cotton 5% spandex','100% cotton 5% wool','lining 100% cotton']){
  assert.equal(readBlend(tag).blend,null);
  assert.equal(matches({...tee,tag})[0].overlap,null);
 }
});
test('exclude original maker, enforce preferences and budget',()=>{
 const filtered=matches({...tee,brand:'GOEX',preference:'organic',budget:'32'});
 assert.ok(filtered.length);
 assert.ok(filtered.every(p=>p.maker==='KNOWN SUPPLY'&&p.price<=32&&p.overlap===95));
 assert.equal(filtered[0].shade,'Black');
 assert.equal(matches({...tee,budget:'10'}).length,0);
 assert.ok(matches({...tee,preference:'plastic'}).every(p=>!p.blend.polyester));
 assert.ok(matches({...tee,preference:'recovered'}).every(p=>/upcycled|recycled/.test(p.fabric)));
});
test('all listings have company evidence and searchable product variants',()=>{
 for(const p of garments){
  assert.ok(p.source[1].startsWith('https://www.bcorporation.net/')&&p.proof&&p.blend);
  const key=p.product.split('/').pop();
  for(const v of index[key]){
   const features=Int8Array.from(Buffer.from(v.features,'base64'));
   const visual=visualMatches(features);
   assert.ok(visual[0].similarity>.999);
   const [result]=matches({kind:p.kind,tag:'',visual});
   assert.equal(result.url,p.product+'?variant='+v.id);
  }
 }
});
test('explicit company preference applies after eligibility',()=>{
 assert.equal(matches({...tee,priority:'workers'})[0].maker,'GOEX Apparel');
 assert.equal(matches({...tee,priority:'environment'})[0].maker,'Faherty');
 assert.equal(matches({...tee,priority:'environment',budget:25})[0].maker,'GOEX Apparel');
});
test('link exact apparel names to dated coverage only',async()=>{
 const {rating}=await import('../client/src/utils/garments.js');
 assert.equal(rating('Nike Inc.').url,'https://directory.goodonyou.eco/brand/nike');
 assert.equal(rating('Known Supply').date,'Jun 2023');
 assert.equal(rating('Nike-ish'),null);
});

import {liveEvidence} from '../client/src/utils/liveGarment.js';
test('camera merges repeated shirt, tag and logo views in either order',()=>{
 const shirt={visual:[{similarity:.77,family:'black'}],kind:'Hoodie',color:'black'};
 const tag={text:'95% cotton 5% elastane'},logo={brand:'Nike'};
 for(const frames of [[shirt,logo,tag],[tag,logo,shirt]]){
  const scan=liveEvidence(),form={};
  for(const frame of frames){
   assert.deepEqual(scan(frame).patch,{});
   Object.assign(form,scan(frame).patch);
  }
  assert.equal(form.brand,'Nike');
  assert.equal(form.kind,'Hoodie');
  assert.equal(form.tag,tag.text);
  assert.equal(matches(form)[0].overlap,95);
  scan({brand:'Adidas'});
  assert.match(scan({brand:'Adidas'}).conflict,/Keeping Nike/);
  const weaker={...shirt,kind:'T-shirt',visual:[{similarity:.52}]};
  scan(weaker);assert.deepEqual(scan(weaker).patch,{});
 }
});
test('no fiber guess from incomplete readings or isolated OCR errors',()=>{
 const scan=liveEvidence();
 for(const text of ['100% cotton','5% cotton','5% cotton','100% wool','100% cotton']){
  assert.deepEqual(scan({text}).patch,{});
 }
});

import {nearbyRetail,nearbyResale,nearestShops,milesLabel,directions,validPoint} from '../client/src/utils/nearbyGarments.js';
import {garmentStores} from '../client/src/utils/garmentStores.js';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';

test('material and color can outweigh company priority, and weak results stay labeled',()=>{
 const navy=matches({...tee,tag:'100% polyester',color:'navy',priority:'environment'});
 assert.equal(navy[0].overlap,100);
 assert.equal(navy[0].shade,'Navy');
 assert.equal(navy[0].weak,false);
 assert.ok(matches({...tee,tag:'100% wool',color:'purple'}).every(p=>p.weak));
 assert.match(matches(tee)[0].tradeoffs.join(' '),/elastane/);
 assert.equal(matches(tee)[0].fabric,'100% organic cotton');
 assert.ok(matches({...tee,brand:'Unknown Supply'}).some(p=>p.maker==='KNOWN SUPPLY'));
 assert.ok(matches({...tee,brand:'Faherty Brand LLC'}).every(p=>p.maker!=='Faherty'));
 assert.equal(matches({...tee,style:'crew crew crew'})[0].score,matches({...tee,style:'crew'})[0].score);
});
test('order pickup evidence only applies to an indexed variant at its own location',()=>{
 const kc={lat:39.0654,lng:-94.5895};
 const products=matches({...tee,tag:'100% polyester',color:'navy'});
 const [pickup]=nearbyRetail(kc,products);
 assert.ok(pickup.pickup);
 assert.equal(milesLabel(pickup.miles),'0.3 mi');
 assert.equal(pickup.source,'https://goexapparel.com/variants/'+products[0].variantId+'/?section_id=pickup-availability');
 assert.deepEqual(nearbyRetail(kc,[{...products[0],variantId:1}]),[]);
 assert.ok(!directions(pickup).includes(String(kc.lat)));
 const staunton=nearbyRetail({lat:38.14945,lng:-79.07241},products);
 assert.equal(staunton.length,2);
 assert.equal(nearestShops(staunton,[]).length,1);
 assert.ok(staunton.every(s=>!s.pickup));
 for(const s of garmentStores){
  assert.ok(validPoint(s)&&s.source.startsWith('https://'));
  if(s.phone)assert.match(s.phone,/^\+1\d{10}$/);
  for(const id of s.variantIds||[])assert.ok(Object.values(index).flat().some(v=>v.id===id));
 }
});
test('resale lookup handles invalid fixes and nearest-first order across the date line',()=>{
 const rows=[['n1',0,-179.8,'One','clothes',''],['w2',0,179.89,'Two','charity',''],['n3',0,0,'Far away','clothes','']];
 const sorted=nearbyResale({lat:0,lng:179.9},rows);
 assert.deepEqual(sorted.map(s=>s.name),['Two','One']);
 assert.ok(sorted[0].miles<1&&sorted[1].miles>20);
 assert.deepEqual(nearbyResale({lat:91,lng:0},rows),[]);
 assert.deepEqual(nearbyRetail({lat:null,lng:0},matches(tee)),[]);
});
test('downloadable OSM snapshot includes attribution and local records',()=>{
 const data=JSON.parse(gunzipSync(readFileSync(new URL('../client/src/utils/resale.json.gz',import.meta.url))));
 assert.match(data.source,/OpenStreetMap/);
 assert.match(data.license,/ODbL/);
 assert.ok(data.rows.length>30000);
 assert.ok(nearbyResale({lat:40.7247,lng:-73.9962},data.rows).some(s=>s.category==='clothes'&&s.miles<3));
});
