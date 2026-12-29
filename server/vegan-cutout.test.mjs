import {test} from 'node:test';
import assert from 'node:assert/strict';
import {belongsToSubject,strokeMask,subjectHits} from '../client/src/utils/cutout.js';
const mask={width:200,height:100,data:new Uint8ClampedArray(20000).fill(255)};
const cut=strokeMask(mask,[{x:.5,y:.1},{x:.5,y:.9}],22,false);
const mark=(x,name)=>({brandKey:name,name,method:'logo',box:{x,y:.44,w:.06,h:.12}});

test('logos on an adjacent object or in a handle opening stay out of the match list',()=>{
  const a=mark(.1,'A'),b=mark(.47,'B'),c=mark(.78,'C');
  assert.equal(belongsToSubject(cut,b.box),false);
  assert.deepEqual(subjectHits(cut,{x:.8,y:.5},[a,b,c],[],null,[]),[c,a]);
});
test('a second scan maps a mark back to the original photo and deduplicates it',()=>{
  const hit={name:'Apple',box:{x:.1,y:.4,w:.12,h:.2}};
  const area={x:.6,y:.25,w:.4,h:.5};
  const results=subjectHits(cut,{x:.7,y:.5},[],[hit,hit],area,[{name:'Apple Inc.',slug:'apple'}]);
  assert.equal(results.length,1);
  assert.equal(results[0].box.x,.64);
  assert.equal(results[0].slug,'apple');
});
test('fast strokes cover gaps, include a single dot and preserve prior undo frames',()=>{
  const index=50*mask.width+100;
  assert.equal(mask.data[index],255);
  assert.equal(cut.data[index],0);
  const fixed=strokeMask(cut,[{x:.5,y:.5}],9,true);
  assert.equal(fixed.data[index],255);
  assert.equal(cut.data[index],0);
  assert.equal(fixed.data[70*mask.width+100],0);
  assert.equal(fixed.data[0],255);
  assert.equal(strokeMask(cut,[],5,true),cut);
});
