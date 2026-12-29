import test from 'node:test';
import assert from 'node:assert/strict';
import {candidate,locateMark,atPoint,groupScene,productArea,centerOf} from '../client/src/utils/sceneResults.js';

const profiles=[{name:'Nike Inc.',slug:'nike'},{name:'Apple Inc.',slug:'apple'},{name:'Alphabet Inc.',slug:'alphabet',aliases:['YouTube']}];
const symbol=(name,x,y)=>candidate({name,box:{x,y,w:.06,h:.055}},profiles);
test('one chip per visible brand with all its separate locations and logo evidence first',()=>{
 const a=symbol('Apple',.1,.25),b=symbol('Nike',.76,.22),second=symbol('Apple',.82,.77);
 const print=candidate({name:'Apple Inc.',slug:'apple',box:a.box,text:'Apple'},profiles,'print');
 const groups=groupScene([a,b,second],[print]);
 assert.deepEqual(groups.map(x=>[x.name,x.spots.length]),[['Apple',2],['Nike',1]]);
 assert.equal(groups[0].method,'logo');
 assert.equal(atPoint(groups[0].spots,{x:.84,y:.79},1),second);
 assert.equal(atPoint([a,b],{x:.72,y:.8},1.7),undefined);
});
test('taps prefer the actual mark to an adjacent name and do not acquire a parent record',()=>{
 const g=symbol('YouTube',.2,.2);
 assert.equal(g.slug,undefined);
 const a=symbol('Nike',.2,.2),b=symbol('Apple',.28,.2);
 assert.equal(atPoint([b,a],centerOf(a.box),1.4),a);
 assert.equal(atPoint([a,b],centerOf(b.box),.6),b);
 assert.equal(a.slug,'nike');
 assert.equal(a.name,'Nike');
 assert.equal(a.recordName,'Nike Inc.');
});
test('zoomed logo coordinates return to the full photo without drifting at an edge',()=>{
 const spot=locateMark({box:{x:.8,y:.8,w:.2,h:.2}},{x:.4,y:.5,w:.6,h:.5});
 assert.equal(spot.box.x,.88);
 assert.equal(spot.box.y,.9);
 for(const ratio of [.4,1,3]){
  const crop=productArea(spot.box,ratio);
  assert.ok(crop.x>=0&&crop.y>=0&&crop.x+crop.w<=1&&crop.y+crop.h<=1);
  assert.ok(crop.x<=spot.box.x&&crop.y<=spot.box.y);
 }
});
