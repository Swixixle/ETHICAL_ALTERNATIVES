import test from 'node:test';
import assert from 'node:assert/strict';
import {createScanTest,rowLimit} from '../client/src/utils/scanTest.js';

const token='a'.repeat(43),replacement='b'.repeat(43);
const ack=report=>Response.json({accepted:report.id});
const formatId=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
const epoch=Date.parse('2026-12-27T12:00:00Z');
function fixture(){
 const data=new Map(),calls=[];
 let elapsed=0,serial=0,answer=ack;
 const storage={getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const reload=()=>createScanTest({
  storage,clock:()=>elapsed,wall:()=>epoch+elapsed,uuid:()=>formatId(++serial),
  send:async(url,options)=>{
   const report=JSON.parse(options.body);
   calls.push({url,options,report});
   return answer(report);
  }
 });
 const advance=ms=>{elapsed+=ms};
 const scan=(recorder,mode='ingredients',ms=300,outcome='saved')=>{
  const attempt=recorder.begin({mode});
  advance(ms);attempt.finish(outcome);
 };
 function editSaved(change){
  const key='ethicalalt.scan-timing.v1';
  const saved=JSON.parse(data.get(key));
  change(saved);
  data.set(key,JSON.stringify(saved));
 }
 return {initial:reload(),reload,scan,calls,advance,editSaved,respond:fn=>{answer=fn}};
}

test('pairing leaves earlier scans private and transmits only relative timings for the new item',async()=>{
 const {initial:r,scan,calls,advance}=fixture();
 r.start();scan(r,'company',3100);
 for(const bad of [null,'',token.slice(1),token+'a',' '.repeat(43)])r.pair(bad);
 await r.submit();
 assert.equal(r.getSnapshot().paired,false);
 assert.equal(calls.length,0);
 r.pair(token);
 assert.equal(r.getSnapshot().batch,0);
 await r.submit();
 assert.equal(calls.length,0);
 const attempt=r.begin({mode:'ingredients',text:'private',barcode:'036000291452'});
 advance(50);attempt.ready();attempt.frame(false);attempt.frame(true);
 attempt.mode('vegan');advance(125);attempt.snap();advance(45);attempt.finish('saved');
 r.pair(token);
 await r.submit();
 assert.equal(calls.length,1);
 const [{url,options,report}]=calls;
 assert.equal(url,'/api/scan-reports');
 assert.equal(options.method,'POST');
 assert.equal(options.headers.Authorization,'Bearer '+token);
 assert.equal(options.credentials,'omit');
 assert.equal(options.mode,'same-origin');
 assert.equal(options.redirect,'error');
 assert.equal(options.referrerPolicy,'no-referrer');
 assert.equal(options.cache,'no-store');
 assert.equal(options.headers['Content-Type'],'application/json');
 assert.ok(!JSON.stringify(r.getSnapshot()).includes(token));
 assert.deepEqual(report,{id:formatId(1),trimmed:false,rows:[
  {item:1,side:1,firstMode:'ingredients',mode:'vegan',elapsedMs:220,itemMs:220,
   readyMs:50,snapMs:175,frames:2,retries:1,retake:false,outcome:'saved'}
 ]});
 assert.equal(r.getSnapshot().rows.length,2);
});

test('Keep private, idle expiry and an expired reload never enqueue rows',async()=>{
 for(const end of ['private','expire','reload']){
  const {initial:r,advance,scan,reload,calls}=fixture();
  r.pair(token);r.start();scan(r,'clothing',4900);
  if(end==='private')r.stop();
  else{
   advance(2*60*60*1000);
   if(end==='expire')r.expire();
  }
  const next=reload();
  assert.equal(next.getSnapshot().active,false);
  assert.equal(next.getSnapshot().batch,0);
  await next.submit();await next.flush();
  assert.equal(calls.length,0);
  next.start();scan(next,'materials');await next.submit();
  assert.deepEqual(calls[0].report.rows.map(row=>row.mode),['materials']);
 }
});

test('reload before the first paired reading does not inherit a private retake or elapsed time',async()=>{
 const {initial:r,advance,scan,reload,calls}=fixture();
 r.pair(token);r.start();scan(r,'ingredients',4000,'stopped');r.stop();
 advance(12100);r.start();
 const next=reload();scan(next);await next.submit();
 const [row]=calls[0].report.rows;
 assert.equal(row.itemMs,300);
 assert.equal(row.retake,false);
});

test('discarding a malformed recent row cannot shift a private row into the outgoing report',async()=>{
 const {initial:r,scan,reload,calls,editSaved}=fixture();
 r.pair(token);r.start();scan(r,'clothing');r.stop();
 r.start();scan(r,'company');
 editSaved(s=>{s.rows.at(-1).outcome='bad data'});
 const next=reload();
 assert.equal(next.getSnapshot().batch,0);
 await next.submit();await next.flush();
 assert.equal(calls.length,0);
 scan(next,'materials');await next.submit();
 assert.deepEqual(calls[0].report.rows.map(row=>row.mode),['materials']);
});

test('an offline report survives reload, then reconnect sends exactly the same ID and body',async()=>{
 const {initial:r,scan,reload,respond,calls}=fixture();
 respond(()=>{throw Error('offline')});
 r.pair(token);r.start();scan(r);await r.submit();
 assert.equal(r.getSnapshot().pending,1);
 const next=reload();
 assert.equal(next.getSnapshot().paired,true);
 assert.equal(next.getSnapshot().delivery,'pending');
 assert.equal(next.getSnapshot().delivered,0);
 assert.equal(calls.length,1);
 next.disconnect();
 assert.equal(next.getSnapshot().paired,true);
 respond(ack);
 await Promise.all([next.flush(),next.flush(),next.flush()]);
 assert.equal(calls.length,2);
 assert.equal(calls[0].options.body,calls[1].options.body);
 assert.equal(calls[1].options.headers.Authorization,'Bearer '+token);
 const after=reload();
 assert.equal(after.getSnapshot().pending,0);
 assert.equal(after.getSnapshot().delivery,'sent');
 assert.equal(after.getSnapshot().delivered,1);
 await after.flush();
 assert.equal(calls.length,2);
 after.disconnect();
 assert.equal(reload().getSnapshot().paired,false);
});

test('double finish and retries coalesce, and success waits for the exact report acknowledgement',async()=>{
 const {initial:r,respond,calls}=fixture();
 let release;
 respond(()=>new Promise(resolve=>{release=resolve}));
 r.pair(token);r.start();
 const attempt=r.begin({mode:'company'});
 await r.submit();assert.equal(calls.length,0);
 attempt.finish('saved');
 const first=r.submit();
 await Promise.all([r.submit(),r.flush(),r.flush()]);
 assert.equal(calls.length,1);
 assert.equal(r.getSnapshot().inFlight,true);
 assert.equal(r.getSnapshot().delivery,'sending');
 assert.equal(r.getSnapshot().delivered,0);
 r.clear();
 assert.equal(r.getSnapshot().pending,1);
 release(ack({id:formatId(2)}));await first;
 for(const response of [new Response('not JSON'),new Response(null,{status:503})]){
  assert.equal(r.getSnapshot().delivery,'pending');
  assert.equal(r.getSnapshot().pending,1);
  assert.equal(r.getSnapshot().delivered,0);
  respond(()=>response);await r.flush();
 }
 respond(ack);await r.flush();
 assert.equal(r.getSnapshot().delivery,'sent');
 assert.equal(r.getSnapshot().pending,0);
 assert.deepEqual([...new Set(calls.map(c=>c.report.id))],[formatId(1)]);
});

test('authorization rejection preserves the unsent report for re-pairing',async()=>{
 const {initial:r,scan,respond,calls,reload}=fixture();
 respond(()=>new Response(null,{status:403}));
 r.pair(token);r.start();scan(r,'company');await r.submit();
 assert.equal(r.getSnapshot().delivery,'pair');
 assert.equal(r.getSnapshot().pending,1);
 assert.equal(r.getSnapshot().delivered,0);
 r.pair(replacement);
 assert.equal(r.getSnapshot().delivery,'pending');
 respond(ack);await r.flush();
 assert.equal(calls[1].options.headers.Authorization,'Bearer '+replacement);
 assert.deepEqual(calls[1].report,calls[0].report);
 assert.equal(reload().getSnapshot().pending,0);
});

test('a second explicit submission joins an in-flight send without including rows kept private',async()=>{
 const {initial:r,scan,respond,calls,reload}=fixture();
 let release;
 respond(()=>new Promise(resolve=>{release=resolve}));
 r.pair(token);r.start();scan(r,'vegan');
 const first=r.submit();
 r.start();scan(r,'clothing');r.stop();
 r.start();scan(r,'company');await r.submit();
 assert.equal(r.getSnapshot().pending,2);
 assert.equal(calls.length,1);
 respond(ack);release(ack(calls[0].report));await first;
 assert.deepEqual(calls.map(c=>[c.report.id,c.report.rows.map(row=>row.mode)]),
  [[formatId(1),['vegan']],[formatId(2),['company']]]);
 assert.equal(reload().getSnapshot().pending,0);
});

test('clear cancels an unsent queue across reload, and damaged cached reports never leave the device',async()=>{
 const {initial:r,scan,respond,calls,reload,editSaved}=fixture();
 respond(()=>{throw Error('offline')});
 r.pair(token);r.start();scan(r);await r.submit();
 editSaved(s=>{s.queue[0].rows[0].at=epoch});
 const next=reload();
 assert.equal(next.getSnapshot().pending,0);
 await next.flush();
 assert.equal(calls.length,1);
 next.start();scan(next);await next.submit();
 assert.equal(next.getSnapshot().pending,1);
 next.clear();
 const after=reload();
 await after.flush();
 assert.equal(calls.length,2);
 assert.equal(after.getSnapshot().rows.length,0);
 assert.equal(after.getSnapshot().pending,0);
});

test('history truncation is scoped to this test, preserved on reload and renumbered for sharing',async()=>{
 const {initial:r,scan,reload,calls}=fixture();
 r.pair(token);r.start();
 for(let i=0;i<=rowLimit;i++)scan(r,'materials',i+1);
 const next=reload();
 await next.submit();
 const {report}=calls[0];
 assert.equal(report.trimmed,true);
 assert.equal(report.rows.length,rowLimit);
 assert.equal(report.rows[0].elapsedMs,2);
 assert.deepEqual(report.rows.map(row=>row.item),Array.from({length:rowLimit},(_,i)=>i+1));
 next.start();scan(next,'company');await next.submit();
 assert.equal(calls[1].report.trimmed,false);
 assert.equal(calls[1].report.rows[0].item,1);
});

test('sending an old authorized report does not refresh the idle clock on a newer private test',async()=>{
 const {initial:r,scan,reload,advance,respond,calls}=fixture();
 respond(()=>{throw Error('offline')});
 r.pair(token);r.start();scan(r,'company');await r.submit();
 r.start();scan(r,'vegan');
 advance(2*60*60*1000-1);
 respond(ack);await r.flush();
 advance(1);
 assert.equal(reload().getSnapshot().active,false);
 r.expire();
 assert.equal(r.getSnapshot().active,false);
 assert.equal(r.getSnapshot().batch,0);
 assert.deepEqual(calls.map(c=>c.report.rows.map(row=>row.mode)),[['company'],['company']]);
});
