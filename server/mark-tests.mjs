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

import {ringHints} from '../client/src/utils/scanRings.js';
import {angleHints} from '../client/src/utils/scanAngle.js';
const fixture=(pixel,w=180,h=160)=>{
  const data=new Uint8Array(4*w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([...pixel(x,y),255],4*(y*w+x));
  return data;
};
test('a white center and ring on red survive perspective, but a white disc fails',()=>{
  for(const rx of [32,44,59]){
    const make=inner=>fixture((x,y)=>{
      const r=Math.hypot((x-93)/rx,(y-80)/60);
      return r<inner||(r>.66&&r<1)?[240,240,240]:[150,31,34];
    });
    const at=p=>ringHints(p,180,160,{x:.52,y:.52}).map(m=>m.slug);
    assert.deepEqual(at(make(.32)),['target']);
    assert.deepEqual(at(make(.99)),[]);
    assert.deepEqual(at(make(0)),[]);
    assert.deepEqual(ringHints(make(.3),180,160,{x:.03,y:.07}),[]);
  }
});
test('plain green rings and two colored panes are insufficient',()=>{
  const p=fixture((x,y)=>{const r=Math.hypot(x-90,y-80);
    return r>48&&r<68?[23,88,32]:[212,214,213]});
  assert.deepEqual(ringHints(p,180,160,{x:.5,y:.5}),[]);
  const panes=fixture((x,y)=>y<73&&x>20&&x<160?(x<90?[236,48,44]:[90,166,40]):[15,12,35]);
  assert.deepEqual(angleHints(panes,180,160,{x:.51,y:.39}),[]);
  assert.deepEqual(angleHints(panes,180,160,{x:-.5,y:.7}),[]);
});
