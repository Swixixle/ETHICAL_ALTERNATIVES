// One private object holds the cursor AND the notices derived from it. A
// successful conditional PUT is the commit point for both. No scan data.
import {AwsClient} from 'aws4fetch';
import {refreshFda} from './fda-notices.mjs';
import {printedCodes} from '../../client/src/utils/labelMaterials.js';

const hour=3600000,lease=10*60000,limit=2*1024*1024;
const iso=ms=>new Date(ms).toISOString();
const agency='https://www.fda.gov';
const page=/^\/safety\/recalls-market-withdrawals-safety-alerts\/[a-z0-9-]{3,220}$/;
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&iso(Date.parse(v))===v;
const day=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&iso(Date.parse(v)).slice(0,10)===v;
const revisions=map=>map&&typeof map==='object'&&!Array.isArray(map)&&
 Object.entries(map).every(([key,v])=>page.test(key)&&typeof v==='string'&&v.length<60&&
  v[10]==='|'&&day(v.slice(0,10))&&Number.isFinite(Date.parse(v.slice(11).replace(/^daily:/,''))));
const validNotice=n=>n&&typeof n.url==='string'&&n.url.startsWith(agency+'/')&&page.test(n.url.slice(agency.length))&&
 typeof n.title==='string'&&n.title.length>0&&n.title.length<=600&&day(n.date)&&
 Array.isArray(n.upcs)&&n.upcs.length>0&&n.upcs.every(c=>typeof c==='string'&&printedCodes(c).includes(c));

function validate(data,now){
 const s=data?.snapshot;
 if(data?.version!==1||!stamp(data.attempted_at)||!stamp(data.next_run_at)||
    Date.parse(data.attempted_at)>now+60000||data.next_run_at<=data.attempted_at||
    Date.parse(data.next_run_at)-Date.parse(data.attempted_at)>24*hour||
    s?.agency!=='FDA'||!stamp(s.checked_at)||s.checked_at>data.attempted_at||
    !day(s.since)||!day(s.until)||s.since>s.until||s.until!==s.checked_at.slice(0,10)||
    !Number.isSafeInteger(s.eligible)||s.eligible<=0||s.eligible>6000||
    !Number.isSafeInteger(s.pending)||s.pending<0||!revisions(s.checked_pages)||
    Object.keys(s.checked_pages).length+s.pending!==s.eligible||
    !revisions(s.deferred??{})||!Array.isArray(s.notices)||
    !s.notices.every(n=>validNotice(n)&&n.date>=s.since&&n.date<=s.until)||
    new Set(s.notices.map(n=>n.url)).size!==s.notices.length)
  throw Error('Invalid FDA checkpoint');
}

// The conditional write before fetching also acts as a short lease during
// rolling deploys. If a worker dies, the next one resumes at its last save.
export async function runFdaQueue({previous,store,now=Date.now(),publish=()=>{},fetcher,maxPages}){
 const saved=await store.read();
 if(saved){
  validate(saved.data,now);
  if(!saved.etag)throw Error('Missing FDA checkpoint version');
  previous=saved.data.snapshot;
  publish(previous);
  if(now<Date.parse(saved.data.next_run_at))return Date.parse(saved.data.next_run_at);
 }
 let etag=saved?.etag??null;
 async function commit(snapshot,wait){
  const data={version:1,snapshot,attempted_at:iso(now),next_run_at:iso(now+wait)};
  validate(data,now);
  etag=await store.write(data,etag);
  if(!etag)throw Error('Missing FDA checkpoint version');
  publish(snapshot);
  return now+wait;
 }
 await commit(previous,lease);
 let deferred;
 const latest=await refreshFda(previous,{now,fetcher,maxPages,
  onProgress:s=>commit(s,lease),onDeferred:queue=>{deferred=queue}});
 if(latest===previous)return commit(deferred?{...previous,deferred}:previous,hour);
 return commit(latest,latest.pending?2*hour:24*hour);
}

// Railway injects references to one private bucket. Never use a browser key
// or accept a storage target from an HTTP request. Use the SDK for signing.
export function checkpointStore(env=process.env,send=globalThis.fetch,objectPath='/fda/announcements-v1.json'){
 const {EA_FDA_BUCKET:bucket,EA_FDA_ENDPOINT:endpoint,EA_FDA_REGION:region,
  EA_FDA_ACCESS_KEY_ID:accessKeyId,EA_FDA_SECRET_ACCESS_KEY:secretAccessKey}=env;
 if(![bucket,endpoint,region,accessKeyId,secretAccessKey].some(Boolean))return null;
 if(!bucket||!/^[a-z0-9-]{3,63}$/.test(bucket)||!endpoint||!region||!accessKeyId||!secretAccessKey)
  throw Error('Incomplete FDA storage configuration');
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
  throw Error('Invalid FDA storage endpoint');
 url.hostname=bucket+'.'+url.hostname;
 url.pathname=objectPath;
 const client=new AwsClient({accessKeyId,secretAccessKey,service:'s3',region});
 async function request(method,headers,body){
  const req=await client.sign(url,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(8000)});
  const response=await send(req);
  if(method==='GET'&&response.status===404){await response.body?.cancel();return null}
  if(!response.ok||!response.headers.get('etag')){
   await response.body?.cancel();
   throw Object.assign(Error('FDA checkpoint '+method+' failed ('+response.status+')'),{status:response.status});
  }
  return response;
 }
 return {
  async read(){
   const response=await request('GET',{'cache-control':'no-cache'});
   if(!response)return null;
   let length=0;
   const chunks=[];
   for await(const chunk of response.body){
    length+=chunk.byteLength;
    if(length>limit)throw Error('Oversize FDA checkpoint');
    chunks.push(chunk);
   }
   return {data:JSON.parse(Buffer.concat(chunks,length).toString('utf8')),etag:response.headers.get('etag')};
  },
  async write(data,expected){
   const body=JSON.stringify(data);
   if(Buffer.byteLength(body)>limit)throw Error('Oversize FDA checkpoint');
   const guard=expected===null?{'if-none-match':'*'}:{'if-match':expected};
   const response=await request('PUT',{'content-type':'application/json',...guard},body);
   await response.body?.cancel();
   return response.headers.get('etag');
  }
 };
}
