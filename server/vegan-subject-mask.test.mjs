import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subjectMask} from '../client/src/utils/subjectMask.js';

const width=240,height=160,at=(x,y)=>x+y*width;
function photo(){
  const data=new Uint8ClampedArray(width*height*4);
  function rect(x,y,w,h,color){
    for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++)data.set([...color,255],4*at(u,v));
  }
  rect(0,0,width,height,[181,161,130]);
  return {image:{width,height,data},rect};
}
const point=(x,y)=>({x:x/width,y:y/height});
function logits(fn){
  const data=Float32Array.from({length:width*height},(_,k)=>fn(k%width,Math.floor(k/width))?6:-6);
  return {width,height,data};
}
function check(mask,inside,outside){
  assert.ok(mask instanceof Uint8ClampedArray);
  assert.equal(mask.length,width*height);
  for(const [x,y] of inside)assert.ok(mask[at(x,y)]>=235,`missing subject at ${x},${y}`);
  for(const [x,y] of outside)assert.ok(mask[at(x,y)]<=20,`background left at ${x},${y}`);
}

test('a tap on a contrasting sticker includes the product but excludes an overlapping neighbor',()=>{
  const {image,rect}=photo();
  rect(15,20,125,115,[28,68,78]);
  rect(38,53,31,28,[244,222,156]);
  rect(112,59,95,87,[229,241,249]);
  rect(148,94,21,21,[220,5,4]);
  const copy=image.data.slice();
  check(subjectMask(image,point(47,63)),[[47,63],[25,100],[132,50]],[[144,91],[119,111],[1,150]]);
  check(subjectMask(image,point(157,101)),[[157,101],[124,66],[200,140]],[[28,95],[77,42]]);
  assert.deepEqual(image.data,copy);
});

test('a handle retains its hole with and without a model',()=>{
  const {image,rect}=photo();
  rect(46,48,138,87,[42,74,110]);
  rect(73,10,67,48,[42,74,110]);
  rect(81,19,51,29,[181,161,130]);
  const pred=logits((x,y)=>image.data[4*at(x,y)]===42);
  for(const model of [null,pred]){
    check(subjectMask(image,point(110,96),model),[[110,93],[105,14],[77,32]],[[114,31],[217,98]]);
  }
});

test('foreground contact with the frame does not erase the selected product',()=>{
  const {image,rect}=photo();
  rect(48,0,131,160,[30,73,54]);
  check(subjectMask(image,point(100,90)),[[55,3],[121,83],[105,159]],[[40,75],[220,88]]);
});

test('a coarse probability map can isolate objects even when their colors match',()=>{
  const {image}=photo();
  const data=Float32Array.from({length:40*20},(_,i)=>{
    const x=i%40,y=Math.floor(i/40);
    return ((x>4&&x<17)||(x>18&&x<36))&&y>2&&y<17 ? .95 : .04;
  });
  const model={data,width:40,height:20};
  check(subjectMask(image,point(73,64),model),[[63,82],[95,55]],[[130,74],[220,88],[75,10]]);
  check(subjectMask(image,point(125,74),model),[[147,70],[186,103]],[[63,82],[95,55],[215,10]]);
});

test('a model pointing at another product falls back to the one under the eye',()=>{
  const {image,rect}=photo();
  rect(24,34,64,67,[50,157,92]);
  const model=logits((x,y)=>x>130&&x<190&&y>32&&y<126);
  check(subjectMask(image,point(50,80),model),[[60,60]],[[165,75],[21,80]]);
});

test('invalid taps, uniform background and malformed images abstain',()=>{
  const {image}=photo();
  assert.equal(subjectMask(image,point(55,55)),null);
  assert.equal(subjectMask(image,point(55,55),logits(()=>true)),null);
  assert.equal(subjectMask(image,point(-1,5)),null);
  assert.equal(subjectMask({},point(1,1)),null);
  assert.equal(subjectMask(image,null),null);
});

test('a shaded loop, broad fabric panels and an embedded label form one product',()=>{
  const {image,rect}=photo();
  rect(0,0,width,height,[200,184,150]);
  rect(52,55,126,76,[234,225,204]);
  rect(52,110,126,3,[90,75,70]);
  rect(84,13,62,43,[183,158,125]);
  rect(90,19,50,36,[200,184,150]);
  rect(102,69,26,23,[174,18,28]);
  check(subjectMask(image,point(115,81)),[[55,115],[121,82],[134,16],[87,40]],[[105,35],[194,107]]);
});

test('the model retains the chosen sticker, excludes other islands and preserves source alpha',()=>{
  const {image,rect}=photo();
  rect(12,18,117,102,[167,89,22]);
  rect(38,50,29,21,[255,255,255]);
  image.data[at(24,77)*4+3]=93;
  const model=logits((x,y)=>(x>11&&x<129&&y>17&&y<120&&!(x>=38&&x<67&&y>=50&&y<71))||
    (x>142&&x<218&&y>28&&y<140));
  const mask=subjectMask(image,point(53,61),model);
  check(mask,[[53,61],[43,46]],[[173,93],[139,23]]);
  assert.equal(mask[at(24,77)],93);
});

test('uniform or malformed probability maps do not block local isolation',()=>{
  const {image,rect}=photo();
  rect(23,40,106,73,[24,66,114]);
  for(const pred of [{data:new Float32Array(9),width:3,height:3},
      {data:new Float32Array([0,1,0,NaN]),width:2,height:2},
      {data:new Float32Array(4),width:3,height:3}])
    check(subjectMask(image,point(50,52),pred),[[57,81]],[[160,60],[39,34]]);
});

test('a logo-only prediction expands to a well-supported enclosing product',()=>{
  const {image,rect}=photo();
  rect(30,14,128,116,[31,61,73]);
  rect(60,51,45,23,[236,242,248]);
  const mark=logits((x,y)=>x>=60&&x<105&&y>=51&&y<74);
  check(subjectMask(image,point(84,61),mark),[[40,40],[83,65],[148,97]],[[203,115],[13,36]]);
});

test('a small object away from the main subject keeps its model selection',()=>{
  const {image,rect}=photo();
  rect(30,14,128,116,[31,61,73]);
  rect(167,51,45,23,[236,242,248]);
  const mark=logits((x,y)=>x>=167&&x<212&&y>=51&&y<74);
  check(subjectMask(image,point(190,61),mark),[[183,59]],[[46,71],[150,64],[219,61]]);
});

test('strong contour agreement restores a narrow handle missing from the model',()=>{
  const {image,rect}=photo();
  rect(40,54,140,80,[37,58,113]);
  rect(66,20,70,38,[37,58,113]);
  rect(71,25,60,29,[181,161,130]);
  const body=logits((x,y)=>x>=40&&x<180&&y>=54&&y<134);
  check(subjectMask(image,point(105,78),body),[[102,22],[68,37],[105,70]],[[88,38],[202,35]]);
});
test('a color region containing two attached objects cannot replace a distinct model outline',()=>{
  const {image,rect}=photo();
  rect(40,54,140,80,[37,58,113]);
  const half=logits((x,y)=>x>=40&&x<110&&y>=54&&y<134);
  check(subjectMask(image,point(68,89),half),[[55,80],[100,80]],[[141,85],[200,85]]);
});
