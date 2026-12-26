// Standalone synthetic geometry checks. Run with node server/mark-tests.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markHints} from '../client/src/utils/scanMarks.js';

function detect(shape,color=[247,205,12],width=180,height=160){
  const rgba=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const active=shape((x-20)/(width-40),(y-20)/(height-40));
    rgba.set(active?[...color,255]:[23,23,28,255],(y*width+x)*4);
  }
  return markHints(rgba,width,height).map(m=>m.slug);
}
function arch(center,x,y){
  if(y<0||y>1)return false;
  const d=Math.abs(x-center);
  return (d/.30)**2+(y-1)**2<=1 && (d/.164)**2+((y-1)/.90)**2>=1;
}
const pair=(x,y)=>arch(.30,x,y)||arch(.70,x,y);
test('two connected golden arches give one tentative hint',()=>{
  assert.deepEqual(detect(pair),['mcdonalds']);
});
test('a single arch, similarly colored bars, a block M and blue arches abstain',()=>{
  assert.deepEqual(detect((x,y)=>arch(.50,x,y)),[]);
  assert.deepEqual(detect((x,y)=>y>=0&&y<=1&&[.1,.5,.9].some(c=>Math.abs(c-x)<.09)),[]);
  assert.deepEqual(detect((x,y)=>x>=0&&x<=1&&y>=0&&y<=1&&
    (x<.13||x>.87||Math.abs(y-Math.min(x,1-x))<.13)),[]);
  assert.deepEqual(detect(pair,[12,99,245]),[]);
});
// A cluster of italic strokes over a three-part hook.
function strokes(x,y){
  if(y<0||y>.5)return false;
  const u=x+.29*y;
  return [.23,.34,.45,.56,.67].some(c=>u>=c&&u<c+.085);
}
function hook(x,y){
  if(x<0||x>1||y<0||y>1)return false;
  const heel=x<.08&&y>.48;
  const arc=y>.71&&x<.32&&y<=1.05-.57*x;
  const wedge=y>.41+.40*(1-x)&&y<.42+.61*(1-x);
  return heel||arc||wedge;
}
test('generic italic lettering and a hook in isolation both abstain',()=>{
  for(const fn of [strokes,hook,()=>true,()=>false,(x,y)=>Math.abs(x-y)<.08]){
    assert.deepEqual(detect(fn,[228,228,228],240,146),[]);
  }
});
test('no oversized or malformed image handling',()=>{
  assert.deepEqual(markHints(null,70,70),[]);
  assert.deepEqual(markHints(new Uint8Array(200),100,30),[]);
  assert.deepEqual(markHints(new Uint8Array(300*300*4),300,300),[]);
});

test('combined italic strokes with a light curved taper can produce a hint',()=>{
  assert.deepEqual(detect((x,y)=>strokes(x,y)||hook(x,y),[225,225,225],240,146),['nike']);
});
