import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {printedCodes} from '../../client/src/utils/labelMaterials.js';
import {refreshFda,announcementCodes} from './fda-notices.mjs';

const index='https://www.fda.gov/datatables-json/recalls-market-withdrawals.json';
const origin='https://www.fda.gov';
const path='/safety/recalls-market-withdrawals-safety-alerts/';
const now=Date.parse('2026-08-12T05:00:00Z');
const a='042272008070',b='085239265956',c='840035231242';
const entry=(slug,type='Food &amp; Beverages',date='08/11/2026')=>({
 path:path+slug,field_change_date_2:date,field_regulated_product_field:type,
 changed:'<time datetime="2026-08-11T16:11:32-05:00">Tuesday</time>',
});
const page=(url,body='The affected packages are labeled UPC: '+a+'.')=>`
 <html><head><link rel="canonical" href="${url}"></head><body>
 <h1>Company &amp; Co. Allergy Alert</h1>
 <dt>Company Announcement Date:</dt><dd><time datetime="2026-08-09T18:23:00Z">August 9</time></dd>
 <dt>FDA Publish Date:</dt><dd><time datetime="2026-08-11T05:00:00Z">August 11</time></dd>
 <p>UPC: ${b}</p>
 <h2 id="recall-announcement">Company Announcement</h2>
 <p>${body}</p><div class="inset-column"><h2>Company Contact Information</h2>
 <p>UPC: ${c}</p></div></body></html>`;
function fixture(rows,handler=url=>new Response(page(url))){
 const calls=[];
 return {calls,now,fetcher:async (url,options)=>{
  assert.equal(options.redirect,'error');
  assert.equal(options.credentials,'omit');
  assert.ok(options.signal);
  calls.push(url);
  return url===index?Response.json(rows):handler(url);
 }};
}

test('only explicit, check-digit-valid printed codes are accepted without guessing lots',()=>{
 assert.deepEqual(announcementCodes('<p>UPC: <b>0-42272-00807-0</b></p><li>UPC # 0 85239 26595 6</li> UPC '+a),[a,b]);
 assert.deepEqual(announcementCodes('EAN-13: 0042272008070. GTIN-14: 00042272008070'),['0042272008070','00042272008070']);
 for(const text of ['Lot # '+a, 'Batch code '+a, a, 'UPC 000000000000', 'UPC 042272008071', 'UPC '+a+'AB',
   'UPC numbers are unavailable. Call '+b, 'UPC '+a+' is not affected.', '<script>UPC '+a+'</script>',
   '<img alt="UPC '+b+'">', '<!-- UPC: '+a+' -->', 'UPC / Lot: '+a]){
  assert.deepEqual(announcementCodes(text),[],text);
 }
});

test('FDA tables preserve the UPC column and never scrape lot, item or phone columns',()=>{
 const table=header=>'<table><tr><th>Lot code</th><th>'+header+'</th><th>Product</th></tr>'+
  '<tr><td>'+a+'</td><td>'+b+'<br>'+c+'</td><td>bar</td></tr>'+
  '<tr><td>'+b+'</td><td>'+a+'</td><td>not included</td></tr>'+
  '<tr><td>'+a+'</td><td>'+a+'</td></tr></table>';
 assert.deepEqual(announcementCodes(table('UPC #')),[b,c]);
 assert.deepEqual(announcementCodes(table('GTIN')), [b,c]);
 assert.deepEqual(announcementCodes(table('UPC').replace(b+'<br>'+c,'0 42272 00807 0 Located on the package')),[a]);
 // A printed UPC in a public announcement can itself have a bad check digit.
 assert.deepEqual(announcementCodes(table('UPC').replace(b+'<br>'+c,'0 95203 00124 0 Located on the package')),[]);
 for(const header of ['item number','UPC / lot','Lot','Telephone']){
  assert.deepEqual(announcementCodes(table(header)),[]);
 }
 assert.deepEqual(announcementCodes(table('UPC').replace('<td>','<td colspan="2">')),[]);
});

test('inset tables can share a brand and date across several rows without shifting UPCs',async()=>{
 const merged='<div class="inset-column"><table><tr><th>Brand</th><th>UPC</th><th>Lot</th></tr>'+
  '<tr><td rowspan="2">Brand</td><td>'+a+'</td><td rowspan="2">'+b+'</td></tr>'+
  '<tr><td>'+c+'</td></tr></table></div>';
 const feed=await refreshFda(null,fixture([entry('hummus')],url=>new Response(page(url,merged))));
 assert.deepEqual(feed.notices[0].upcs,[a,c]);
 assert.deepEqual(announcementCodes(merged.replace('rowspan="2"','rowspan="3"')),[]);
});

