import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLibrary,currentRecords,historyFor,archiveMatches,companyRecord} from '../../client/src/utils/reviewLedger.js';
import {verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {ownershipEvidence} from '../../client/src/utils/ownershipEvidence.js';
import {expansionPassages} from '../../client/src/utils/reviewExpansion.js';
import {makers} from '../../client/src/utils/makerLedger.js';
import {catalog} from '../../client/src/utils/scanCatalog.js';
import {canonicalRecord,linkedRecord,evidenceLink,evidenceCounts,evidenceText} from '../../client/src/utils/evidenceScope.js';
import {checkCompanies,checkedFeed,watchSignature} from '../../client/src/utils/companyCheck.js';
import {watchDelta} from '../../client/src/utils/watchDelta.js';
import {foodGuide} from '../../client/src/utils/foodGuide.js';
import {labelResult} from '../../client/src/utils/labelLens.js';
import {listingOwnership,worklistCsv,incompleteText} from '../../client/src/utils/worklist.js';

const profiles=[['nestle','Nestlé S.A.'],['pepsico','PepsiCo, Inc.'],['mcdonalds','McDonald’s Corporation']].map(([slug,name])=>({slug,name,aliases:[]}));
const feed=checkedFeed({relationships:ownershipEvidence,findings:verifiedFindings,filings:{}});
const report=(...names)=>checkCompanies(names,profiles,feed);
const scan=name=>foodGuide(labelResult(name,[]),null,{now:Date.parse('2026-12-28')});
const records=reviewLibrary(makers);
test('every document opens the reviewed record, even when linked from an older stage',()=>{
 assert.deepEqual(evidenceCounts([...records,...records]),{records:62,documents:64,timelines:2});
 for(const r of records){
  assert.ok(canonicalRecord(r),r.actor);
  const link=evidenceLink(r);
  const selected=linkedRecord(link.slice(link.indexOf('#')));
  assert.equal(selected.url,(historyFor(r)?.current||r).url);
  assert.ok(evidenceText(selected).includes(r.proof.quote));
  assert.ok(evidenceText(selected).includes(r.proof.limit));
  const changed={...r,summary:'Stronger statement'};
  assert.equal(evidenceLink(changed),'');
  assert.doesNotMatch(evidenceText(changed),/Stronger statement/);
  assert.equal(canonicalRecord({...r,actor:'Sibling company'}),null);
  assert.equal(canonicalRecord({...r,proof:records.find(o=>o.url!==r.url).proof}),null);
 }
 for(const hash of ['#source=javascript:alert(1)','#source=https://example.org/unknown',
   '#source=bad%2','#source='+encodeURIComponent(records[0].url)+'&source=other'])
  assert.ok(!linkedRecord(hash));
});
test('six recovered passages stay in their original folders and cannot change a grade or a direct action',()=>{
 const added=new Set(expansionPassages.map(r=>r.url));
 assert.equal(added.size,6);
 for(const p of expansionPassages){
  assert.equal(archiveMatches(p.slug,[p]).size,1);
  assert.equal(archiveMatches('unrelated',[p]).size,0);
  assert.ok(!verifiedFindings.some(f=>f.url===p.url));
 }
 const [mcd,amazon,tyson]=report('mcdonalds','Amazon','Tyson Foods').rows;
 assert.equal(mcd.findings.length,0);
 assert.match(mcd.evidence.context[0].actor,/AMTCR/);
 assert.ok(amazon.evidence.context.some(r=>r.actor==='Ring LLC'));
 assert.ok(tyson.evidence.context.some(r=>r.actor==='Tyson Poultry Inc.'));
 for(const text of ['Tyson Foods chicken','Gatorade','Quaker Oats','Nestlé USA ice cream'])
  assert.ok(scan(text).records.every(r=>!added.has(r.url)));
});
test('company checks and grocery scans select the same current named food passages',()=>{
 for(const text of ['Blue Bell ice cream','Nestlé USA ice cream','Quaker Oats','Coca-Cola','Kraft Heinz','Frito-Lay chips','Tyson Foods chicken']){
  const guide=scan(text);
  assert.ok(guide.info?.name,text);
  const [row]=report(guide.info.name).rows;
  const urls=currentRecords(guide.records.filter(r=>r.scope==='Named company')).map(r=>r.url).sort();
  assert.ok(urls.length>0,text);
  assert.deepEqual(row.evidence.food.map(r=>r.url).sort(),urls,text);
 }
 const [parent,brand]=report('PepsiCo','Doritos').rows;
 assert.equal(parent.evidence.food[0].status,'closed');
 assert.equal(parent.findings[0].disposition,'dismissed');
 assert.deepEqual(evidenceCounts([companyRecord(parent.findings[0]),...parent.evidence.food]),{records:2,documents:4,timelines:2});
 assert.deepEqual(brand.evidence,{food:[],ownership:null,context:[]});
 assert.equal(brand.findings.length,0);
 for(const r of report('Dove','Compare to Blue Bell ice cream','Blue Bell','Starbucks Bakery','Unknown').rows)
  assert.deepEqual(r.evidence,{food:[],ownership:null,context:[]});
});
test('a cooperative passage requires the exact listing, name and maker, and reaches the correct report',()=>{
 const p=catalog.find(p=>p.maker_id==='equal-exchange');
 assert.ok(p);
 const [company]=report(p.maker).rows;
 assert.ok(company.evidence.ownership);
 assert.equal(listingOwnership(p)?.url,company.evidence.ownership.url);
 for(const patch of [{maker_id:'another'},{sku_id:'other'},{maker:'Other'},{labor_source:'https://example.org/other'}])
  assert.equal(listingOwnership({...p,...patch}),null);
});
test('coverage warnings, separate parties, original and later documents survive spreadsheet export',()=>{
 const data=report('PepsiCo','Doritos','McDonald’s','Equal Exchange');
 const [head,pepsi,brand,franchise,maker]=worklistCsv({...data,incomplete:true},'2026-12-28').split('\r\n');
 assert.match(head,/Archive context only/);
 assert.ok(pepsi.includes(incompleteText));
 for(const word of ['ftc-sues-pepsico','ftc-dismisses','679972-09102024','679972-06122024'])assert.ok(pepsi.includes(word),word);
 assert.doesNotMatch(brand,/ftc-sues-pepsico|ftc-dismisses|679972/);
 assert.match(franchise,/AMTCR/);
 assert.match(maker,/one vote per employee/);
});
test('saved names flag changed reviewed wording and support earlier snapshots without trusting saved links',()=>{
 const [r]=report('PepsiCo').rows;
 const saved=watchSignature(r);
 assert.deepEqual(watchDelta(r,saved),[]);
 const old=JSON.parse(saved).slice(0,10);
 assert.match(watchDelta(r,JSON.stringify(old))[0].text,/Reviewed passages/);
 const changed=structuredClone(r);
 changed.evidence.context[0].proof.limit='Revised scope';
 const result=watchDelta(changed,saved);
 assert.equal(result.length,1);
 assert.ok(!result[0].url);
});
