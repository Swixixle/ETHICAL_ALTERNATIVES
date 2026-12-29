import test from 'node:test';
import assert from 'node:assert/strict';
import {objectCandidates,productSeeds,sameProduct,itemForMask,findObjects} from '../client/src/utils/productFinder.js';
const detection=(name,x,width,score=.9)=>({categories:[{categoryName:name,score}],
  boundingBox:{originX:x,originY:10,width,height:80}});
const objects=objectCandidates([detection('bottle',10,70),detection('bottle',115,70)],200,100);
const logo=(x)=>({name:'Acme',method:'logo',box:{x,y:.5,w:.04,h:.04}});
const mask=(x,w=60)=>({width:200,height:100,data:Uint8ClampedArray.from({length:20000},(_,i)=>{
  const u=i%200,v=Math.floor(i/200);
  return u>=x&&u<x+w&&v>=12&&v<87?255:0;
})});
test('keeps two products of the same brand and binds small logos to their own object',()=>{
  const seeds=productSeeds(objects,[logo(.12),logo(.64),logo(.94)]);
  assert.equal(seeds.length,3);
  assert.equal(seeds.filter(x=>x.item).length,2);
  assert.equal(seeds[0].mark.box.x,.12);
  assert.equal(seeds[2].mark.box.x,.64);
});
test('filters people, duplicate boxes, low confidence, malformed and offscreen proposals',()=>{
  const rows=objectCandidates([detection('chair',-5,70),detection('chair',0,68,.7),
    detection('person',15,64),detection('laptop',125,40,.28),{},detection('cup',210,28)],200,100);
  assert.equal(rows.length,1);
  assert.equal(rows[0].box.x,0);
  assert.equal(rows[0].item,'chair');
});
test('only assigns an item name to a compatible silhouette, never a logo-sized crop',()=>{
  assert.equal(itemForMask(objects,mask(12)),'bottle');
  assert.equal(itemForMask(objects,mask(25,8)),'');
  assert.equal(itemForMask(objects,mask(80,108)),'');
});
test('repeated selections of the same object merge and neighbors stay separate',()=>{
  assert.ok(sameProduct(mask(12),mask(17)));
  assert.ok(!sameProduct(mask(12),mask(115)));
  assert.ok(!sameProduct(mask(12),mask(55)));
});
test('an interrupted product scan does not load a detector',async()=>{
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(findObjects(null,controller.signal),{name:'AbortError'});
});

test('a central backpack precedes a clearer small book at the edge',()=>{
  const books=detection('book',0,30,.97);
  books.boundingBox.height=12;
  const large=detection('backpack',42,118,.58);
  const rows=objectCandidates([books,large],200,100);
  assert.equal(rows[0].item,'book');
  const seeds=productSeeds(rows,[]);
  assert.deepEqual(seeds.map(x=>x.item),['backpack','book']);
  assert.equal(rows[0].item,'book');
});
