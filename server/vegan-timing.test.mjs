import test from 'node:test';
import assert from 'node:assert/strict';
import {createScanTest,rowLimit,testSummary,timingCsv} from '../client/src/utils/scanTest.js';
import {liveLens} from '../client/src/utils/labelLens.js';

function memory(){
 const data=new Map();
 return {data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};
}
function fixture(storage=memory()){
 let elapsed=0,epoch=Date.parse('2026-12-27T12:00:00Z');
 const reload=()=>createScanTest({clock:()=>1250+elapsed,wall:()=>epoch+elapsed,storage});
 return {storage,reload,recorder:reload(),advance:ms=>{elapsed+=ms},adjustWall:ms=>{epoch+=ms}};
}
const first={mode:'ingredients',side:1};

test('camera timing starts only after opting in and uses elapsed time across wall clock changes',()=>{
 const {recorder,storage,advance,adjustWall}=fixture();
 assert.equal(recorder.getSnapshot().active,false);
 assert.equal(recorder.begin(first),undefined);
 assert.equal(storage.data.size,0);
 recorder.start();
 advance(500);
 const scan=recorder.begin(first);
 advance(320);
 scan.ready();
 scan.frame(false);
 advance(700);
 adjustWall(-30000);
 scan.frame(true);
 scan.frame(false);
 advance(480);
 scan.finish('saved');
 const [row]=recorder.getSnapshot().rows;
 assert.equal(row.readyMs,320);
 assert.equal(row.elapsedMs,1500);
 assert.equal(row.snapMs,null);
 assert.equal(row.frames,3);
 assert.equal(row.retries,1);
 assert.equal(row.outcome,'saved');
 assert.equal(row.mode,'ingredients');
});

test('Snap still keeps one attempt open through processing and records the first finish only',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 const scan=recorder.begin({mode:'materials',side:1});
 advance(110);
 scan.ready();
 scan.frame(true);
 advance(1300);
 scan.snap();
 assert.equal(recorder.getSnapshot().rows.length,0);
 advance(920);
 scan.frame(true);
 scan.finish('partial');
 advance(800);
 scan.finish('error');
 const rows=recorder.getSnapshot().rows;
 assert.equal(rows.length,1);
 const [row]=rows;
 assert.equal(row.elapsedMs,2330);
 assert.equal(row.snapMs,1410);
 assert.equal(row.frames,2);
 assert.equal(row.retries,2);
 assert.equal(row.outcome,'partial');
});

test('four views stay grouped across a reload and a fresh first side starts another item',()=>{
 const {recorder,reload,advance}=fixture();
 recorder.start();
 recorder.begin(first).finish('saved');
 const resumed=reload();
 assert.equal(resumed.getSnapshot().active,true);
 assert.deepEqual(resumed.getSnapshot().rows,recorder.getSnapshot().rows);
 for(const [side,mode] of [[2,'company'],[3,'vegan'],[4,'materials']]){
  const attempt=resumed.begin({mode,side,add:true});
  advance(25);
  attempt.finish('saved');
 }
 resumed.begin({mode:'clothing',side:1}).finish('saved');
 const {rows}=resumed.getSnapshot();
 assert.deepEqual(rows.map(r=>[r.item,r.side,r.mode]).sort(),[
  [1,1,'ingredients'],[1,2,'company'],[1,3,'vegan'],[1,4,'materials'],[2,1,'clothing']
 ]);
 resumed.stop();
 const after=reload().getSnapshot();
 assert.equal(after.active,false);
 assert.deepEqual(after.rows,rows);
});

test('camera permission errors retain time to failure without inventing readiness or frames',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 const scan=recorder.begin(first);
 advance(1540);
 scan.finish('denied');
 const [row]=recorder.getSnapshot().rows;
 assert.equal(row.outcome,'denied');
 assert.equal(row.elapsedMs,1540);
 assert.equal(row.readyMs,null);
 assert.equal(row.snapMs,null);
 assert.equal(row.frames,0);
 assert.equal(row.retries,0);
});

