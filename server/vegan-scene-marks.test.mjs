import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectSceneMarks,scanSceneMarks} from '../client/src/utils/sceneMarks.js';
import shapes from '../client/src/utils/shapes.json' with {type:'json'};
import more from '../client/src/utils/sceneShapes.json' with {type:'json'};

// Deterministic, synthetic RGBA data. No screenshots or external calls.
function photo(w=640,h=360){
  const pixels=new Uint8ClampedArray(w*h*4).fill(255);
  function paint(x,y,width,height,color){
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const p=(x+i+(y+j)*w)*4;
      for(let c=0;c<3;c++)pixels[p+c]=color[c];
    }
  }
  function symbol(name,x,y,width,color=[18,20,22]){
    const [a,b,hex]=shapes[name]||more[name];
    const height=Math.round(width*(100+b)/(100+a));
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const intensity=parseInt(hex[Math.floor(j/height*24)*24+Math.floor(i/width*24)],16)/15;
      for(let c=0;c<3;c++){
        const k=(x+i+(j+y)*w)*4+c;
        pixels[k]+=intensity*(color[c]-pixels[k]);
      }
    }
  }
  function target(x,y,r){
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const d=Math.hypot(i,j)/r;
      if(d<.34||(d>.66&&d<1))paint(x+i,y+j,1,1,[214,34,37]);
    }
  }
  function panes(x,y){
    for(const [n,c] of [[242,80,34],[127,186,0],[0,164,239],[255,185,0]].entries())
      paint(x+(n%2)*29,y+Math.floor(n/2)*29,26,26,c);
  }
  function noise(){
    let seed=220;
    for(let i=0;i<pixels.length;i++){
      seed=Math.imul(seed,1664525)+1013904223|0;
      if(i%4!==3)pixels[i]+=((seed>>>24)-128)*.12;
    }
  }
  return {paint,target,panes,noise,symbol,detect:p=>detectSceneMarks(pixels,w,h,p)};
}

test('marks at different scales survive an off-centre, noisy, text-free image',()=>{
  const f=photo();
  f.paint(24,37,235,180,[30,60,81]);
  f.symbol('Nike',44,88,158,[246,244,239]);
  f.target(515,86,47); f.panes(370,253);f.noise();
  const hits=f.detect({x:.80,y:.24});
  assert.deepEqual(hits.map(v=>v.slug).sort(),['microsoft','nike','target']);
  assert.equal(hits[0].slug,'target');
  assert.equal(f.detect({x:.61,y:.8})[0].slug,'microsoft');
  for(const {box:b,level} of hits){
    assert.ok(b.x>=0&&b.y>=0&&b.w>0&&b.h>0&&b.x+b.w<=1&&b.y+b.h<=1);
    assert.equal(level,'possible');
  }
});

test('two identical marks on separate products survive, but threshold duplicates do not',()=>{
  const f=photo();
  f.target(68,48,29);f.target(520,229,79);f.noise();
  const hits=f.detect({x:.09,y:.15});
  assert.equal(hits.length,2);
  assert.ok(hits.every(hit=>hit.slug==='target'));
  assert.ok(hits[0].box.x<hits[1].box.x);
});

test('a logo mosaic is matched on pixels without requiring OCR',()=>{
  const f=photo();
  f.symbol('Apple',13,11,60);
  f.symbol('Nike',180,47,102);
  f.symbol('Instagram',414,62,59,[83,84,97]);
  f.symbol('Twitter',85,200,68,[5,152,221]);
  f.symbol('Starbucks',355,214,85);
  f.noise();
  assert.deepEqual(f.detect().map(h=>h.name).sort(),['Apple','Instagram','Nike','Starbucks','Twitter']);
});

test('reject blank photos, arbitrary colored blocks, grids, discs and incomplete pane sets',()=>{
  const f=photo();
  assert.deepEqual(f.detect(),[]);
  f.paint(10,10,173,177,[206,9,0]);
  f.paint(230,40,33,33,[219,47,8]);
  f.paint(265,40,33,33,[127,186,0]);
  for(let j=0;j<10;j++)for(let i=0;i<8;i++)
    f.paint(40+12*i,220+10*j,5,7,[10,10,10]);
  for(let j=-53;j<=53;j++)for(let i=-53;i<=53;i++)
    if(Math.hypot(i,j)<=53)f.paint(462+i,199+j,1,1,[224,20,15]);
  f.noise();
  assert.deepEqual(f.detect(),[]);
});

test('empty or oversized inputs abstain',()=>{
  assert.deepEqual(scanSceneMarks(null),[]);
  assert.deepEqual(detectSceneMarks(null,24,24),[]);
  assert.deepEqual(detectSceneMarks(new Uint8Array(400),200,100),[]);
  assert.deepEqual(detectSceneMarks(new Uint8Array(4*1024*1024),1024,1024),[]);
});


test('a shadowed, projected red ring and a disconnected stripe mark are separate',()=>{
  const f=photo();
  for(let j=-47;j<=47;j++)for(let i=-68;i<=68;i++){
    const d=Math.hypot(i/68,j/47);
    if(d<.33||(d>.68&&d<1))f.paint(i+420,j+209,1,1,[171,17,25]);
  }
  f.symbol('Adidas',20,103,120); f.noise();
  assert.deepEqual(f.detect().map(h=>h.slug).sort(),['adidas','target']);
});
