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

test('only organizations are screened, and only local IDs leave the screen',async()=>{
 const body=document([
  entry(1,'NORTH EXAMPLE','Individual'),entry(2,'SOUTH EXAMPLE','Aircraft'),entry(3,'EAST EXAMPLE','Vessel'),
  entry(4,'R &amp; D, LLC','Entity','<akaList><aka><category>weak</category><lastName>WEST EXAMPLE</lastName></aka></akaList>'),
  entry(5,'Café &#x26; Co.')
 ]);
 const identities=[entity,{entity_id:'coffee',names:['Other name','CAFE\u0301 & Co.']},
  {entity_id:'unlikely',names:['North Example','South Example','East Example','West Example',
   'R & D','R & D Coffee','F & D LLC','Cafe & Sons']}];
 // Split across tags, character references and UTF-8 code points.
 const stream=new ReadableStream({start(controller){
  for(const byte of new TextEncoder().encode(body))controller.enqueue(Uint8Array.of(byte));
  controller.close();
 }});
 const calls=[];
 const result=await run(async(url,options)=>{calls.push([url,options]);return xml(stream)},identities);
 assert.deepEqual(result,{checked_at:now.toISOString(),source:root+'SDN.XML',status:'ok',reviews:['coffee','maker'],possible:[]});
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
  assert.deepEqual(result,{checked_at:now.toISOString(),source:root+'SDN.XML',status:'unknown',reviews:[],possible:[]});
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

const alias=(name,strength='strong')=>'<akaList><aka><uid>88</uid><type>a.k.a.</type><category>'+strength+
 '</category><lastName>'+name+'</lastName></aka></akaList>';
async function screenFixture(rows,subjects){
 const audit=[];
 const result=await screenTreasury(subjects,{now,fetcher:async()=>xml(document(rows)),onMatch:match=>audit.push(match)});
 return {result,audit};
}
test('legal forms and DBAs match strong aliases, without weak aliases or narrative co-occurrences',async()=>{
 const rows=[entry(7,'Delta Factory, L.L.C.','Entity',alias('Saffron &amp; Quartz')),
  entry(8,'Other','Entity',alias('Delta West','weak')+'<remarks>Loft &amp; Nest</remarks>')];
 const {result,audit}=await screenFixture(rows,[
  {entity_id:'alpha',registered_name:'DELTA Factory Limited Liability Company'},
  {entity_id:'beta',names:['Retailers Inc. d/b/a Saffron and Quartz']},
  {entity_id:'gamma',dbas:['Saffron & Quartz']},{entity_id:'delta',aliases:['Delta Factory LLC']},
  {entity_id:'weak-or-mention',names:['Delta West','Loft & Nest']}
 ]);
 assert.deepEqual(result.reviews,['alpha','beta','delta','gamma']);
 assert.deepEqual(result.possible,[]);
 assert.deepEqual(audit.find(m=>m.entity_id==='beta'),{
  entity_id:'beta',ofac_uid:'7',level:'review',reason:'strong_alias'
 });
 assert.doesNotMatch(JSON.stringify(result),/ofac_uid|strong_alias|Saffron|Delta|remarks/);
 assert.doesNotMatch(JSON.stringify(audit),/Saffron|Delta|Factory|remarks/);
});

test('a unique entity UID or LEI is screened only in the corresponding organization field',async()=>{
 const lei='ABCDEFGHIJKLMNOPQR01';
 const byId=(type,value)=>'<idList><id><idType>'+type+'</idType><idNumber>'+value+'</idNumber></id></idList>';
 const rows=[entry(2,'Unrelated','Entity',byId('Legal Entity Number',lei)),
  entry(3,'Another','Entity',byId('Tax ID No.','ABCDEFGHIJKLMNOPQR02')),
  entry(4,'Name','Individual',byId('Legal Entity Number','ABCDEFGHIJKLMNOPQR03'))];
 const ids=[
  {entity_id:'id',names:['Public name one'],ofac_uid:'2'},
  {entity_id:'lei',names:['Public name two'],lei:lei.toLowerCase()},
  {entity_id:'tax',names:['Public name three'],lei:'ABCDEFGHIJKLMNOPQR02'},
  {entity_id:'individual',names:['Public name four'],ofac_uid:'4',lei:'ABCDEFGHIJKLMNOPQR03'}
 ];
 const {result,audit}=await screenFixture(rows,ids);
 assert.deepEqual(result.reviews,['id','lei']);
 assert.deepEqual(audit.map(m=>m.reason),['ofac_uid','lei']);
 assert.doesNotMatch(JSON.stringify([result,audit]),/ABCDEFGHIJKLMNOP/);
});

test('distinctive near matches are separate leads, with exact matches taking priority',async()=>{
 const rows=[entry(11,'БЕЛЫЙ МОСТ'),entry(12,'TerraMar Azul'),entry(13,'Northbay Lakeside'),
  entry(14,'Café Zamora'),entry(15,'Prismaline Inc.'),entry(16,'NORTHBAY LAKESIDE INC.')];
 const {result,audit}=await screenFixture(rows,[
  {entity_id:'cyr',names:['Belyy Most']},
  {entity_id:'latin',names:['Cafe Zamora']},
  {entity_id:'sorted',names:['Azul Terramar']},
  {entity_id:'edit',names:['Northbay Lakesdie']},
  {entity_id:'suffix',names:['Prismaline']},
  {entity_id:'exact',names:['Northbay Lakeside Inc']}
 ]);
 assert.deepEqual(result.possible,['cyr','edit','latin','sorted','suffix']);
 assert.deepEqual(result.reviews,['exact']);
 assert.equal(audit.find(h=>h.entity_id==='cyr').reason,'transliteration');
 assert.equal(audit.find(h=>h.entity_id==='sorted').reason,'token_order');
 assert.equal(audit.find(h=>h.entity_id==='edit').reason,'one_edit');
 assert.equal(audit.find(h=>h.entity_id==='suffix').reason,'legal_form');
});

test('a common token, a short name, conflicting numbers or a partial string alone cannot trigger fuzzy review',async()=>{
 const rows=[entry(31,'Market Holdings'),entry(32,'Suncrest Apparel'),entry(33,'Textiles'),
  entry(34,'Lakeside Kitchens 2025'),entry(35,'Federated Market Products')];
 const {result,audit}=await screenFixture(rows,[{entity_id:'other',names:[
  'Holdings Market','Market Holdingz','Suncrst Apparel','Suncrest','Textile',
  'Lakeside Kitchens 2024','Federated Market','Lakeside'
 ]}]);
 assert.equal(result.status,'ok');assert.deepEqual(result.reviews,[]);
 assert.deepEqual(result.possible,[]);assert.deepEqual(audit,[]);
});

test('no triage callback is emitted before all organization aliases and the record count validate',async()=>{
 const rows=[entry(9,'R &amp; D LLC'),entry(10,'Other','Entity',alias('Alternate','unexpected'))];
 const {result,audit}=await screenFixture(rows,[entity]);
 assert.equal(result.status,'unknown');assert.deepEqual(result.possible,[]);
 assert.deepEqual(result.reviews,[]);assert.deepEqual(audit,[]);
});