test('only recent, in-scope agency paths are fetched and only announcement text is indexed',async()=>{
 const item=entry('food-recall');
 const opts=fixture([item,item,entry('drug','Drugs'),entry('old','Cosmetics','04/05/2023'),
  {...entry('pet'),field_product_description:'Frozen cat food'},entry('tomorrow','Cosmetics','08/13/2026'),
  ...['https://example.org/new','//other.example/',path+'xx?redirect=foo',path+'../devices',path+'%2fpath'].map(path=>({...item,path}))]);
 const feed=await refreshFda(null,opts);
 assert.deepEqual(opts.calls,[index,origin+item.path]);
 assert.equal(feed.agency,'FDA');
 assert.equal(feed.until,'2026-08-12');
 assert.equal(feed.checked_at,new Date(now).toISOString());
 assert.equal(feed.pending,0);
 assert.deepEqual(feed.notices,[{title:'Company & Co. Allergy Alert',url:origin+item.path,date:'2026-08-11',number:'',upcs:[a]}]);
 assert.doesNotMatch(JSON.stringify(feed),/<time|<html|Batch code/);
});

test('bounded passes resume and skip unchanged announcements including those without codes',async()=>{
 const rows=[entry('wipe','Cosmetics'),entry('cereal'),entry('cookie')];
 const opts=fixture(rows,url=>new Response(page(url,url.endsWith('cereal')?'Only lot codes appear in this public notice.':undefined)));
 const first=await refreshFda(null,{...opts,maxPages:2});
 assert.equal(first.pending,1);
 assert.equal(first.notices.length,1);
 opts.calls.length=0;
 const second=await refreshFda(first,opts);
 assert.deepEqual(opts.calls,[index,origin+rows[2].path]);
 assert.equal(second.pending,0);
 assert.equal(second.notices.length,2);
 opts.calls.length=0;
 const third=await refreshFda(second,opts);
 assert.deepEqual(opts.calls,[index]);
 assert.deepEqual(third.notices,second.notices);
 rows[0].changed=rows[0].changed.replace('16:11','17:11');
 const revision=fixture(rows,url=>new Response(page(url,'Updated package details for UPC '+b)));
 const revised=await refreshFda(third,revision);
 assert.deepEqual(revision.calls,[index,origin+rows[0].path]);
 assert.deepEqual(revised.notices.find(n=>n.url.endsWith('wipe')).upcs,[b]);
});

test('failed, redirected, incomplete and oversize reads do not freshen or erase prior evidence',async()=>{
 const row=entry('affected');
 const first=await refreshFda(null,fixture([row]));
 row.changed=row.changed.replace('16:11','19:44');
 const later=now+86400000;
 for(const handler of [
  ()=>new Response('throttled',{status:429}),()=>new Response('bad',{status:302}),
  ()=>new Response(page(origin+path+'different')),()=>new Response('<html>Service temporarily offline</html>'),
  url=>new Response(page(url,'This changed page no longer gives a printed barcode.')),
  ()=>new Response('x'.repeat(1536*1024+1)),()=>new Response('',{headers:{'Content-Length':'99999999'}}),
 ]){
  assert.equal(await refreshFda(first,{...fixture([row],handler),now:later}),first);
 }
 for(const bad of [[],{},[entry('drug','Drugs')]]){
  assert.equal(await refreshFda(first,{...fixture(bad),now:later}),first);
 }
 await assert.rejects(refreshFda(null,fixture([])),/index/);
});

test('a partial run keeps positives, reports remaining work and stops on a rate limit',async()=>{
 const first=await refreshFda(null,fixture([entry('old')]));
 const opts=fixture([entry('new'),entry('limited'),entry('later')],url=>
  url.endsWith('limited')?new Response('wait',{status:429}):new Response(page(url)));
 const result=await refreshFda(first,opts);
 assert.deepEqual(opts.calls,[index,origin+path+'new',origin+path+'limited']);
 assert.equal(result.failed,1);
 assert.equal(result.pending,2);
 assert.equal(result.notices.length,2);
});

test('bundled FDA snapshot contains only dated, traceable announcement leads',()=>{
 const seed=JSON.parse(readFileSync(new URL('./fda-notices.json',import.meta.url)));
 assert.equal(seed.agency,'FDA');
 assert.ok(seed.notices.length);
 for(const n of seed.notices){
  assert.ok(n.title&&n.date>=seed.since&&n.date<=seed.until);
  assert.ok(n.url.startsWith(origin+path));
  assert.ok(n.upcs.length);
  assert.deepEqual(printedCodes(n.upcs.join('\n')),n.upcs);
 }
});
