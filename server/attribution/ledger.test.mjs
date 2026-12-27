import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,cohort,draftRole,dryRun,readArchive} from './ledger.mjs';
import {isPublished,partyKey,publicFindings} from '../../client/src/utils/attribution.js';
import {reviewedEvents,verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {checkCompanies} from '../../client/src/utils/companyCheck.js';
import {reviewPage} from './review-page.mjs';

const receipt=reviewedEvents.find(e=>e.parties[0].entity_id==='amazon');
const party=receipt.parties[0];
const check=(names,findings) => checkCompanies(names,names.map(name=>({
  name,slug:name,aliases:[],versions:1
})),{findings,relationships:[],filings:{}}).rows;

test('reviewed receipts require source, dates, stage, actor and review at both boundaries',()=>{
  assert.ok(reviewedEvents.length>=20);
  assert.equal(verifiedFindings.length,reviewedEvents.length);
  assert.equal(new Set(verifiedFindings.map(f=>f.event_id)).size,verifiedFindings.length);
  assert.ok(verifiedFindings.every(f=>typeof f.question==='string' && f.question.trim()));
  assert.ok(verifiedFindings.every(isPublished));
  for (const field of ['actor_scope','actor_role','entity_id','effective_from','effective_to','primary_source_url',
    'reference','checked','summary','disposition','review_status']) {
    assert.deepEqual(publicFindings([{...receipt,parties:[{...party,[field]:null}]}]),[],field);
  }
  for (const patch of [{checked:'2023-02-29'},{effective_to:'2022-01-01'},{effective_from:'2030-01-01'},
    {primary_source_url:'https://www.ftc.gov.example.org/foo'},{actor_role:'victim'},{review_status:'draft'}])
    assert.deepEqual(publicFindings([{...receipt,parties:[{...party,...patch}]}]),[]);
  for(const status of ['review','draft','quarantined',undefined])
    assert.deepEqual(publicFindings([{...receipt,review_status:status}]),[]);
  assert.deepEqual(publicFindings([receipt,receipt]),[]);
  const valid=verifiedFindings.find(f=>f.slug==='amazon');
  const invalid=[{...valid,review_status:'draft'},{...valid,actor_role:'victim'},
    {...valid,slug:'amazon',entity_id:'unrelated'},{slug:'amazon',summary:'Unverified'}];
  assert.deepEqual(check(['amazon'],invalid)[0].findings,[]);
});

test('51 split cases stay blocked and no event total, other party or executive penalty transfers',()=>{
  const split=cohort.filter(item=>item.rule==='multi');
  assert.equal(split.length,51);
  for(const item of split) {
    const event={...receipt,event_id:item.id,amount_usd:500000,summary:'Shared docket total'};
    const company={...party,entity_id:'company',entity:'Company',summary:'Nonmonetary order'};
    const executive={...party,entity_id:'officer',entity:'Officer',actor_scope:'individual_executive',summary:'Individual order only',amount_usd:400000};
    const other={...party,entity_id:'other',entity:'Co-defendant',summary:'Other party only',amount_usd:100000};
    for(const role of ['plaintiff','victim','regulator','beneficiary','witness']) {
      const passive={...company,actor_role:role,summary:'No adverse party role'};
      const parties=[passive,executive,other];
      assert.deepEqual(publicFindings([{...event,parties,review_status:'quarantined'}]),[]);
      const out=publicFindings([{...event,parties}]);
      assert.deepEqual(out.map(f=>f.slug),['officer','other']);
      assert.deepEqual(check(['company'],out)[0].findings,[]);
    }
    assert.deepEqual(publicFindings([{...event,parties:[company,{...other,review_status:'review'}]}]),[]);
    for(const patch of [{actor_role:null},{actor_role:'uncertain'},{actor_scope:null},
        {primary_source_url:null},{entity_id:'company'}]) {
      assert.deepEqual(publicFindings([{...event,parties:[company,{...other,...patch}]}]),[]);
    }
    const out=publicFindings([{...event,parties:[company,executive,other]}]);
    const [parent]=check(['company'],out);
    assert.deepEqual(parent.findings.map(f=>f.summary),['Nonmonetary order']);
    assert.equal(out.some(f=>'amount_usd' in f),false);
    assert.equal(new Set(out.map(f=>f.attribution_key)).size,3);
    assert.notEqual(partyKey(item.id,company),partyKey(item.id,{...company,effective_from:'2001-01-01'}));
  }
});

test('audit ID alone never replays a decision, even on the original link',()=>{
  assert.equal(new Set(cohort.map(x=>x.id)).size,237);
  for(const {id} of cohort) {
    const changed=classify({id,row:{entity:'Amazon',amount_usd:1,description:'Settled with a customer'}});
    assert.equal(changed.review_status,'review');
    assert.deepEqual(changed.parties,[]);
    assert.equal(changed.role_review,undefined);
  }
  assert.equal(draftRole('An individual was sentenced and ordered to pay restitution to Amazon.'),null);
  assert.equal(draftRole('The auditor just mentioned the brand.'),null);
  assert.equal(draftRole('The company agreed to a $1.3 million settlement after a voluntary recall.'),'settling_party');
  assert.equal(draftRole('The company announced a voluntary recall.'),'recalling_firm');
});

test('standalone review output escapes private input and blocks executable links',()=>{
  const result=dryRun([{id:'unseen',row:{entity:'<img src=x>',source_url:'javascript:void(0)'}}]);
  const html=reviewPage(result);
  assert.match(html,/&lt;img src=x&gt;/);
  assert.doesNotMatch(html,/<img|javascript:void/);
});

const root=process.env.EA_ATTRIBUTION_ARCHIVE;
test('full original 237-row archive replay, alias holds, party inversions and source integrity',
  {skip:!root && 'Supply EA_ATTRIBUTION_ARCHIVE for private archive replay'},()=>{
  const entries=readArchive(root);
  const {rows,queue,summary}=dryRun(entries);
  assert.equal(summary.records,237);
  assert.equal(summary.unknown_or_modified+summary.missing_from_archive,0);
  assert.equal(summary.alias_rows,76);
  assert.equal(summary.distinct_names,34);
  assert.equal(summary.mapped_names,76);
  assert.equal(summary.role_unresolved,15);
  assert.equal(summary.alias_drafts,34);
  assert.equal(summary.multi_party_holds,51);
  assert.equal(summary.prior_scope_drafts,72);
  assert.equal(summary.drafts+summary.manual_review+summary.quarantined,237);
  assert.equal(summary.role_checks,40);
  assert.equal(summary.primary_role_support,30);
  assert.deepEqual(publicFindings(rows),[]);
  assert.ok(rows.every(r=>!('amount_usd' in r)&&!isPublished(r)));
  assert.ok(rows.filter(r=>r.rule==='alias'&&!r.parties[0]?.actor_role)
    .every(r=>queue.includes(r)&&r.reasons.includes('role-unresolved')));
  assert.ok(rows.filter(r=>r.rule==='multi').every(r=>queue.includes(r)));
  assert.ok(rows.filter(r=>r.review_status==='draft').every(r=>r.parties[0].attribution_key));
  const victims=rows.filter(r=>r.rule==='amazon-victim');
  assert.equal(victims.length,8);
  for(const v of victims) {
    assert.equal(v.review_status,'quarantined');
    assert.equal(v.parties[0].actor_role,'victim');
    assert.equal(v.parties[1].actor_role,'defendant');
    assert.equal(v.role_review.primary_source_url,v.source_url);
    assert.match(v.source_url,/^https:\/\/www\.justice\.gov\//);
  }
  const sec=rows.filter(r=>r.event_id==='sec-2023-4');
  assert.equal(sec.length,3);
  assert.ok(sec.every(r=>r.review_status==='quarantined'));
  assert.equal(new Set(sec.flatMap(r=>r.parties.map(p=>p.attribution_key))).size,2);
  assert.ok([8,107,179].every(n=>rows[n-1].parties[0].actor_role==='plaintiff'));
  assert.ok([111,166].every(n=>!rows[n-1].role_review.confirmed && rows[n-1].review_status==='quarantined'));
  const changed=classify({id:entries[8].id,row:{...entries[8].row,description:'Different defendant'}});
  assert.equal(changed.role_review,undefined);
  assert.deepEqual(changed.parties,[]);
});

test('alias role decisions bind to exact receipts and never override disputed parentage',
  {skip:!root && 'Supply EA_ATTRIBUTION_ARCHIVE for private archive replay'},()=>{
  const entries=readArchive(root);
  const {rows,queue,summary}=dryRun(entries);
  const checked=rows.filter(r=>r.rule==='alias' && r.role_review);
  assert.equal(summary.alias_checks,13);
  assert.equal(summary.alias_roles_confirmed,5);
  assert.deepEqual(checked.filter(r=>r.review_status==='draft').map(r=>r.number),[105,124,139]);
  assert.deepEqual(checked.filter(r=>r.role_review.confirmed).map(r=>[r.number,r.parties[0].actor_role]),[
    [105,'defendant'],[124,'respondent'],[139,'settling_party'],[172,'defendant'],[181,'defendant']
  ]);
  const conflicts=rows.filter(r=>r.reasons.includes('conflicting-parent-hint'));
  assert.deepEqual(conflicts.map(r=>r.number),[172,181]);
  assert.ok(conflicts.every(r=>queue.includes(r) && r.parties[0].entity_id==='philip-morris-usa'));
  for(const row of checked) {
    const {number,role_review:review}=row;
    const entry=entries.find(e=>e.id===row.archive_id);
    if(!review.confirmed) {
      assert.ok(queue.includes(row));
      assert.equal(row.parties[0].actor_role,null);
    }
    for(const patch of [null,{digest:'changed'},{source_url:'https://www.ftc.gov/another'},
      {event_date:'2000-01-01'},{checked_at:'2026-01-01'},{primary_source_url:'https://www.ftc.gov/swap'},
      {entity_id:'unrelated'},{confirmed:true,actor_role:'recalling_firm'},{pinpoint:'Another document'}]) {
      const aliasReceipts=patch ? {[number]:{...review,...patch}} : {};
      const held=classify(entry,{aliasReceipts});
      assert.equal(held.review_status,'review');
      assert.ok(held.reasons.includes('missing-or-edited-check'));
      assert.equal(held.role_review,undefined);
      assert.equal(held.parties[0].actor_role,null);
    }
  }
});