test('stop cancels a pending read once and clear ignores late callbacks without removing unrelated data',()=>{
 const {recorder,reload,advance,storage}=fixture();
 storage.setItem('other','keep');
 recorder.start();
 const scan=recorder.begin(first);
 advance(80);
 recorder.stop();
 scan.finish('saved');
 const stopped=recorder.getSnapshot();
 assert.equal(stopped.active,false);
 assert.deepEqual(stopped.rows.map(r=>r.outcome),['cancelled']);
 assert.equal(stopped.rows[0].elapsedMs,80);
 assert.equal(recorder.begin(first),undefined);
 recorder.start();
 const late=recorder.begin(first);
 recorder.clear();
 late.ready();
 late.frame(true);
 late.finish('saved');
 for(const current of [recorder,reload()]){
  assert.equal(current.getSnapshot().active,false);
  assert.deepEqual(current.getSnapshot().rows,[]);
 }
 assert.equal(storage.getItem('other'),'keep');
});

test('raw scanner input and unrelated fields never appear in the timing record or storage',()=>{
 const {recorder,storage,reload}=fixture();
 const extra={text:'Private phrase',barcode:'036000291452',image:'data:image/png;base64,ABC',user:'shopper@example.test'};
 recorder.start();
 const scan=recorder.begin({...first,...extra});
 scan.ready(extra);
 scan.frame(false,extra);
 scan.finish('saved',extra);
 const restored=reload().getSnapshot();
 assert.equal(restored.rows.length,1);
 assert.doesNotMatch(JSON.stringify([recorder.getSnapshot(),restored,[...storage.data]]),
  /Private phrase|036000291452|data:image|shopper@example/);
});

test('blocked storage still allows timing, stopping and clearing in memory',()=>{
 const blocked=()=>{throw Error('Storage blocked')};
 const {recorder,advance}=fixture({getItem:blocked,setItem:blocked,removeItem:blocked});
 recorder.start();
 const scan=recorder.begin(first);
 advance(220);
 scan.finish('unreadable');
 recorder.stop();
 assert.equal(recorder.getSnapshot().temporary,true);
 const [row]=recorder.getSnapshot().rows;
 assert.equal(row.outcome,'unreadable');
 assert.equal(row.elapsedMs,220);
 recorder.clear();
 assert.deepEqual(recorder.getSnapshot().rows,[]);
});

test('automatic frame retries and restarting an unsaved side are separate measurements',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 const attempt=recorder.begin(first);
 attempt.frame(true);
 attempt.frame(false);
 advance(400);
 attempt.finish('timeout');
 advance(300);
 const again=recorder.begin(first);
 again.frame(false);
 advance(500);
 again.finish('saved');
 recorder.begin(first).finish('saved');
 const rows=recorder.getSnapshot().rows;
 assert.deepEqual(rows.map(r=>[r.item,r.retake,r.retries,r.itemMs]),[
  [1,false,1,400],[1,true,0,1200],[2,false,0,0]
 ]);
});

test('explicit retakes stay with the original item and a new item resets timing after a failure',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 recorder.begin(first).finish('saved');
 advance(280);
 recorder.begin({mode:'materials',side:1,retry:true}).finish('unreadable');
 recorder.newItem();
 const next=recorder.begin({mode:'materials',side:1});
 advance(120);
 next.finish('saved');
 assert.deepEqual(recorder.getSnapshot().rows.map(r=>[r.item,r.retake,r.itemMs]),[
  [1,false,0],[1,true,280],[2,false,120]
 ]);
});

test('changing lenses does not restart the clock and CSV reports still processing without arbitrary fields',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 const scan=recorder.begin(first);
 advance(80);
 scan.ready();
 scan.mode('vegan');
 scan.mode('arbitrary text');
 scan.frame(true);
 advance(100);
 scan.snap();
 advance(230);
 scan.finish('saved');
 const [row]=recorder.getSnapshot().rows;
 assert.equal(row.firstMode,'ingredients');
 assert.equal(row.mode,'vegan');
 const csv=timingCsv([{...row,text:'secret'}, {...row,mode:'bad'}, {...row,outcome:'private'}]);
 const [header,values,...rest]=csv.trim().split('\r\n');
 assert.deepEqual(rest,[]);
 const columns=header.split(',');
 const fields=values.split(',');
 assert.equal(columns.length,fields.length);
 assert.deepEqual(Object.fromEntries(columns.map((k,i)=>[k,fields[i]])),{
  started_utc:'2026-12-27T12:00:00.000Z',item:'1',side:'1',start_mode:'ingredients',end_mode:'vegan',
  outcome:'saved',elapsed_ms:'410',camera_ready_ms:'80',frames:'1',auto_retries:'1',retake:'0',
  snap_still:'1',snap_at_ms:'180',still_processing_ms:'230',item_elapsed_ms:'410'
 });
});

