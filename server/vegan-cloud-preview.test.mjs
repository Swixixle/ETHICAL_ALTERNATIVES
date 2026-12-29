import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewPayload} from '../client/src/utils/cloudPreview.js';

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
