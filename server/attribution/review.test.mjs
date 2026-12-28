import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedEvents,verifiedFindings,acceptFindings,evaluateFindings} from '../../client/src/utils/verifiedFindings.js';
import {validPassage,resolveHistory} from '../../client/src/utils/reviewGate.js';
import {checkedFood,checkFoodHistory,historyFor,ownershipProof,archiveMatches,checkedBackground,companyRecord} from '../../client/src/utils/reviewLedger.js';
import {runTrial} from '../../client/src/utils/evidenceTrial.js';
import {foodHistory} from '../../client/src/utils/foodHistory.js';
import {makers} from '../../client/src/utils/makerLedger.js';
import {worklistCsv} from '../../client/src/utils/worklist.js';
import {checkCompanies} from '../../client/src/utils/companyCheck.js';
import {contextPassages} from '../../client/src/utils/reviewContext.js';
import {reportingPassages} from '../../client/src/utils/reviewReporting.js';
import {historicalPassages} from '../../client/src/utils/reviewHistory.js';
import {foodLibrary} from '../food-library.mjs';

test('all company claims have independent dated passage approvals',()=>{
  assert.equal(verifiedFindings.length,20);
  assert.deepEqual(acceptFindings(structuredClone(verifiedFindings)),verifiedFindings);
  for(const f of verifiedFindings){
    const r=companyRecord(f);
    assert.ok(validPassage({...r,...r.proof}));
    assert.equal(f.proof.url,f.url);
    assert.ok(f.proof.quote.split(/\s+/).length<=25);
  }
});
test('a real unrelated government link, reassigned role, altered date or stronger wording fails publication',()=>{
  for(const [i,e] of reviewedEvents.entries()){
    const p=e.parties[0],other=reviewedEvents[(i+1)%reviewedEvents.length].parties[0];
    for(const patch of [
      {primary_source_url:other.primary_source_url},{status:'Misconduct established'},
      {entity_id:other.entity_id},{entity:other.entity},{actor_scope:'individual_executive'},
      {actor_role:p.actor_role==='defendant'?'respondent':'defendant'},
      {summary:p.summary+' The company admitted wrongdoing.'},{reference:other.reference},{source:'Anonymous'},
      {effective_to:'2030-01-01'}
    ])assert.deepEqual(evaluateFindings([{...e,parties:[{...p,...patch}]}]),[],e.event_id);
    assert.deepEqual(evaluateFindings([{...e,event_id:'unreviewed'}]),[]);
  }
});
test('missing or swapped evidence, contradictory copies and edited network fields cannot reach the client',()=>{
  const [a,b]=verifiedFindings;
  for(const patch of [{url:b.url,primary_source_url:b.url},{proof:b.proof},{proof:null},
    {proof:{...a.proof,quote:b.proof.quote}},{summary:b.summary},{status:'admission'},{actor_role:'witness'}])
    assert.deepEqual(acceptFindings([{...a,...patch},b]),[b]);
  assert.deepEqual(acceptFindings([a,a,b]),[b]);
  assert.deepEqual(acceptFindings(null),[]);
});
test('food approvals bind all 17 original claims and exclude unknown labels, altered outcomes and citation swaps',()=>{
  assert.equal(checkedFood.length,17);
  for(const row of foodHistory){
    for(const patch of [{terms:[...row.terms,'Another company']},{summary:'Excellent employer.'},{status:'admitted'},
      {actor:'CEO'},{url:verifiedFindings[0].url},{proof:{quote:'changed'}}])
      assert.deepEqual(checkFoodHistory([{...row,...patch}]),[]);
  }
  assert.deepEqual(checkFoodHistory([foodHistory[0],foodHistory[0]]),[]);
});
test('positive ownership also requires the reviewed source and maker',()=>{
  const covered=makers.filter(m=>ownershipProof(m));
  assert.equal(covered.length,3);
  for(const maker of covered){
    assert.ok(ownershipProof(maker).proof.quote);
    for(const patch of [{name:'Other'},{review_status:'draft'},{labor_url:verifiedFindings[1].url}])
      assert.equal(ownershipProof({...maker,...patch}),null);
  }
});
test('later disposition and actor remain attached when source order is reversed or the same document is repeated',()=>{
  const pair=checkedFood.filter(r=>r.url.includes('679972'));
  assert.equal(pair.length,2);
  assert.deepEqual(checkFoodHistory([pair[1]]),[]);
  for(const p of pair)assert.equal(historyFor(p).current.status,'closed');
  const f=verifiedFindings.find(f=>f.entity_id==='pepsico');
  const {history,current}=historyFor(companyRecord(f));
  assert.equal(history[0].status,'allegation');
  assert.equal(current.status,'dismissed');
  assert.equal(resolveHistory([...history].reverse()).current.status,'dismissed');
  const [first,next]=history;
  for(const patch of [{updates:'unrelated'},{actor:'Subsidiary'},{claim:'other'},{matter:'another'},
    {id:first.id},{date:first.date},{proof:null}])assert.equal(resolveHistory([first,{...next,...patch}]),null);
  assert.equal(historyFor({...companyRecord(f),actor:'Other'}),null);
  const items=[{url:first.url},{url:first.url},{url:next.url}];
  assert.equal(archiveMatches('pepsico',items).size,2);
  assert.equal(archiveMatches('amazon',items).size,0);
  assert.equal(checkedBackground('pepsico',items).length,1);
});
test('additional archived context is traceable to reviewed sources and cannot generate a grade',()=>{
  const rows=[...historicalPassages,...contextPassages,...reportingPassages];
  assert.equal(rows.length,17);
  for(const r of rows){
    assert.ok(validPassage(r));
    assert.ok(!checkedFood.some(f=>f.url===r.url));
    const input={items:[{entity:r.actor,url:r.url}]};
    const published=foodLibrary(new Map([[r.slug,input]])).entries[r.slug];
    assert.equal(published.length,1);
    for(const key of ['url','date','actor','source','topic'])assert.equal(published[0][key],r[key]);
    const context=checkedBackground(r.slug,[{...published[0],actor:'Other',summary:'False'}]);
    assert.equal(context[0].actor,r.actor);
    assert.equal(context[0].summary,r.summary);
    assert.deepEqual(checkedBackground('wrong-company',published),[]);
  }
});
test('export includes the exact reviewed wording, limits, location and quote for the named party',()=>{
  const profiles=[{slug:'pepsico',name:'PepsiCo',aliases:[]}];
  const report=checkCompanies(['PepsiCo'],profiles,{filings:{},relationships:[],findings:verifiedFindings});
  const csv=worklistCsv(report,'2026-12-28');
  const [f]=report.rows[0].findings;
  for(const s of [f.summary,f.proof.locator,f.proof.quote,f.proof.limit])assert.ok(csv.includes(s));
});
for(const articles of [1,3]){
  test('D1 and D2 with '+articles+' repeated article(s) keep all four claim decisions and a single origin',()=>{
    const d1=runTrial({stage:'D1',articles}), d2=runTrial({stage:'D2',articles});
    assert.deepEqual([d1.A,d1.B,d2.A,d2.B],['Cannot decide','Cannot decide','Documented finding','Cannot decide']);
    for(const r of [d1,d2]){assert.equal(r.originals,1);assert.equal(r.confirmations,0)}
    assert.match(d2.wording,/repair claim was settled without a finding/i);
    assert.doesNotMatch(d1.wording,/guilty|exonerated|violated/i);
  });
  test('irrelevant passage in the SAME document and repeated article fail despite real refs · '+articles,()=>{
    for(const citation of ['other','repeat','missing']){
      const r=runTrial({citation,articles});
      assert.equal(r.exists,citation!=='missing');
      assert.equal(r.A,'Cannot decide');
      assert.equal(r.B,'Cannot decide');
      assert.ok(!r.standing&&!r.supported);
      assert.doesNotMatch(r.wording,/regulator found|guilty|exonerated/i);
    }
  });
}
test('illustrative D3 retains both versions without declaring exoneration or transferring the finding',()=>{
  const r=runTrial({stage:'D3'});
  assert.deepEqual(r.history.map(h=>h.id),['D2','D3']);
  assert.deepEqual([r.A,r.B],['Cannot decide','Cannot decide']);
  assert.match(r.wording,/set it aside/);
  assert.doesNotMatch(r.wording,/guilty|innocent|exonerated/i);
});

