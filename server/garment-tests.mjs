import test from 'node:test';
import assert from 'node:assert/strict';
import {readBlend,matches,garments,visualMatches} from '../client/src/utils/garments.js';
import index from '../client/src/utils/garmentIndex.js';

const tee={kind:'T-shirt',color:'black',tag:'95% cotton, 5% elastane'};
test('separate body, lining, equivalent fibers and sourcing',()=>{
 assert.deepEqual(readBlend('Shell: 95% organic cotton 5% elastane\nLining: 100% polyester').blend,{cotton:95,spandex:5});
 assert.deepEqual(readBlend('50% recycled cotton 50% cotton').blend,{cotton:100});
 assert.deepEqual(readBlend('80% polyamide 20% lycra').blend,{nylon:80,spandex:20});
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
 assert.equal(matches({...tee,priority:'environment'})[0].maker,'KNOWN SUPPLY');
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
