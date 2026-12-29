import {test} from 'node:test';
import assert from 'node:assert/strict';
import {refineSubject} from '../client/src/utils/subjectEdges.js';
import {subjectMask} from '../client/src/utils/subjectMask.js';

const width=540,height=400;
const at=(x,y)=>x+y*width;
function scene(){
  const data=new Uint8ClampedArray(width*height*4);
  const alpha=new Uint8ClampedArray(width*height);
  function paint(x,y,w,h,color,value){
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      if(color)data.set([...color,255],4*at(i,j));
      if(value!==undefined)alpha[at(i,j)]=value;
    }
  }
  paint(0,0,width,height,[240,242,245],0);
  return {image:{width,height,data},alpha,paint};
}

test('color boundaries restore narrow straps while a separate article stays excluded',()=>{
  const {image,alpha,paint}=scene();
  paint(110,100,180,220,[90,62,34],255);
  paint(180,23,12,77,[106,78,50]);
  paint(290,140,100,100,[108,80,51]);
  paint(293,255,70,8,[80,42,180]);
  const m=refineSubject(image,alpha);
  assert.ok(m[at(186,35)]>235);
  assert.ok(m[at(186,99)]>235);
  assert.ok(m[at(175,55)]<20);
  assert.ok(m[at(313,171)]<20);
  assert.ok(m[at(327,260)]<20);
});

test('misaligned coarse edges move to the actual visible contour',()=>{
  const {image,alpha,paint}=scene();
  paint(106,127,166,173,[17,38,90]);
  paint(109,125,166,173,null,255);
  const before=image.data.slice();
  const m=refineSubject(image,alpha);
  assert.ok(m[at(107,192)]>230);
  assert.ok(m[at(273,210)]<25);
  assert.deepEqual(image.data,before);
});

test('off-logo taps preserve internal holes and do not cross a neighboring object',()=>{
  const {image,alpha,paint}=scene();
  paint(90,95,240,240,[86,48,11],255);
  paint(118,130,40,36,[211,40,55]);
  paint(152,30,122,65,[86,48,11],255);
  paint(164,42,98,53,[240,242,245],0);
  paint(310,175,195,115,[20,61,85],0);
  const pred={width,height,data:Float32Array.from(alpha,v=>v/255)};
  const m=subjectMask(image,{x:.42,y:.63},pred);
  assert.ok(m[at(137,150)]>220);
  assert.ok(m[at(158,60)]>220);
  assert.ok(m[at(255,52)]<25);
  assert.ok(m[at(318,181)]<25);
});

