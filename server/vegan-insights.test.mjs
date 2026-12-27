import test from 'node:test';
import assert from 'node:assert/strict';
import {scanInsights} from '../client/src/utils/scanInsights.js';

// Shared reports omit timestamps and all scan content.
const row=(item,changes={})=>({item,side:1,mode:'company',firstMode:'company',frames:2,retries:0,
 retake:false,outcome:'saved',readyMs:300,snapMs:null,elapsedMs:3200,itemMs:3200,...changes});

test('saved automatic attempts separate startup and reading medians without including a timeout',()=>{
 const rows=[row(1,{readyMs:2600}),row(2,{readyMs:2400}),row(3,{outcome:'timeout',elapsedMs:60000})];
 const findings=scanInsights(Object.freeze(rows.map(Object.freeze)));
 assert.match(findings[0],/1 timeout in 3 attempts/);
 assert.match(findings[1],/2 automatic saves.*camera startup took 2.5 s.*reading took 0.7 s/);
 assert.match(scanInsights([row(1)])[0],/reading took 2.9 s.*camera startup took 0.3 s/);
});

test('Snap still compares observed saves on compatible cameras and measures tap delay after startup',()=>{
 const findings=scanInsights([
  row(1,{snapMs:1300}),row(2,{snapMs:2300,outcome:'unreadable'}),row(3),
  row(4,{outcome:'paused'}),row(5,{mode:'clothing'}),row(6,{readyMs:null,outcome:'denied'})
 ]);
 const still=findings.find(s=>s.includes('Snap still'));
 assert.match(still,/Snap still saved 1 of 2.*Automatic scanning saved 1 of 1.*1.5 s/);
 assert.doesNotMatch(still,/better|improv|accuracy|glare/i);
 assert.match(findings[0],/blocked camera request.*unreadable scan/);
});

test('a single still is reported without inventing a comparison or an automatic reading time',()=>{
 const findings=scanInsights([row(1,{snapMs:500})]);
 assert.equal(findings.length,1);
 assert.match(findings[0],/Snap still saved 1 of 1.*0.2 s/);
 assert.doesNotMatch(findings[0],/automatic/i);
});

test('automatic retries count missed passes only and a mode switch is attributed to the final view',()=>{
 const rows=[row(1,{mode:'materials',frames:7,retries:5}),row(2,{frames:4,retries:2}),row(3,{frames:3})];
 const [finding]=scanInsights(rows);
 assert.match(finding,/2 attempts needed 7 automatic retries/);
 assert.match(finding,/ending in Materials accounted for 5 of 7/);
 assert.doesNotMatch(scanInsights([row(1,{frames:3})]).join(' '),/retr/i);
 const tied=scanInsights([row(1,{retries:1}),row(2,{mode:'vegan',retries:1})]);
 assert.doesNotMatch(tied[0],/Vegan|Company/);
});

test('retake comparisons count distinct items and exclude an incomplete item at the row limit',()=>{
 const rows=[
  row(1,{side:3,retake:true}),row(2),row(2,{side:2}),row(2,{side:2,retake:true}),
  row(2,{side:2,retake:true}),row(3),row(4),row(4,{side:2})
 ];
 assert.match(scanInsights(rows)[0],/1 of 2 items scanned from multiple sides and 0 of 1 scanned from one side/);
});

test('item timing uses the cumulative total once per item and excludes interrupted scans',()=>{
 const rows=[row(1),row(1,{side:2,itemMs:11300}),row(2),
  row(3),row(3,{side:2,itemMs:65000,outcome:'paused'})];
 const finding=scanInsights(rows).find(s=>s.includes('including turns'));
 assert.match(finding,/11.3 s for 1 item scanned from multiple sides.*3.2 s for 1 item scanned from one side/);
});

test('failures come first and only the three strongest observations are shown',()=>{
 const rows=[row(1,{retries:1}),row(1,{retake:true}),row(2,{snapMs:1400}),
  row(3,{snapMs:1300}),row(4,{outcome:'mismatch'}),row(5,{outcome:'mismatch'})];
 const findings=scanInsights(rows);
 assert.equal(findings.length,3);
 assert.match(findings[0],/2 item mismatches/);
 assert.match(findings[1],/Snap still/);
 assert.match(findings[2],/automatic retry/);
 for(const text of findings)assert.doesNotMatch(text,/[;:]/);
});

test('no conclusions from empty, stopped or unknown attempts and no raw text in findings',()=>{
 for(const input of [null,[],[null],[row(1,{mode:'private'})],[row(1,{outcome:'unspecified'})],
  ['paused','stopped','cancelled'].map((outcome,i)=>row(i+1,{outcome}))]){
  assert.deepEqual(scanInsights(input),[]);
 }
 const rows=[row(1,{text:'secret',barcode:'036000291452'}),row(2,{mode:'secret',retries:50})];
 assert.doesNotMatch(scanInsights(rows).join(' '),/secret|036000291452|50/);
});
