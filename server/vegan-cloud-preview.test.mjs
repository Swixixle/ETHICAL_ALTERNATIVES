import {test} from 'node:test';
import assert from 'node:assert/strict';
import {logoDetail,previewPayload,chatAttachment,handoffQuestion} from '../client/src/utils/cloudPreview.js';

import {groupScene,candidate,sceneRows} from '../client/src/utils/sceneResults.js';

const selection={url:'data:image/jpeg;base64,abc=',point:{x:.4,y:.6,id:123},whole:false};
const scene='data:image/jpeg;base64,def=';
test('a selection sends exactly the approved JPEG with no coordinates by default',()=>{
  assert.deepEqual(previewPayload(selection,''),{consent:'selection',image:'abc='});
  assert.throws(()=>previewPayload({...selection,url:'blob:something'}));
});
test('separate context uses only the approved previews and normalized coordinates',()=>{
  assert.deepEqual(previewPayload(selection,scene),{consent:'selection+scene',image:'abc=',scene:'def=',point:{x:.4,y:.6}});
  assert.deepEqual(previewPayload({...selection,whole:true},scene),{consent:'full-photo',image:'abc='});
});

test('one clipboard attachment contains only selected pixels and the visible question unless the scene is included',async t=>{
  const operations=[];
  const source={canvas:{width:640,height:520},label:'Product cutout',text:'private text'};
  const whole={canvas:{width:150,height:300}};
  const previous=globalThis.document;
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document});
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    return {getContext:()=>({
      fillRect(){},fillText(text){operations.push(text)},drawImage(c){operations.push(c)}
    }),toBlob(callback,format){callback(new Blob(['test'],{type:format}))}};
  }};
  const single=await chatAttachment(source,null);
  assert.equal(single.type,'image/png');
  assert.deepEqual(operations,[...handoffQuestion(false),source.label,source.canvas]);
  assert.ok(!operations.includes(whole.canvas));
  assert.ok(!operations.includes(source.text));
  operations.length=0;
  await chatAttachment(source,whole);
  assert.deepEqual(operations.filter(x=>typeof x==='object'),[source.canvas,whole.canvas]);
  assert.match(operations[3],/separately/);
});

test('a scene inventory has its own consent and contains no answer or location',()=>{
  const preview={...selection,whole:true,inventory:true,detail:{x:.5},brand:'Private guess'};
  assert.deepEqual(previewPayload(preview,scene),{consent:'inventory',image:'abc='});
  assert.match(handoffQuestion(false,true).join(' '),/brands/);
});
test('one logo is mapped to preview coordinates without supplying a guess',()=>{
  const frame={x:.25,y:.125,w:.5,h:.5};
  const mark={name:'Local guess',method:'logo',box:{x:.375,y:.375,w:.125,h:.0625}};
  const detail=logoDetail(frame,[mark]);
  assert.deepEqual(detail,{x:.25,y:.5,w:.25,h:.125});
  assert.deepEqual(previewPayload({...selection,detail}),{consent:'selection',image:'abc=',detail});
  assert.deepEqual(previewPayload({...selection,detail},scene).detail,detail);
  assert.equal(logoDetail(frame,[mark,mark]),undefined);
  assert.equal(logoDetail(frame,[{...mark,method:'print'}]),undefined);
  assert.equal(logoDetail({...frame,x:.49},[mark]),undefined);
});

test('scene agreement requires both the same mark and a nearby position',()=>{
  const mark=x=>candidate({name:'Example',box:{x,y:.2,w:.1,h:.1}},[]);
  const right=mark(.8),left=mark(.1);
  const groups=groupScene([right,left],[]);
  const ai={brand:'Example',item:'Bag',x:.82,y:.24};
  const other={...ai,brand:'Other',x:.15};
  const rows=sceneRows(groups,[ai,other,{...ai,x:.5},{...ai,x:-1}]);
  assert.equal(rows.length,4);
  assert.equal(rows.filter(r=>r.hit.method==='ai').length,2);
  assert.equal(rows.find(r=>r.hit===left).ai,undefined);
  assert.equal(rows.find(r=>r.hit===right).ai,ai);
  assert.equal(sceneRows(groups).length,2);
  assert.equal(left.ai,undefined);
});
