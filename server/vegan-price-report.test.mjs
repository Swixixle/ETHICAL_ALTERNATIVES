import test from 'node:test';
import assert from 'node:assert/strict';
import {createScanTest,timingCsv} from '../client/src/utils/scanTest.js';
import {makeReport,validReport} from '../client/src/utils/scanReport.js';
import {scanInsights} from '../client/src/utils/scanInsights.js';

const id='11111111-2222-4333-8444-555555555555';
const row={at:10000,item:1,side:1,firstMode:'food',mode:'food',outcome:'saved',frames:3,retries:0,
 retake:false,elapsedMs:2000,itemMs:2000,readyMs:300,snapMs:null};
function fixture(){
 let data;
 const sent=[];
 const storage={getItem:()=>data,setItem:(_,value)=>{data=value},removeItem:()=>{data=undefined}};
 const reload=()=>createScanTest({storage,clock:()=>100,wall:()=>10000,uuid:()=>id,
  send:async(_,options)=>{sent.push(JSON.parse(options.body));return Response.json({accepted:id})}});
 return {reload,sent};
}

test('price status belongs to a single active Food attempt and a read requires a saved result',()=>{
 const rec=fixture().reload();
 assert.equal(rec.begin({mode:'food'}),undefined);
 rec.start();
 const first=rec.begin({mode:'company'});
 first.priceTag(true);first.mode('food');first.finish('saved');
 const second=rec.begin({mode:'food'});
 second.priceTag(false);second.priceTag(true);second.finish('saved');second.priceTag(false);
 const third=rec.begin({mode:'food'});
 third.priceTag(true);third.mode('vegan');third.mode('food');third.finish('saved');
 const fourth=rec.begin({mode:'food'});
 fourth.priceTag(true);fourth.finish('mismatch');
 const fifth=rec.begin({mode:'vegan'});
 fifth.mode('food');fifth.priceTag(false);fifth.finish('saved');
 const last=rec.begin({mode:'food'});
 last.priceTag('read');last.priceTag(3.49);last.priceTag({price:3.49});last.finish('saved');
 const {rows}=rec.getSnapshot();
 assert.deepEqual(rows.map(r=>r.priceTag),[undefined,'read',undefined,'unclear','unclear',undefined]);
 for(const i of [0,2,5])assert.equal(Object.hasOwn(rows[i],'priceTag'),false);
});

test('optional price status survives reload and explicit delivery with no prices or label content',async()=>{
 const {reload,sent}=fixture();
 const rec=reload();
 rec.pair('a'.repeat(43));rec.start();
 for(const accepted of [true,false,undefined]){
  const current=rec.begin({mode:'food',text:'private label',price:3.49});
  current.ready();current.frame(false);current.priceTag(accepted);current.finish('saved');
 }
 const restored=reload();
 assert.deepEqual(restored.getSnapshot().rows.map(r=>r.priceTag),['read','unclear',undefined]);
 assert.equal(sent.length,0);
 await restored.submit();
 assert.equal(sent.length,1);
 assert.ok(validReport(sent[0]));
 assert.deepEqual(sent[0].rows.map(r=>r.priceTag),['read','unclear',undefined]);
 assert.doesNotMatch(JSON.stringify(sent),/private|3\.49|"at"|price":/);
});

test('wire validation accepts older reports and rejects malformed or out-of-scope price fields',()=>{
 const base=makeReport([row],false,id);
 const withFields=fields=>({...base,rows:[{...base.rows[0],...fields}]});
 assert.ok(validReport(base));
 assert.ok(validReport(withFields({priceTag:'read'})));
 assert.ok(validReport(withFields({priceTag:'unclear',outcome:'unreadable'})));
 for(const priceTag of [undefined,null,1,true,'$3.49','READ','read ',['read'],{value:'read'}]){
  assert.equal(validReport(withFields({priceTag})),false);
  assert.deepEqual(makeReport([{...row,priceTag}],false,id),base);
 }
 for(const fields of [{mode:'ingredients',priceTag:'unclear'},{priceTag:'read',outcome:'partial'},
  {priceTag:'read',unitPrice:3.49},{priceTag:'unclear',text:'secret'}]){
  assert.equal(validReport(withFields(fields)),false);
 }
});

test('CSV adds a status column only for recorded cues and keeps missing observations empty',()=>{
 const header=timingCsv([row]).split('\r\n')[0];
 assert.ok(header.endsWith(',item_elapsed_ms'));
 const [title,none,read,unclear]=timingCsv([row,{...row,priceTag:'read'},{...row,priceTag:'unclear'}]).split('\r\n');
 assert.equal(title,header+',price_tag');
 assert.ok(none.endsWith(',')&&read.endsWith(',read')&&unclear.endsWith(',unclear'));
 assert.doesNotMatch(timingCsv([{...row,priceTag:'private'}]),/private|price_tag/);
});

test('price observations compare retries and stills per completed Food attempt with recorded cues kept separate',()=>{
 const read={...row,priceTag:'read',retries:2};
 const unclear={...row,priceTag:'unclear',snapMs:400,outcome:'unreadable'};
 const findings=scanInsights([read,unclear,row,{...row,mode:'company'},{...row,mode:'clothing'},
  {...unclear,outcome:'paused'},{...unclear,outcome:'stopped'},{...unclear,readyMs:null}]);
 assert.match(findings[0],/unreadable/);
 assert.match(findings[1],/1 unit price read, 1 unclear.*1\/2 retried automatically, 1\/2 used Snap still/);
 assert.match(findings[1],/no cue recorded, 0\/1 retried automatically, 0\/1 used Snap still/);
 assert.doesNotMatch(scanInsights([read]).join(' '),/no cue|accuracy|better|glare/i);
 assert.doesNotMatch(scanInsights([row,{...row,priceTag:'$3.49'}]).join(' '),/price|cue|3\.49/i);
});
