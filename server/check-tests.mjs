import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCompanies,watchSignature} from '../client/src/utils/companyCheck.js';
import {ownershipEvidence as relationships} from '../client/src/utils/ownershipEvidence.js';
import {verifiedFindings as findings} from '../client/src/utils/verifiedFindings.js';
import {seed as filings} from './evidence.mjs';
import {snapshot,updateFilings} from './filings.mjs';

const profiles=['nike','target','amazon','walmart','apple','google','unilever','pepsico','tesla','ben-jerrys'].map(slug=>({
 slug,name:filings[slug]?.name||'Ben & Jerry’s Homemade Inc.',aliases:slug==='unilever'?['Magnum','Knorr','Ben & Jerry’s']:[],parent:slug==='ben-jerrys'?'Unilever':'',versions:1
}));
const check=(...names)=>checkCompanies(names,profiles,{relationships,findings,filings});
test('demerger supersedes a stale archive field and aliases are not additional brands',()=>{
 const r=check("Ben & Jerry's",'Ben and Jerrys','Talenti','Dove (personal care)','Unilever');
 assert.equal(r.shared.length,2);
 assert.deepEqual(r.shared[0].members,['Ben & Jerry’s','Talenti']);
 assert.equal(r.rows[0].issuer.ticker,'MICC');
 assert.equal(r.rows[0].family.events[0].date,'2025-12-06');
 assert.equal(r.rows[3].issuer.ticker,'UL');
 assert.equal(check('Dove','Unilever').shared.length,0);
 assert.equal(check('Magnum','Ben & Jerry’s').shared.length,0);
});
test('a trademark does not inherit actions against the issuer',()=>{
 const {rows}=check('Nike','Converse','Google','Alphabet','Google Chrome','YouTube','PepsiCo','Doritos');
 assert.deepEqual(rows.map(r=>r.findings.length),[1,0,1,0,0,0,1,0]);
 assert.equal(rows[1].issuer.ticker,'NKE');
 assert.equal(rows[4].issuer.ticker,'GOOGL');
});
test('unknown, partial and alias-only names cannot generate positive matches',()=>{
 const {rows,shared}=check('Knorr','Totally unknown','Amaz','Nike Fraud LLC','Dove','Jordan');
 assert.deepEqual(rows.map(r=>r.state),['possible','missing','possible','missing','ambiguous','ambiguous']);
 assert.equal(shared.length,0);
 assert.ok(rows.every(r=>!r.issuer&&!r.findings.length));
});
test('every group has source links, dated findings have agency or court receipts',()=>{
 for(const r of relationships){
  assert.ok(r.sources.length&&r.sources.every(s=>s.url.startsWith('https://')));
  const record=check(r.brand).rows[0];
  assert.equal(record.group,r.group);
  if(r.group==='Small Shop'){
   assert.equal(record.display,'Mata Traders');
   assert.equal(record.issuer,undefined);
   assert.ok(r.sources.length>=2&&r.note.includes('April 2025'));
  }else assert.ok(record.issuer.docs.length);
 }
 for(const f of findings){
  assert.match(new URL(f.url).hostname,/\.gov$/);
  assert.ok(f.entity&&f.reference&&f.date<=f.checked&&f.status);
 }
});
test('SEC snapshots are linked to each mapped issuer and strictly checked',()=>{
 for(const v of Object.values(filings)){
  assert.match(v.cik,/^\d{10}$/);assert.ok(v.docs.length<=5&&v.docs.length);
  assert.ok(v.docs.every(d=>d.url.startsWith('https://www.sec.gov/Archives/edgar/data/'+Number(v.cik)+'/')&&d.date<=v.checked));
 }
 const issuer=filings.nike;
 assert.throws(()=>snapshot(issuer,{...issuer,tickers:['OTHER']}));
 assert.throws(()=>snapshot(issuer,{...issuer,tickers:['NKE'],filings:{recent:{form:['8-K'],filingDate:['2025-01-01'],accessionNumber:['0000123456-25-000001'],primaryDocument:['../test.htm']}}}));
});
test('blocked SEC requests preserve working snapshots and stop retrying',async()=>{
 let hits=0;
 const fallback=await updateFilings(filings,async()=>{hits++;return {status:429}});
 assert.equal(hits,1);assert.deepEqual(fallback,filings);
});
test('saved comparisons ignore fetch timestamps and catch new documents and changes',()=>{
 const [row]=check('Nike').rows;
 const signature=watchSignature(row);
 assert.equal(watchSignature({...row,issuer:{...row.issuer,checked:'2030-01-01'}}),signature);
 assert.notEqual(watchSignature({...row,issuer:{...row.issuer,docs:[]}}),signature);
 assert.notEqual(watchSignature({...row,group:'Other'}),signature);
});
test('every ambiguous choice can be resolved by its specific displayed name',()=>{
 for(const input of ['Jordan','Wall’s','Chrome','Magnum','Axe','Dove']){
  const [row]=check(input).rows;
  assert.equal(row.state,'ambiguous');
  assert.equal(check(row.display).rows[0].state,'sourced');
 }
});

