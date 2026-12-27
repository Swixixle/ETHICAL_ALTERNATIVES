import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import express from 'express';
import {scanReports} from './scan-reports.mjs';
import {deliver,makeReport,rowLimit,validReport} from '../client/src/utils/scanReport.js';

const token=randomBytes(32).toString('base64url'),fingerprint=createHash('sha256').update(token).digest('hex');
const attempt={mode:'ingredients',firstMode:'materials',elapsedMs:4550,itemMs:10000,side:2,item:15,readyMs:1200,
 frames:3,retries:1,retake:false,outcome:'saved',snapMs:3600,at:Date.now(),text:'test label',product:'test product'};
const report=()=>makeReport([attempt],false,randomUUID());
async function service(t,config={}){
 const app=express(),saved=[];
 scanReports(app,{save:async r=>saved.push(r),fingerprint,...config});
 const listener=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server))});
 t.after(()=>listener.close());
 const origin='http://127.0.0.1:'+listener.address().port;
 const post=(data,headers={})=>fetch(origin+'/api/scan-reports',{
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},
  method:'POST',body:typeof data==='string'?data:JSON.stringify(data)
 });
 return {saved,post,origin};
}
test('scan upload requires the configured pairing, accepts the wire format and has no public read route',async t=>{
 const {origin,post,saved}=await service(t);
 const data=report();
 assert.equal((await fetch(origin+'/api/scan-reports')).status,404);
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'x'.repeat(43)},{'Sec-Fetch-Site':'cross-site'}]){
  assert.equal((await post(data,headers)).status,403);
 }
 assert.equal(saved.length,0);
 const result=await deliver(data,token,(url,options)=>fetch(origin+url,options));
 assert.equal(result,'sent');
 assert.deepEqual(saved,[data]);
 assert.equal(saved[0].rows[0].item,1);
 assert.doesNotMatch(JSON.stringify(saved),/"at"|test label|test product/);
 const receipt=await post(report());
 assert.equal(receipt.headers.get('cache-control'),'no-store');
 assert.deepEqual(Object.keys(await receipt.json()),['accepted']);
});
test('invalid, malformed, oversized or extra data is rejected before writing',async t=>{
 const {saved,post}=await service(t);
 const data=report();
 for(const invalid of [{...data,at:1},{...data,id:'not an id'},{...data,rows:[]},
  {...data,rows:Array(rowLimit+1).fill(data.rows[0])},...[
   {at:123},{text:'private'},{barcode:'123'},{maker:''},{location:[0,0]},{snapMs:5000},
   {mode:'alien'},{retake:1},{side:5},{outcome:'__proto__'},{retries:4},{elapsedMs:-1},{readyMs:'123'}
  ].map(fields=>({...data,rows:[{...data.rows[0],...fields}]}))]){
  assert.equal(validReport(invalid),false);
  assert.equal((await post(invalid)).status,400);
 }
 assert.equal((await post('{"bad')).status,400);
 assert.equal((await post(data,{'Content-Type':'text/plain'})).status,415);
 assert.equal((await post('x'.repeat(50000))).status,413);
 assert.deepEqual(saved,[]);
});
test('a full 150-attempt scan fits the API and the receipt is issued only after durable storage',async t=>{
 const data=makeReport(Array.from({length:rowLimit},(_,i)=>({...attempt,item:i+1})),true,randomUUID());
 const {post,saved}=await service(t);
 const res=await post(data);
 assert.deepEqual(await res.json(),{accepted:data.id});
 assert.equal(saved[0].rows.length,150);
 const blocked=await service(t,{save:async()=>{throw Error('confidential storage failure')}});
 const failure=await blocked.post(data);
 assert.equal(failure.status,503);
 assert.doesNotMatch(await failure.text(),/confidential|storage|failure/i);
 const disabled=await service(t,{fingerprint:''});
 assert.equal((await disabled.post(data)).status,503);
});
test('upload retries are rate limited and the window resets',async t=>{
 let now=60000;
 const {post,saved}=await service(t,{clock:()=>now});
 for(let i=0;i<30;i++)assert.equal((await post(report())).status,200);
 assert.equal((await post(report())).status,429);
 assert.equal(saved.length,30);
 now+=60000;
 assert.equal((await post(report())).status,200);
});
