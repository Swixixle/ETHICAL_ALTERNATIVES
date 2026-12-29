import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewPayload,chatAttachment,handoffQuestion} from '../client/src/utils/cloudPreview.js';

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
