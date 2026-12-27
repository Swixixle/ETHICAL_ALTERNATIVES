import test from 'node:test';
import assert from 'node:assert/strict';
import {createInbox} from './scan-inbox.mjs';

const env={EA_FDA_BUCKET:'inbox-fixture',EA_FDA_ENDPOINT:'https://s3.example.test',
 EA_FDA_ACCESS_KEY_ID:'fixture',EA_FDA_SECRET_ACCESS_KEY:'example',EA_FDA_REGION:'auto'};
const url='https://inbox-fixture.s3.example.test/scan-tests/reports-v1.json';
const receivedAt='2026-12-27T18:00:00.000Z',now=()=>Date.parse(receivedAt);
const report=id=>({id:String(id),rows:[{mode:'clothing',elapsedMs:4200,outcome:'saved'}],trimmed:false});
const inbox=send=>createInbox({env,now,send});
const denied={message:'Scan report storage unavailable'};

// The test transport models the atomic bucket guard, including two readers
// seeing the same revision before either request reaches the write.
function bucket({overlap=false,lost=false}={}){
 let body=null,revision=0,gets=0,release;
 const gate=new Promise(done=>{release=done});
 const calls=[];
 async function send(request){
  const {method,headers}=request,etag='"'+revision+'"';
  calls.push({method,url:request.url,redirect:request.redirect,signed:headers.has('authorization'),
   create:headers.get('if-none-match'),replace:headers.get('if-match')});
  if(method==='GET'){
   const response=body===null?new Response(null,{status:404}):new Response(body,{headers:{etag}});
   if(overlap&&++gets<=2){if(gets===2)release();await gate}
   return response;
  }
  const next=await request.text();
  const permitted=body===null?headers.get('if-none-match')==='*':headers.get('if-match')==='"'+revision+'"';
  if(!permitted)return new Response(null,{status:412});
  body=next;revision++;
  if(lost&&revision===1)throw Error('Lost acknowledgement');
  return new Response(null,{headers:{etag:'"'+revision+'"'}});
 }
 return {send,calls,read:()=>JSON.parse(body),writes:()=>revision};
}

test('private inbox commits only the report envelope to its own fixed key and deduplicates across restarts',async()=>{
 const b=bucket(),save=inbox(b.send);
 const first=report(1),second={...report(2),trimmed:true};
 await save({...first,extra:'ignored',path:'/fda/announcements-v1.json',receivedAt:'ignored'});
 await save(second);
 await inbox(b.send)({...first,rows:[]});
 assert.deepEqual(b.read(),{version:1,reports:[{...first,receivedAt},{...second,receivedAt}]});
 assert.equal(b.writes(),2);
 assert.ok(b.calls.every(c=>c.url===url&&c.redirect==='error'&&c.signed));
 assert.deepEqual(b.calls.filter(c=>c.method==='PUT').map(c=>[c.create,c.replace]),[['*',null],[null,'"1"']]);
});

test('concurrent servers re-read the winning update and retain each report just once',async()=>{
 for(const duplicate of [true,false]){
  const b=bucket({overlap:true});
  const one=report(1),two=duplicate?one:report(2);
  await Promise.all([inbox(b.send)(one),inbox(b.send)(two)]);
  assert.equal(b.writes(),duplicate?1:2);
  assert.deepEqual(b.read().reports.map(r=>r.id).sort(),duplicate?['1']:['1','2']);
  assert.equal(b.calls.filter(c=>c.method==='PUT'&&c.create==='*').length,2);
 }
});

test('a lost acknowledgement is confirmed by reading back the same ID',async()=>{
 const b=bucket({lost:true});
 await inbox(b.send)(report(1));
 assert.deepEqual(b.calls.map(c=>c.method),['GET','PUT','GET']);
 assert.equal(b.writes(),1);
 assert.deepEqual(b.read().reports,[{...report(1),receivedAt}]);
});

test('writes stop after bounded conflicts and never claim an unconfirmed save',async()=>{
 let writes=0;
 const save=inbox(async req=>{
  if(req.method==='GET')return new Response(null,{status:404});
  return new Response(null,{status:++writes%2?409:412});
 });
 await assert.rejects(save(report(1)),denied);
 assert.ok(writes>=2&&writes<=4);
});

test('keep the newest 24 in order and evict whole reports to stay below one million UTF-8 bytes',async()=>{
 const b=bucket(),save=inbox(b.send);
 for(let i=1;i<=26;i++)await save(report(i));
 assert.deepEqual(b.read().reports.map(r=>r.id),Array.from({length:24},(_,i)=>String(i+3)));
 const large={...report(27),rows:[{fixture:'ø'.repeat(300000)}]};
 await save(large);
 await save({...large,id:'28'});
 assert.deepEqual(b.read().reports.map(r=>r.id),['28']);
 assert.ok(Buffer.byteLength(JSON.stringify(b.read()))<1000000);
 await assert.rejects(save({...large,id:'29',rows:[{fixture:'ø'.repeat(500000)}]}),denied);
 assert.deepEqual(b.read().reports.map(r=>r.id),['28']);
});

test('missing credentials or a broken private object cannot cause a write or expose raw errors',async()=>{
 let calls=0;
 for(const config of [{},{...env,EA_FDA_REGION:''}]){
  await assert.rejects(createInbox({env:config,send:async()=>{calls++}})(report(1)),denied);
 }
 assert.equal(calls,0);
 const stored={headers:{etag:'"7"'}};
 for(const response of [new Response(null,{status:403}),new Response('private fragment',stored),
  Response.json({version:2,reports:[]},stored),Response.json({version:1,reports:[]}),
  Response.json({version:1,reports:[{id:'one',rows:[]}]},stored)]){
  const save=inbox(async req=>{if(req.method==='PUT')calls++;return response});
  await assert.rejects(save(report(1)),denied);
 }
 assert.equal(calls,0);
});
