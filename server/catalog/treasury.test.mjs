import test from 'node:test';
import assert from 'node:assert/strict';
import {screenTreasury} from './treasury.mjs';

const now=new Date('2026-12-27T08:00:00Z');
const root='https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
const entity={entity_id:'maker',names:['R & D, LLC']};
function entry(id,name,type='Entity',extra=''){
 return '<sdnEntry><uid>'+id+'</uid><lastName>'+name+'</lastName><sdnType>'+type+'</sdnType>'+extra+'</sdnEntry>';
}
function document(rows){
 return '<?xml version="1.0"?><sdnList xmlns="'+root+'XML"><publshInformation>'+
  '<Publish_Date>12/18/2026</Publish_Date><Record_Count>'+rows.length+'</Record_Count>'+
  '</publshInformation>'+rows.join('\n')+'</sdnList>';
}
const valid=document([entry(1,'R &amp; D, LLC')]);
const xml=body=>new Response(body,{headers:{'content-type':'text/xml; charset=UTF-8'}});
const run=(fetcher,entities=[entity])=>screenTreasury(entities,{fetcher,now});

test('only exact primary organization names trigger review, and only local IDs leave the screen',async()=>{
 const body=document([
  entry(1,'NORTH EXAMPLE','Individual'),entry(2,'SOUTH EXAMPLE','Aircraft'),entry(3,'EAST EXAMPLE','Vessel'),
  entry(4,'R &amp; D, LLC','Entity','<akaList><aka><lastName>WEST EXAMPLE</lastName></aka></akaList>'),
  entry(5,'Café &#x26; Co.')
 ]);
 const identities=[entity,{entity_id:'coffee',names:['Other name','CAFE\u0301 & Co.']},
  {entity_id:'unlikely',names:['North Example','South Example','East Example','West Example',
   'R & D','R and D, LLC','R & D LLC','Cafe & Co.']}];
 // Split across tags, character references and UTF-8 code points.
 const stream=new ReadableStream({start(controller){
  for(const byte of new TextEncoder().encode(body))controller.enqueue(Uint8Array.of(byte));
  controller.close();
 }});
 const calls=[];
 const result=await run(async(url,options)=>{calls.push([url,options]);return xml(stream)},identities);
 assert.deepEqual(result,{checked_at:now.toISOString(),source:root+'SDN.XML',status:'ok',reviews:['coffee','maker']});
 assert.equal(calls.length,1);
 assert.equal(calls[0][0],root+'SDN.XML');
 assert.equal(calls[0][1].redirect,'manual');
 assert.equal(calls[0][1].credentials,'omit');
 assert.ok(calls[0][1].signal instanceof AbortSignal);
 assert.doesNotMatch(JSON.stringify(calls),/maker|Example|coffee/);
});

test('an interrupted or unexpected feed never clears a name or returns a partial set',async()=>{
 for(const body of [valid.slice(0,-20),valid.replace('>1</Record_Count>','>2</Record_Count>'),
   valid.replace('2026','2025'),valid.replace('2026','2027'),valid.replace('12/18','02/30'),
   valid.replace('exports/XML','unknown'),valid.replace('amp;','custom;'),valid.replace('Entity','Unexpected'),
   valid.replace('</sdnType>','</sdnType><sdnType>Individual</sdnType>'),document([]),
   document([entry(1,'R &amp; D, LLC'),entry(1,'Other')]),
   document([entry(1,'R &amp; D, LLC'),entry(2,'Other','Unknown')])]){
  const result=await run(async()=>xml(body));
  assert.deepEqual(result,{checked_at:now.toISOString(),source:root+'SDN.XML',status:'unknown',reviews:[]});
 }
});

test('network, format and size failures are unknown',async()=>{
 for(const fetcher of [
  async()=>{throw Error('offline')},
  async()=>new Response('unavailable',{status:503}),
  async()=>new Response(valid,{headers:{'content-type':'text/html'}}),
  async()=>new Response(valid,{headers:{'content-type':'text/xml','content-length':String(65*1024*1024)}}),
  async()=>xml(new ReadableStream({start(c){c.error(Error('interrupted'))}}))
 ]){
  const result=await run(fetcher);
  assert.equal(result.status,'unknown');
  assert.deepEqual(result.reviews,[]);
 }
 assert.equal((await run(async()=>xml(valid),[{entity_id:'maker',names:[]}])).status,'unknown');
});

test('the single allowed Treasury delivery redirect cannot leak into public metadata',async()=>{
 const bucket='https://wc2h-sls-prod-public-published.s3.us-gov-west-1.amazonaws.com';
 const path='/Published/123abc/2026-12-17/bd345d/SDN.XML?temporary=private';
 for(const location of [bucket+path,'https://example.org'+path,bucket+'/other','http://'+bucket.slice(8)+path]){
  let calls=0;
  const result=await run(async()=>++calls===1?new Response(null,{status:302,headers:{location}}):xml(valid));
  assert.equal(calls,location===bucket+path?2:1);
  assert.equal(result.status,calls===2?'ok':'unknown');
  assert.equal(result.source,root+'SDN.XML');
  assert.doesNotMatch(JSON.stringify(result),/temporary|private/);
 }
});
