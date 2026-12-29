import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeBrush,fitView,zoomAt} from '../client/src/utils/edgeBrush.js';

const w=112,h=160;
const i=(x,y)=>y*w+x;
const point=(x,y)=>({x:(x+.5)/w,y:(y+.5)/h});
const mask=()=>({width:w,height:h,data:new Uint8ClampedArray(w*h)});
function scene(){
  const image={width:w,height:h,data:new Uint8ClampedArray(w*h*4)};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const tint=Math.floor(y*.26);
    const strap=(x>=48&&x<=56)||(x>=60&&x<=65);
    image.data.set(strap?[172+tint,134+tint,87+tint,255]:[242,233,220,255],4*i(x,y));
  }
  return image;
}

test('a wide stroke adds a shaded strap without the gap or neighboring strap',()=>{
  const initial=mask();initial.data[i(80,1)]=255;
  const result=edgeBrush(initial,scene(),[point(52,12),point(52,142)],22,true);
  for(let y=12;y<=142;y++){
    for(const x of [48,50,56])assert.equal(result.data[i(x,y)],255);
    for(const x of [44,57,59,60,63,66])assert.equal(result.data[i(x,y)],0);
  }
  assert.equal(initial.data[i(52,20)],0);
  assert.equal(result.data[i(80,1)],255);
});
test('erasing between straps keeps both edges, including when the pointer slips',()=>{
  const initial=mask();initial.data.fill(255);
  const result=edgeBrush(initial,scene(),[point(58,12),point(58,82),point(49,99)],20,false);
  assert.equal(result.data[i(57,82)],0);
  assert.equal(result.data[i(56,82)],255);
  assert.equal(result.data[i(60,82)],255);
  assert.equal(result.data[i(49,99)],255);
  assert.equal(initial.data[i(57,82)],255);
});
test('a single dab respects alpha, border pixels, blank strokes and undo frames',()=>{
  const image=scene(),initial=mask();
  image.data[3]=0;
  const result=edgeBrush(initial,image,[point(1,0)],5,true);
  assert.equal(result.data[0],0);assert.equal(result.data[1],255);
  assert.equal(result.data[w-1],0);assert.equal(initial.data[1],0);
  assert.equal(edgeBrush(result,image,[],12,true),result);
  assert.equal(edgeBrush(result,image,[point(1,0)],8,false),result);
});
test('manual fallback can paint over a contrasting edge',()=>{
  const initial=mask();
  const result=edgeBrush(initial,null,[point(50,60)],19,true);
  assert.equal(result.data[i(57,60)],255);
  assert.equal(result.data[i(52,80)],0);
});
test('zoom anchors the chosen point and bounds panning to actual pixels',()=>{
  const fitted=fitView(1,-1,5);
  const zoomed=zoomAt(fitted,4,{x:.75,y:.25});
  assert.deepEqual(zoomed,{scale:4,x:-2.25,y:-.75});
  assert.deepEqual(fitView(15,-18,35),{scale:8,x:-7,y:0});
  assert.deepEqual(zoomAt(zoomed,.25),fitted);
});
