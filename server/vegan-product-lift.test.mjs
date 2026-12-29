import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bounds,focusArea,projectMask,fitsPrompt} from '../client/src/utils/productLift.js';

test('clipped zoom keeps edge products aligned without shrinking the whole photo',()=>{
  const b={x:.88,y:0,w:.12,h:.28};
  const a=focusArea(b);
  assert.equal(a.x+a.w,1);
  assert.equal(a.y,0);
  assert.ok(a.x<b.x&&a.h>b.h);
});
test('zoomed mask returns to the same pixels and no neighboring surface',()=>{
  const a={x:.25,y:.5,w:.5,h:.5};
  const m=projectMask({width:3,height:3,data:Uint8ClampedArray.from([255,255,255,255,0,255,255,255,255])},a,18,18);
  const b=bounds(m);
  assert.equal(b.y,.5);
  assert.equal(b.h,.5);
  assert.equal(m.data[13*18+9]<128,true);
  assert.equal(m.data[12*18+2],0);
  assert.ok(fitsPrompt(m,{x:.33,y:.6},a));
  assert.ok(!fitsPrompt(m,{x:.33,y:.6},{x:.75,y:0,w:.22,h:.32}));
  assert.ok(!fitsPrompt(m,{x:.05,y:.4},a));
});
test('a proposal containing the entire background or no foreground is skipped',()=>{
  const mask={width:10,height:10,data:new Uint8ClampedArray(100)};
  assert.equal(bounds(mask),null);
  mask.data.fill(255);
  assert.equal(fitsPrompt(mask,{x:.5,y:.5}),false);
});