test('summary reports the median of saved attempts and counts all attempts and retries',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 const failed=recorder.begin(first);
 failed.frame(true);
 failed.snap();
 advance(1800);
 failed.finish('partial');
 assert.equal(testSummary(recorder.getSnapshot().rows).median,null);
 for(const elapsed of [500,200,300,800]){
  const scan=recorder.begin({...first,retry:elapsed===500});
  advance(elapsed);
  scan.finish('saved');
 }
 const {rows}=recorder.getSnapshot();
 assert.deepEqual(testSummary(rows),{count:5,saved:4,median:400,retries:1,retakes:1,snaps:1});
 assert.equal(testSummary(rows.slice(0,4)).median,300);
});

test('two hours idle ends opt-in on reload and before the next camera without clearing old rows',()=>{
 const {recorder,advance,reload}=fixture();
 recorder.start();
 recorder.begin(first).finish('saved');
 advance(2*60*60*1000-1);
 assert.equal(reload().getSnapshot().active,true);
 advance(1);
 assert.equal(reload().getSnapshot().active,false);
 assert.equal(recorder.begin(first),undefined);
 assert.equal(recorder.getSnapshot().active,false);
 assert.equal(recorder.getSnapshot().rows.length,1);
});

test('the history limit drops the oldest rows without resetting item numbers',()=>{
 const {recorder,reload}=fixture();
 recorder.start();
 for(let i=0;i<=rowLimit;i++)recorder.begin(first).finish('saved');
 const {rows,trimmed}=reload().getSnapshot();
 assert.equal(trimmed,true);
 assert.equal(rows.length,rowLimit);
 assert.equal(rows[0].item,2);
 assert.equal(rows.at(-1).item,rowLimit+1);
});

test('live retries exclude normal confirmations and switching lenses, including three-frame reads',()=>{
 const read=liveLens([]);
 assert.equal(read('','ingredients').retry,true);
 assert.equal(read('Fresh Bakery','ingredients').retry,true);
 assert.equal(read('Ingredients: milk','ingredients').retry,false);
 assert.equal(read('Ingredients: sugar, soy','ingredients').retry,true);
 const confirmed=read('Ingredients: sugar, soy','ingredients');
 assert.equal(confirmed.done,true);
 assert.equal(confirmed.retry,false);
 assert.equal(read('100% cotton','materials').retry,false);
 for(let i=1;i<=3;i++){
  const frame=read('Ingredients: water, corn, salt.','vegan');
  assert.equal(frame.done,i===3);
  assert.equal(frame.retry,false);
 }
});

test('an unstable vegan candidate is a retry while a confirming read is not',()=>{
 const read=liveLens([]);
 assert.equal(read('Ingredients: corn, salt','vegan').retry,false);
 assert.equal(read('Ingredients: milk','vegan').retry,true);
 const final=read('Ingredients: milk','vegan');
 assert.equal(final.retry,false);
 assert.equal(final.done,true);
});

test('a stopped additional side and the next attempt keep the same side and item',()=>{
 const {recorder,advance}=fixture();
 recorder.start();
 recorder.begin(first).finish('saved');
 advance(250);
 const side={...first,side:2,add:true};
 recorder.begin(side).finish('stopped');
 advance(1100);
 recorder.begin(side).finish('saved');
 const {rows}=recorder.getSnapshot();
 assert.deepEqual(rows.map(r=>[r.item,r.side,r.retake,r.itemMs]),[
  [1,1,false,0],[1,2,false,250],[1,2,true,1350]
 ]);
});
