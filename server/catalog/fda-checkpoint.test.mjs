import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkpointStore,runFdaQueue} from './fda-checkpoint.mjs';

const seed=JSON.parse(readFileSync(new URL('./fda-notices.json',import.meta.url)));
const now=Date.parse('2026-12-27T11:00:00Z'),minute=60000,hour=60*minute;
const iso=ms=>new Date(ms).toISOString();
const origin='https://www.fda.gov',index=origin+'/datatables-json/recalls-market-withdrawals.json';
const paths=['coded','no-code','interrupted','last'].map(s=>'/safety/recalls-market-withdrawals-safety-alerts/test-'+s);
const urls=paths.map(path=>origin+path);

// Never share references between a worker, the backing store and a restart.
function storage(){
 let record=null;
 const writes=[];
 return {
  writes,
  async read(){return structuredClone(record)},
  async write(data,expected){
   if(expected!==(record?.etag??null))throw Error('Conditional write conflict');
   const etag='revision-'+(writes.length+1);
   record={data:structuredClone(data),etag};
   writes.push(record.data);
   return etag;
  }
 };
}

function worker(store,time=now){
 const calls=[],published=[];
 const rows=paths.map(path=>({path,field_change_date_2:'12/27/2026',field_regulated_product_field:'Cosmetics',
  changed:'<time datetime="2026-12-27T05:00:00-05:00">December 27</time>'}));
 const fetcher=async url=>{
  calls.push(url);
  if(url===index)return Response.json(rows);
  const body=url===urls[1]?'Only lot identifiers are included in this announcement.':'The affected package shows UPC 036000291452.';
  return new Response('<link rel="canonical" href="'+url+'"><h1>Sample recall</h1>'+
   '<dt>FDA Publish Date:</dt><dd><time datetime="2026-12-27T10:00:00Z"></time></dd>'+
   '<h2 id="recall-announcement">Company Announcement</h2>'+body+'</article>');
 };
 return {calls,published,rows,run:(options={})=>runFdaQueue({previous:structuredClone(seed),store,now:time,fetcher,
  publish:s=>published.push(structuredClone(s)),...options})};
}

test('an interrupted write preserves the last durable page, including a page with no UPC',async()=>{
 const store=storage(),write=store.write;
 store.write=async (data,etag)=>{
  if(data.snapshot.checked_pages[paths[2]])throw Error('Interrupted checkpoint');
  return write(data,etag);
 };
 const first=worker(store);
 await assert.rejects(first.run(),/Interrupted checkpoint/);
 assert.deepEqual(first.calls,[index,...urls.slice(0,3)]);
 const saved=store.writes.at(-1);
 assert.ok(saved.snapshot.checked_pages[paths[0]]);
 assert.ok(saved.snapshot.checked_pages[paths[1]]);
 assert.equal(saved.snapshot.pending,2);
 assert.ok(!first.published.some(s=>s.checked_pages[paths[2]]));
 store.write=write;
 const withinLease=worker(store,now+9*minute);
 await withinLease.run();
 assert.deepEqual(withinLease.calls,[]);
 assert.deepEqual(withinLease.published.at(-1),saved.snapshot);
 const restarted=worker(store,now+11*minute);
 await restarted.run();
 assert.deepEqual(restarted.calls,[index,...urls.slice(2)]);
 const result=store.writes.at(-1).snapshot;
 assert.equal(result.pending,0);
 assert.deepEqual(result.notices.filter(n=>urls.includes(n.url)).map(n=>n.url).sort(),[urls[0],urls[2],urls[3]].sort());
 assert.deepEqual(restarted.published.at(-1),result);
});

test('restart honors backlog and daily schedules and rechecks only a changed revision',async()=>{
 const store=storage();
 await worker(store).run({maxPages:2});
 const partial=store.writes.at(-1);
 assert.equal(partial.next_run_at,iso(now+2*hour));
 const early=worker(store,now+hour);
 await early.run();
 assert.deepEqual(early.calls,[]);
 assert.deepEqual(early.published.at(-1),partial.snapshot);
 const due=worker(store,now+2*hour);
 await due.run();
 assert.deepEqual(due.calls,[index,...urls.slice(2)]);
 const done=store.writes.at(-1);
 assert.equal(done.next_run_at,iso(now+26*hour));
 const restart=worker(store,now+3*hour);
 await restart.run();
 assert.deepEqual(restart.calls,[]);
 assert.deepEqual(restart.published.at(-1),done.snapshot);
 const revision=worker(store,now+26*hour);
 revision.rows[1].changed=revision.rows[1].changed.replace('05:00:00','07:00:00');
 await revision.run();
 assert.deepEqual(revision.calls,[index,urls[1]]);
});

test('a failed index read cannot renew the evidence date or bypass the restart cooldown',async()=>{
 const store=storage();
 await worker(store).run({fetcher:async()=>new Response('Busy',{status:429})});
 assert.equal(store.writes.at(-1).next_run_at,iso(now+hour));
 assert.deepEqual(store.writes.at(-1).snapshot,seed);
 const early=worker(store,now+30*minute);
 await early.run();
 assert.deepEqual(early.calls,[]);
});