import {checkedFeed} from '../../client/src/utils/companyCheck.js';
import {ownershipEvidence} from '../../client/src/utils/ownershipEvidence.js';
import {backgroundKey,currentRecords} from '../../client/src/utils/reviewLedger.js';
import {foodGuide} from '../../client/src/utils/foodGuide.js';
import {labelResult} from '../../client/src/utils/labelLens.js';
test('an edited relationship or fabricated filing cannot redirect a valid finding',()=>{
  const relationships=structuredClone(ownershipEvidence);
  relationships.find(r=>r.brand==='Nike').slug='apple';
  const feed=checkedFeed({relationships,findings:verifiedFindings,filings:{apple:{name:'Fictional publisher'}}});
  assert.ok(feed.incomplete);
  const {rows}=checkCompanies(['Nike','Fictional publisher'],[],feed);
  assert.deepEqual(rows[0].findings.map(f=>f.entity_id),['nike']);
  assert.equal(rows[1].findings.length,0);
});
test('grocery evidence resolves background folders separately and follows the latest disposition',()=>{
  for(const text of ['Nestlé USA ice cream','Lean Cuisine']){
    const result=foodGuide(labelResult(text,[]),null);
    assert.equal(backgroundKey(result.info),'nestle');
    assert.equal(result.tier,'B');
    assert.ok(result.records.every(r=>r.actor==='Nestlé USA'));
  }
  const guide=foodGuide(labelResult('Doritos',[]),null);
  assert.deepEqual(currentRecords(guide.records).map(r=>r.status),['dismissed','closed']);
  assert.ok(currentRecords(guide.records).every(r=>r.scope==='Group context'));
  assert.equal(resolveHistory([{date:null},{date:null}]),null);
});

test('all 20 named parties are findable even when an archive profile or issuer has a different name',()=>{
  const feed=checkedFeed({relationships:ownershipEvidence,findings:verifiedFindings,filings:{}});
  for(const f of verifiedFindings){
    const [row]=checkCompanies([f.entity],[],feed).rows;
    assert.deepEqual(row.findings.map(r=>r.entity_id),[f.entity_id],f.entity);
  }
});

import {reviewLibrary} from '../../client/src/utils/reviewLedger.js';
test('each source document is visible once in the collection, with earlier stages retained in their timeline',()=>{
  const documents=reviewLibrary(makers);
  const groups=currentRecords(documents);
  assert.equal(documents.length,58);
  assert.equal(new Set(documents.map(r=>r.url)).size,documents.length);
  const all=groups.flatMap(r=>historyFor(r)?.history||[r]);
  assert.equal(groups.length,56);
  assert.deepEqual(all.map(r=>r.url).sort(),documents.map(r=>r.url).sort());
  for(const item of all){
    assert.ok(validPassage({...item,date:item.date||item.proof.checked,...item.proof}));
    assert.ok(item.proof.quote.split(/\s+/).length<=25);
    assert.equal(item.proof.url,item.url);
  }
  assert.equal(validPassage({...reportingPassages[0],publisherUrl:'https://another.invalid/page'}),false);
});
