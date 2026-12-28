import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedFeed,checkCompanies,profileEvidence,reportForExport} from '../../client/src/utils/companyCheck.js';
import {ownershipEvidence} from '../../client/src/utils/ownershipEvidence.js';
import {verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {incompleteText,questionList,worklistCsv} from '../../client/src/utils/worklist.js';

const profiles=[
 ['google','Alphabet Inc.'],['tesla','Tesla Inc.'],['procter-gamble','Procter & Gamble Co.'],
 ['procter-and-gamble','Procter & Gamble'],['pepsico','PepsiCo Inc.'],['mcdonalds','McDonald’s Corporation']
].map(([slug,name])=>({slug,name,aliases:[]}));
const data=checkedFeed({relationships:ownershipEvidence,findings:verifiedFindings,filings:{}});
const report=(...names)=>checkCompanies(names,profiles,data);

test('the profile heading and Company Check agree when a folder is shared or has a second spelling',()=>{
 for(const [slug,name,party,direct] of [
  ['google','Alphabet Inc.','Google LLC',false],
  ['google','Google LLC','Google LLC',true],
  ['tesla','Tesla Inc.','Tesla Motors Inc.',false],
  ['tesla','Tesla Motors Inc.','Tesla Motors Inc.',true],
  ['procter-gamble','Procter & Gamble Co.','The Procter & Gamble Company',true],
  ['procter-and-gamble','Procter & Gamble','The Procter & Gamble Company',true]
 ]){
  const profile=profileEvidence(name,slug);
  const [company]=report(name).rows;
  assert.deepEqual(profile.direct.map(r=>r.actor),direct?[party]:[],name);
  assert.equal(profile.context.some(r=>r.actor===party),!direct,name);
  assert.deepEqual(company.findings.map(r=>r.entity),direct?[party]:[],name);
  if(name==='Tesla Motors Inc.')assert.equal(company.display,party);
 }
});

test('a changed claim, source, party role or question is withheld before export while other rows remain usable',()=>{
 const original=report('Nike','PepsiCo');
 const [nike,pepsi]=original.rows.map(r=>r.findings[0]);
 for(const change of [
  {summary:'Unapproved stronger wording'},{url:pepsi.url},{proof:pepsi.proof},
  {actor_role:'witness'},{status:'Admission'},{question:'Unapproved question'},
  {proof:{...nike.proof,limit:'Unapproved scope'}},{proof:null}
 ]){
  const edited=structuredClone(original);
  Object.assign(edited.rows[0].findings[0],change);
  const projected=reportForExport(edited);
  assert.equal(projected.incomplete,true);
  assert.deepEqual(projected.rows[0].findings,[]);
  assert.deepEqual(projected.rows[1].findings,[pepsi]);
  const csv=worklistCsv(edited,'2026-12-28');
  const questions=questionList(edited);
  assert.ok(csv.includes(incompleteText)&&questions.includes(incompleteText));
  assert.ok(!csv.includes(nike.url)&&!csv.includes(nike.summary)&&!questions.includes(nike.question));
  assert.doesNotMatch(csv+questions,/Unapproved/);
  assert.ok(csv.includes(pepsi.summary)&&questions.includes(pepsi.question));
 }
 assert.equal(reportForExport(original).incomplete,false);
});

test('a valid finding cannot move to a parent, a brand, or a renamed report heading',()=>{
 for(const [from,to] of [['Google LLC','Alphabet Inc.'],['PepsiCo','Doritos'],['Nike','Converse']]){
  const [row]=report(from).rows;
  const [finding]=row.findings;
  for(const edited of [
   {...report(to).rows[0],findings:[finding]}, {...row,display:to}, {...row,input:to},
   {...row,findings:[finding,finding]}, {...row,findings:[]}
  ]){
   const data={rows:[edited]};
   assert.equal(reportForExport(data).incomplete,true);
   assert.ok(!worklistCsv(data,'2026-12-28').includes(finding.url));
   assert.ok(!questionList(data).includes(finding.question));
  }
 }
});

test('the exported evidence category must match the original party and reviewed scope',()=>{
 const [food,archive,maker]=report('PepsiCo','McDonald’s','Equal Exchange').rows;
 for(const [field,record] of [['food',food.evidence.food[0]],['context',archive.evidence.context[0]],
                             ['ownership',maker.evidence.ownership]]){
  const wrong=structuredClone(report('Doritos'));
  wrong.rows[0].evidence[field]=field==='ownership'?record:[record];
  const csv=worklistCsv(wrong,'2026-12-28');
  assert.ok(csv.includes(incompleteText));
  assert.ok(!csv.includes(record.proof.quote));
 }
});

test('approved direct actions survive a report round trip for every named party',()=>{
 for(const finding of verifiedFindings){
  const result=structuredClone(report(finding.entity));
  const checked=reportForExport(result);
  assert.equal(checked.incomplete,false,finding.entity);
  assert.ok(checked.rows[0].findings.includes(finding),finding.entity);
  assert.ok(worklistCsv(result,'2026-12-28').includes(finding.url),finding.entity);
 }
});
