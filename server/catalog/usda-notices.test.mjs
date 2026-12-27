import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {refreshUsda} from './usda-notices.mjs';
import {printedCodes} from '../../client/src/utils/labelMaterials.js';

const seed=JSON.parse(readFileSync(new URL('./usda-notices.json',import.meta.url)));
const now=Date.parse('2026-12-27T00:00:00.000Z');
const row={
 field_recall_number:'007-2026',field_title:'Example Foods Recalls Sausage',
 field_recall_url:'/recalls-alerts/example-foods-recalls-sausage',
 field_recall_date:'2026-10-04',field_product_items:'UPC 036000291452'
};
const denied=()=>new Response('Unavailable',{status:403});
const fromApi=(rows,previous)=>refreshUsda(previous,{now,fetch:async url=>
 url.endsWith('.rss')?denied():new Response(JSON.stringify(rows))});

test('USDA seed contains public FSIS cases with exact product or paired identifiers',()=>{
 assert.equal(seed.agency,'USDA');
 assert.ok(seed.notices.length);
 for(const entry of seed.notices){
  assert.match(entry.url,/^https:\/\/(?:content\.govdelivery\.com\/accounts\/USFSIS\/bulletins\/|www\.fsis\.usda\.gov\/recalls-alerts\/)/);
  assert.ok(entry.date>=seed.since&&entry.date<=seed.until);
  assert.match(entry.number,/^FSIS-RC-\d{3}-\d{4}$/);
  assert.ok(entry.upcs.length||(entry.lots?.length&&entry.establishments?.length===1));
  assert.equal(!!entry.lots,!!entry.establishments);
  assert.deepEqual(printedCodes(entry.upcs.join('\n')),entry.upcs);
 }
});

test('API requires an explicit checked code and a dated, allowlisted recall',async()=>{
 const result=await fromApi([{...row,field_product_items:
  'UPC 0-36000-29145-2, UPC 036000291452, GTIN-14 10012345000017, EAN 4006381333931, UPC 031205051008.'}]);
 assert.deepEqual(result.notices,[{
  title:row.field_title,url:'https://www.fsis.usda.gov'+row.field_recall_url,
  number:'FSIS-RC-007-2026',date:'2026-10-04',upcs:['036000291452','10012345000017','4006381333931']
 }]);
 const invalid=[
  {field_product_items:'SKU 036000291452, phone 4006381333931, lot 26243, UPC 031205051008'},
  {field_recall_url:'https://www.fsis.usda.gov.example.com/recalls-alerts/other'},
  {field_recall_url:'http://www.fsis.usda.gov/recalls-alerts/other'},
  {field_recall_url:'/recalls-alerts/../../other'},
  {field_recall_date:'2026-02-30'},{field_recall_date:'2026-12-28'},
  {field_recall_number:'007-2025',field_recall_date:'2025-10-04'},
  {field_title:'Public health alert about recalls'},
  {field_recall_number:'FSIS-PHA-007-2026'}
 ];
 assert.equal(await fromApi(invalid.map(changes=>({...row,...changes})),seed),seed);
});

test('lots require a single explicit establishment and cannot be expanded from a range',async()=>{
 const plant='The items bear establishment number “P-2310” inside the USDA mark.';
 const item=body=>({...row,field_product_items:body});
 const result=await fromApi([item('Lot code “A-457,” '+plant)]);
 assert.deepEqual(result.notices[0].lots,['A-457']);
 assert.deepEqual(result.notices[0].establishments,['P2310']);
 assert.deepEqual(result.notices[0].upcs,[]);
 assert.equal(await fromApi(['LOT #1234',plant,'LOT #1234 '+plant+' '+plant,
  'LOT #1234 establishment numbers 2310 and 2530 inside the mark',
  'Lot 1234 through 1599 '+plant,'Lot 1234-1599 '+plant,'Lot 1234/B '+plant].map(item),seed),seed);
});

test('full FSIS bulletin works during API outage and replaces identifiers as a single case',async()=>{
 const rss=`<rss><channel><title>Food Safety and Inspection Service</title>
 <item><pubDate>Thu, 24 Dec 2026 16:32:51 -0600</pubDate>
 <title>Home Run Inn Pizza Recalls Frozen Pizza</title>
 <link>https://content.govdelivery.com/accounts/USFSIS/bulletins/4379bcf</link>
 <description><![CDATA[<p>FSIS-RC-030-2026</p><li>with UPC “0-31205-05100-9,” lot code “1ABB,”</li>
 <p>The product subject to recall bears establishment number “EST. 18498-A” inside the seal.</p>]]></description></item>
 </channel></rss>`;
 const previous=await fromApi([row,{...row,field_recall_number:'030-2026'}]);
 const calls=[];
 const result=await refreshUsda(previous,{now,fetch:async(url,opts)=>{
  calls.push([url,opts.redirect,!!opts.signal]);
  return url.endsWith('.rss')?new Response(rss):denied();
 }});
 assert.deepEqual(calls,[
  ['https://www.fsis.usda.gov/fsis/api/recall/v/1','error',true],
  ['https://content.govdelivery.com/accounts/USFSIS/feed.rss','error',true]
 ]);
 assert.equal(result.notices.length,2);
 const first=result.notices[0];
 assert.equal(first.number,'FSIS-RC-030-2026');
 assert.deepEqual(first.upcs,['031205051009']);
 assert.deepEqual(first.lots,['1ABB']);
 assert.deepEqual(first.establishments,['18498A']);
 assert.equal(result.notices[1].number,'FSIS-RC-007-2026');
});

test('outages, malformed feeds, oversized responses and empty updates preserve the exact seed and timestamp',async()=>{
 for(const fetch of [denied,()=>{throw Error('network')},()=>new Response('<html>error</html>'),
  ()=>new Response(JSON.stringify([row]),{headers:{'Content-Length':'999999999'}}),
  ()=>new Response('[]')]){
  assert.equal(await refreshUsda(seed,{now,fetch}),seed);
 }
});