import {worklistCsv,questionList,productFor} from '../client/src/utils/worklist.js';
import {catalog} from '../client/src/utils/scanCatalog.js';
import {garments} from '../client/src/utils/garments.js';

test('brand-level comparisons link to a separate group report without assigning group actions',()=>{
 assert.ok(relationships.length>=172);
 assert.ok(new Set(relationships.map(r=>r.group)).size>=17);
 const {rows,shared}=check('Whole Foods','Amazon','Dawn dish soap','Tide','Cat & Jack','YouTube','Google','Alphabet');
 assert.equal(shared.length,3);
 assert.deepEqual(rows.map(r=>r.findings.length),[0,1,0,0,0,0,1,0]);
 assert.deepEqual(rows.map(r=>r.groupReview?.brand),['Amazon',undefined,'Procter & Gamble','Procter & Gamble','Target',undefined,undefined,undefined]);
 assert.equal(check('KFC','Taco Bell','Pizza Hut').shared[0].members.length,2);
 assert.equal(productFor(rows[2]).item,'dish soap');
 assert.equal(check('Dove').rows[0].groupReview,null);
});
test('alternative makers receive sourcing references without assuming group or enforcement clearance',()=>{
 for(const product of [...catalog,...garments]){
  const {rows:[r],gaps}=check(product.maker);
  const expectedGroup=product.maker_id==='mata-traders'?'Small Shop':'';
  assert.equal(gaps,expectedGroup?0:1,product.maker);
  assert.ok(r.maker.sources.some(s=>s.url===product.proof));
  assert.equal(r.group,expectedGroup);
  assert.equal(r.findings.length,0);
  assert.ok(!productFor(r));
 }
});
test('CSV keeps named parties separate, escapes cells and includes actionable links and questions',()=>{
 const report=check('Whole Foods','Amazon','Tide','Dawn dish soap','Mi Rancho',' @unknown','Ａ "Quoted" Vendor','＝SUM(A1)');
 const csv=worklistCsv(report,'2026-12-27');
 const lines=csv.trim().split('\r\n');
 assert.equal(lines.length,9);
 assert.doesNotMatch(lines[1],/ftc.gov|settlement/);
 assert.match(lines[2],/ftc.gov/);
 assert.match(lines[3],/meliorameansbetter.com/);
 assert.match(lines[3],/cpsc.gov/);
 assert.doesNotMatch(lines[4],/cpsc.gov/);
 assert.match(lines[5],/mirancho.com/);
 assert.match(lines[6],/"' @unknown"/);
 assert.match(lines[7],/""Quoted""/);
 assert.match(lines[8],/"'＝SUM/);
 assert.match(questionList(report),/recurring charges/);
 assert.match(questionList(report),/exclusivity/);
});