test('two simultaneous initial reads cannot both acquire a lease and fetch the queue',async()=>{
 const store=storage();
 const a=worker(store),b=worker(store);
 const results=await Promise.allSettled([a.run(),b.run()]);
 const rejected=results.filter(r=>r.status==='rejected');
 assert.equal(rejected.length,1);
 assert.match(rejected[0].reason.message,/Conditional write conflict/);
 assert.deepEqual([...a.calls,...b.calls],[index,...urls]);
 assert.equal(store.writes.at(-1).snapshot.pending,0);
});

test('a superseded worker cannot clobber a newer checkpoint or keep fetching',async()=>{
 const store=storage(),write=store.write;
 const stale=worker(store),fresh=worker(store,now+11*minute);
 // Simulate a slow worker whose lease expired before it could commit page one.
 store.write=async (data,etag)=>{
  if(data.snapshot.checked_pages[paths[0]]){
   store.write=write;
   await fresh.run();
  }
  return write(data,etag);
 };
 await assert.rejects(stale.run(),/Conditional write conflict/);
 assert.deepEqual(stale.calls,[index,urls[0]]);
 assert.deepEqual(fresh.calls,[index,...urls]);
 assert.deepEqual(store.writes.at(-1).snapshot,fresh.published.at(-1));
 assert.equal(store.writes.at(-1).snapshot.pending,0);
});

test('unavailable or invalid stored state cannot be overwritten with the starter snapshot',async()=>{
 for(const read of [
  async()=>{throw Error('Store unavailable')},
  async()=>({etag:'existing',data:{version:1,snapshot:{},attempted_at:iso(now),next_run_at:iso(now)}})
 ]){
  const store=storage();
  store.read=read;
  let attempted=false;
  store.write=async()=>{attempted=true;throw Error('Unexpected write')};
  const run=worker(store);
  await assert.rejects(run.run());
  assert.deepEqual(run.calls,[]);
  assert.equal(attempted,false);
 }
});

test('a failed page moves behind unread work across a restart without refreshing the evidence date',async()=>{
 const store=storage(),a=worker(store);
 await a.run({maxPages:1,fetcher:async url=>url===index?Response.json(a.rows):new Response('Missing',{status:404})});
 assert.equal(store.writes.at(-1).snapshot.checked_at,seed.checked_at);
 const b=worker(store,now+hour);
 await b.run({maxPages:1});
 assert.deepEqual(b.calls,[index,urls[1]]);
 assert.equal(store.writes.at(-1).snapshot.pending,3);
});

test('a page with no published revision never starves the rest of a daily pass',async()=>{
 const store=storage(),a=worker(store),b=worker(store,now+2*hour);
 for(const w of [a,b])delete w.rows[0].changed;
 await a.run({maxPages:1});
 await b.run({maxPages:1});
 assert.deepEqual(b.calls,[index,urls[1]]);
});

const config={EA_FDA_BUCKET:'public-notice-fixture',EA_FDA_ENDPOINT:'https://s3.example.test',
 EA_FDA_ACCESS_KEY_ID:'test',EA_FDA_SECRET_ACCESS_KEY:'sample',EA_FDA_REGION:'auto'};
test('signed storage requests target one private key and require an atomic create or replacement',async()=>{
 const calls=[];
 const store=checkpointStore(config,async request=>{
  assert.equal(request.url,'https://public-notice-fixture.s3.example.test/fda/announcements-v1.json');
  assert.equal(request.redirect,'error');
  assert.ok(request.headers.has('authorization'));
  calls.push(request.method);
  if(request.method==='GET'&&calls.length===1)return new Response('',{status:404});
  if(request.method==='GET')return Response.json(seed,{headers:{etag:'"one"'}});
  assert.deepEqual(await request.json(),seed);
  if(request.headers.has('if-none-match')){
   assert.equal(request.headers.get('if-none-match'),'*');
   return new Response(null,{headers:{etag:'"one"'}});
  }
  assert.equal(request.headers.get('if-match'),'"one"');
  return new Response(null,{status:412});
 });
 assert.equal(await store.read(),null);
 assert.equal(await store.write(seed,null),'"one"');
 const saved=await store.read();
 assert.deepEqual(saved.data,seed);
 await assert.rejects(store.write(seed,saved.etag),/412/);
 assert.deepEqual(calls,['GET','PUT','GET','PUT']);
});
test('invalid settings, a bucket outage and malformed data never count as an empty bucket',async()=>{
 assert.equal(checkpointStore({}),null);
 assert.throws(()=>checkpointStore({...config,EA_FDA_ACCESS_KEY_ID:''}));
 assert.throws(()=>checkpointStore({...config,EA_FDA_ENDPOINT:'http://s3.example.test'}));
 for(const mock of [()=>new Response(null,{status:503}),()=>new Response('invalid',{headers:{etag:'x'}}),
  ()=>Response.json(seed),()=>new Response('x'.repeat(2*1024*1024+1),{headers:{etag:'x'}})]){
  await assert.rejects(checkpointStore(config,mock).read());
 }
});
