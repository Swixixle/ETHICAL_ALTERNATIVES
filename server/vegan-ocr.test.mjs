import test from 'node:test';
import assert from 'node:assert/strict';
import {readVeganText,readNames,cancelRead} from '../client/src/utils/scanVision.js';

// Stand-ins for the browser and the worker. No camera, network or OCR assets.
const photo={naturalWidth:3200,naturalHeight:2400};
const video={readyState:4,videoWidth:1920,videoHeight:1080};
function mockBrowser(t,recognize){
  const calls={opened:0,closed:0,modes:[],draws:[],errors:[]};
  t.after(()=>{cancelRead();delete globalThis.document;delete globalThis.window});
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    return {getContext:()=>({
      fillRect(){},drawImage(...args){calls.draws.push(args)},
      getImageData:()=>({data:new Uint8ClampedArray(4)}),putImageData(){}
    })};
  }};
  const origin='https://test.invalid';
  globalThis.window={location:{origin},Tesseract:{async createWorker(lang,oem,options){
    calls.opened++;
    calls.errors.push(options.errorHandler);
    assert.equal(lang,'eng');
    for(const key of ['workerPath','langPath','corePath'])assert.ok(options[key].startsWith(origin+'/ocr'));
    return {
      async setParameters(p){calls.modes.push(p.tessedit_pageseg_mode)},
      async recognize(canvas){return {data:await recognize(canvas)}},
      terminate(){calls.closed++}
    };
  }}};
  return calls;
}

test('full labels keep late ingredients, percentages and qualifiers without changing the brand reader',async t=>{
  const text='95% cotton, 5% elastane\nIngredients: '+ 'oats, '.repeat(300)+'milk.\nMay contain wheat.';
  const calls=mockBrowser(t,()=>({text:text+'\n',confidence:91}));
  const status=[];
  assert.equal(await readVeganText(photo,s=>status.push(s)),text);
  assert.deepEqual(calls.draws[0],[photo,0,0,3200,2400,0,0,2048,1536]);
  assert.equal((await readNames({},[],null,null,true)).text,text.slice(0,400));
  assert.equal(calls.opened,1);
  assert.deepEqual(calls.modes,['6','11']);
  assert.ok(status.some(s=>s.includes('label')));
});

test('video waits for a frame, shares overlapping requests and refreshes later frames',async t=>{
  let frame=0;
  const calls=mockBrowser(t,()=>({text:'frame '+(++frame),confidence:91}));
  assert.equal(await readVeganText({...video,readyState:1}),'');
  assert.equal(await readVeganText({naturalWidth:0,naturalHeight:0}),'');
  assert.equal(calls.opened,0);
  const results=await Promise.all([readVeganText(video),readVeganText(video)]);
  assert.deepEqual(results,['frame 1','frame 1']);
  assert.deepEqual(calls.draws,[[video,0,0,1920,1080,0,0,1440,810]]);
  assert.equal(await readVeganText(video),'frame 2');
  assert.equal(calls.opened,1);
});

test('unclear text gets one full-height fallback, never two concatenated lists',async t=>{
  const samples=[{text:'unreadable',confidence:23},{text:'May contain milk',confidence:89}];
  const calls=mockBrowser(t,c=>{
    assert.deepEqual([c.width,c.height],[2048,1536]);
    return samples.shift();
  });
  assert.equal(await readVeganText(photo),'May contain milk');
  assert.deepEqual(calls.modes,['6','11']);
});

test('stop interrupts the worker, drops queued photos and allows an immediate restart',async t=>{
  let started;
  const busy=new Promise(resolve=>{started=resolve});
  const calls=mockBrowser(t,()=>{
    if(calls.opened===1){started();return new Promise(()=>{})}
    return {text:'new label',confidence:90};
  });
  const first=readVeganText(video),next=readVeganText(photo);
  await busy;
  cancelRead();
  const fresh=readVeganText(video);
  await Promise.all([assert.rejects(first,/interrupted/),assert.rejects(next,/Photo changed/)]);
  assert.equal(await fresh,'new label');
  assert.equal(calls.closed,1);
  assert.equal(calls.opened,2);
});

test('snap still keeps a frozen full-resolution frame after camera cancellation',async t=>{
 const calls=mockBrowser(t,c=>{
  assert.equal(c.width,2304);
  assert.equal(c.height,1296);
  return {text:'Ingredients: salt. May contain milk.',confidence:96};
 });
 const frame={width:2304,height:1296,getContext(){}};
 const live=readVeganText(video);
 cancelRead();
 await assert.rejects(live,/Photo changed|interrupted/);
 assert.equal(await readVeganText(frame),'Ingredients: salt. May contain milk.');
 // The initial live tick takes one snapshot. The frozen tap must not draw
 // from the camera again after the stream has stopped.
 assert.deepEqual(calls.draws,[[video,0,0,1920,1080,0,0,1440,810]]);
});

test('four panels share one idle reader until its timeout or an explicit clear',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const sides=['Shampoo','Ingredients: water, glycerin','UPC 036000291452','Lot 1234'];
 let index=0;
 const calls=mockBrowser(t,()=>({text:sides[index++],confidence:95}));
 for(const side of sides){
  if(index)cancelRead({keepIdle:true}); // Add side
  assert.equal(await readVeganText(video),side);
  cancelRead({keepIdle:true}); // successful camera stop
  t.mock.timers.tick(10000);
  assert.equal(calls.opened,1);
  assert.equal(calls.closed,0);
 }
 t.mock.timers.tick(15000);
 assert.equal(calls.closed,1);
 index=0;
 await readVeganText(photo);
 assert.equal(calls.opened,2);
 cancelRead();
 assert.equal(calls.closed,2);
});

test('keeping an idle worker never preserves queued or in-flight reads',async t=>{
 let started;
 const busy=new Promise(resolve=>{started=resolve});
 let tick=0;
 const calls=mockBrowser(t,()=>{
  if(++tick===2){started();return new Promise(()=>{})}
  return {text:'Panel '+tick,confidence:95};
 });
 await readVeganText(photo);
 const queued=readVeganText(photo);
 cancelRead({keepIdle:true});
 await assert.rejects(queued,/Photo changed/);
 assert.equal(calls.closed,0);
 const active=readVeganText(video);
 await busy;
 cancelRead({keepIdle:true});
 await assert.rejects(active,/interrupted/);
 assert.equal(calls.closed,1);
 assert.equal(await readVeganText(video),'Panel 3');
 assert.equal(calls.opened,2);
});

test('worker errors still cancel a later panel, but a retired reader cannot cancel its replacement',async t=>{
 let tick=0;
 const calls=mockBrowser(t,()=>{
  if(++tick===2){calls.errors[0]();return new Promise(()=>{})}
  if(tick===3)calls.errors[0]();
  return {text:'Panel '+tick,confidence:95};
 });
 await readVeganText(photo);
 cancelRead({keepIdle:true});
 await assert.rejects(readVeganText(video),/interrupted/);
 assert.equal(calls.closed,1);
 assert.equal(await readVeganText(video),'Panel 3');
 assert.equal(calls.opened,2);
});
