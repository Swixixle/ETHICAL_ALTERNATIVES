import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exceptionsHtml} from './exceptions.mjs';

const now='2026-12-27T12:00:00Z';
const example={
 maker_id:'demo',maker:'Example & Co',product_id:'demo:test',merchant_product_id:'101',
 title:'Example',url:'https://example.org/products/test',variant_count:2,variant_ids:['700','701'],
 verdict:'review',reason:'conflicting_materials',material_claims:['Example fiber'],
 evidence:'Example source line',source:{url:'https://example.org/a?b=2&c=3',checked_at:now,sha256:'f'.repeat(64)}
};
const render=rows=>exceptionsHtml({generated_at:now,unresolved_variants:3,rows});

test('groups exceptions by reason and keeps human review distinct from automatic retries',()=>{
 const html=render([example,{...example,available_count:0},{...example,verdict:'retry',reason:'recall_check_due'},
  {...example,verdict:'waiting',reason:'missing_material_spec'}]);
 assert.equal(html.match(/<article /g).length,4);
 assert.equal(html.match(/<details class="group"/g).length,3);
 assert.match(html,/data-status="review" aria-pressed="true">Human review <b>2/);
 assert.match(html,/3 unresolved variants/);
 assert.match(html,/0 of 2 variants reported available/);
 assert.match(html,/2 variants · stock unconfirmed/);
 assert.match(html,/Look for a dated specification/);
 assert.match(html,/Refresh the source/);
 assert.doesNotMatch(html,/Open the notice/);
 assert.match(html,/Variant IDs · 700, 701/);
 assert.match(html,/Example &amp; Co/);
 assert.match(html,/https:\/\/example\.org\/a\?b=2&amp;c=3/);
 assert.ok(html.includes(example.source.sha256));
 for(const id of ['search','maker','reason','reset'])assert.ok(html.includes('id="'+id+'"'));
});

test('safe links retain the two notice dates and private evidence stays inert',()=>{
 const html=render([{...example,reason:'possible_active_recall',status:{
  recall_url:'https://example.org/recall',recall_date:'2026-10-01',
  history_url:'https://example.org/history',history_date:'2025-02-01'
 }}]);
 assert.match(html,/Recall notice · 2026-10-01/);
 assert.match(html,/Earlier notice · 2025-02-01/);
 assert.match(html,/A possible match requires review/);
 assert.equal(html.match(/rel="noreferrer noopener"/g).length,4);
 assert.doesNotMatch(html,/<img |<iframe |fetch\(|XMLHttpRequest|localStorage|\.innerHTML/);
 for(const tag of ['script','style']){
  const content=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
  assert.ok(html.includes(tag+"-src 'sha256-"+createHash('sha256').update(content).digest('base64')+"'"));
 }
 assert.doesNotMatch(html,/unsafe-inline|unsafe-eval/);
});

test('all seller text and metadata are escaped, including odd keys and invalid URLs',()=>{
 const x='"><img src=x onerror="evil()"></script><script>evil()</script>';
 const html=render([{
  maker:x,maker_id:x,product_id:x,merchant_product_id:x,title:x,verdict:x,reason:x,variant_ids:[x],
  material_claims:[x],evidence:x,url:'javascript:evil()',source:{url:'https://a:b@example.org',sha256:x,checked_at:x},
  status:{recall_url:'data:text/html,invalid',history_url:'//example.org'}
 },{maker_id:'__proto__',reason:'constructor',verdict:'constructor'}]);
 assert.doesNotMatch(html,/<img |<a href=|javascript:evil|data:text\/html/);
 assert.equal(html.match(/<script>/g).length,1);
 assert.equal(html.match(/<\/script>/g).length,1);
 assert.match(html,/&lt;img src=x/);
 assert.match(html,/data-status="review" aria-pressed="true">Human review <b>2/);
 assert.equal(html.split('<script>')[1],render([example]).split('<script>')[1]);
});

test('empty, incomplete and fully processed batches retain a usable overview',()=>{
 assert.match(exceptionsHtml({}),/No listings in this batch/);
 for(const verdict of ['publish','excluded','existing']){
  const html=render([{verdict,reason:'done'}]);
  assert.match(html,/data-status="" aria-pressed="true">All listings <b>1/);
  assert.match(html,/Untitled listing/);
  assert.match(html,/Variant count unavailable/);
  assert.doesNotMatch(html,/>undefined<|>null</);
 }
});
