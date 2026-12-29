import test from 'node:test';
import assert from 'node:assert/strict';
import {subjectMask} from '../client/src/utils/subjectMask.js';

function fixture(){
 const width=268,height=218,data=new Uint8ClampedArray(width*height*4);
 function rect(x,y,w,h,rgb){
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.set([...rgb,255],4*(j*width+i));
 }
 rect(0,0,width,height,[189,174,152]);
 const at=(x,y,prediction)=>subjectMask({width,height,data},{x:x/width,y:y/height},prediction);
 const expect=(mask,inside,outside)=>{
   assert.ok(mask);
   for(const [x,y] of inside)assert.ok(mask[y*width+x]>=128,`missed ${x},${y}`);
   for(const [x,y] of outside)assert.ok(mask[y*width+x]<128,`leaked ${x},${y}`);
 };
 return {rect,at,expect,width,height};
}
test('banded containers include the cap and the base from either side of a colorful label',()=>{
 const {rect,at,expect}=fixture();
 for(const [x,y,body] of [[15,88,[131,22,56]],[130,103,[34,49,118]]]){
   rect(x+19,16,43,18,[71,86,74]);
   rect(x,34,84,160,body);
   rect(x,y,84,33,[241,227,140]);
   rect(x+4,y+11,52,7,[45,24,33]);
 }
 for(const [x,y] of [[33,57],[63,26],[64,172],[72,97]]){
   expect(at(x,y),[[40,52],[42,110],[48,23],[52,174]],[[114,98],[165,75],[185,151]]);
 }
 expect(at(187,157),[[151,51],[190,122],[167,24]],[[88,118],[28,96]]);
});
test('striped objects above and below a background gap remain separate',()=>{
 const {rect,at,expect}=fixture();
 rect(90,20,99,63,[70,75,33]);
 rect(90,117,99,72,[70,75,33]);
 expect(at(110,45),[[116,78]],[[116,98],[116,155]]);
});
test('a narrow open loop can select the whole product and leave its window clear',()=>{
 const {rect,at,expect}=fixture();
 const fabric=[40,100,155];
 rect(60,73,131,123,fabric);
 rect(85,22,82,51,[54,110,170]);
 rect(92,29,68,44,[189,174,152]);
 rect(191,83,50,105,[124,180,152]);
 expect(at(116,25),[[145,25],[88,52],[143,121]],[[122,46],[216,129],[42,77]]);
});
test('a valid model selection overrides any rule for joining panels',()=>{
 const {rect,at,expect,width,height}=fixture();
 rect(90,20,99,155,[42,74,135]);
 rect(90,82,99,36,[243,204,175]);
 const data=Float32Array.from({length:width*height},(_,i)=>{
   const x=i%width,y=Math.floor(i/width);
   return x>=90&&x<189&&y>=20&&y<82?.98:.01;
 });
 expect(at(110,45,{data,width,height}),[[116,68]],[[116,98],[116,155]]);
});

// A tap on the blank lower corner of a bag must preserve its printed
// emblem for the downstream detector without filling the loop above it.
test('off-logo taps preserve bag markings and a transparent handle window',()=>{
 const {rect,at,expect}=fixture();
 const fabric=[65,93,132];
 rect(47,68,150,132,fabric);
 rect(70,12,96,56,[81,108,148]);
 rect(78,20,80,48,[189,174,152]);
 rect(86,91,53,53,[160,35,21]);
 rect(94,99,37,37,[248,247,221]);
 rect(102,107,21,21,[160,35,21]);
 expect(at(181,180),[[110,115],[96,112],[117,14],[66,188]],[[114,44],[210,138]]);
});

