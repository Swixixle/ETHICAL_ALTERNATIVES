import test from 'node:test';
import assert from 'node:assert/strict';
import {watchSignature} from '../client/src/utils/companyCheck.js';
import {watchDelta} from '../client/src/utils/watchDelta.js';

const doc = i => ({
  form:'10-Q', accession:'id-'+i, date:'2026-10-0'+i,
  url:'https://www.sec.gov/Archives/edgar/data/1/'+i+'/report.htm'
});
const action = (id, entity='maker', role='respondent') => ({
  attribution_key:JSON.stringify([id,entity,'parent',role,'2026-01-01','2026-01-01']),
  entity:'Maker LLC', topic:'Billing', url:'https://www.ftc.gov/orders/'+id,
  disposition:'settlement', status:'Settled', summary:'Terms announced.', date:'2026-01-01'
});
const event = i => ({date:'2026-09-0'+i,text:'Portfolio update '+i,url:'https://example.org/deal/'+i});
const source = i => ({title:'Annual report '+i,url:'https://example.org/filings/'+i});
const sample = () => ({
  state:'sourced', group:'Example Group',
  family:{note:'Portfolio details',events:[event(1),event(2)],sources:[source(1),source(2)]},
  issuer:{name:'Example Group',docs:[doc(2),doc(1)]},
  profile:{parent:'Archive name',versions:1,sourceCount:2},
  findings:[action('one'),action('two')]
});
const signature = watchSignature(sample());

test('identity, reordered arrays and retrieval dates never create watch notifications',()=>{
  const row=sample();
  assert.deepEqual(watchDelta(row,signature),[]);
  row.family.events.reverse();row.family.sources.reverse();row.issuer.docs.reverse();row.findings.reverse();
  row.family.asOf='2030-01-01';row.issuer.checked='2030-01-01';row.findings[0].checked='2030-01-01';
  row.family.sources[0].checked='2030-01-01';
  assert.deepEqual(watchDelta(row,signature),[]);
  assert.deepEqual(watchDelta({state:'missing',group:'',findings:[]},watchSignature({state:'missing',group:'',findings:[]})),[]);
});

test('one new SEC document with a rolling window produces one issuer-specific notice',()=>{
  const row=sample();row.issuer.docs=[doc(3),doc(2)];
  const changes=watchDelta(row,signature);
  assert.equal(changes.length,1);
  assert.match(changes[0].text,/Example Group.*10-Q.*2026-10-03/);
  assert.equal(changes[0].url,doc(3).url);
  row.issuer.docs=[doc(2)];
  assert.deepEqual(watchDelta(row,signature),[]);
  row.issuer=undefined;
  assert.match(watchDelta(row,signature)[0].text,/SEC filings/);
});

test('group, event, note and source changes reference current evidence',()=>{
  const row=sample();row.group='New Parent';row.family.events.push(event(3));
  row.family.sources=[source(3)];
  const changes=watchDelta(row,signature);
  assert.equal(changes.length,2);
  assert.match(changes[0].text,/from Example Group to New Parent/);
  assert.equal(changes[0].url,source(3).url);
  assert.match(changes[1].text,/Portfolio update 3/);
  assert.equal(changes[1].url,event(3).url);
  const updated=sample();updated.family.note='Updated scope';updated.family.sources[1]=source(4);
  const details=watchDelta(updated,signature);
  assert.match(details[0].text,/Ownership explanation/);
  assert.equal(details[1].url,source(4).url);
  assert.equal(watchDelta({...sample(),group:''},signature)[0].url,undefined);
  const gap={state:'missing',group:'',findings:[]};
  assert.match(watchDelta(sample(),watchSignature(gap))[0].text,/New group evidence/);
});

test('actions are tracked per event and party with no claim that missing actions are resolved',()=>{
  const row=sample();row.findings=[{...action('one'),status:'Dismissed',disposition:'dismissed'},action('three')];
  const changes=watchDelta(row,signature);
  assert.equal(changes.length,3);
  assert.match(changes[0].text,/Updated.*Dismissed/);
  assert.equal(changes[0].url,row.findings[0].url);
  assert.match(changes[1].text,/Added.*Maker LLC/);
  assert.equal(changes[1].url,row.findings[1].url);
  assert.match(changes[2].text,/no longer listed/);
  assert.equal(changes[2].url,undefined);
  row.findings=[action('one','maker','defendant'),action('two')];
  assert.equal(watchDelta(row,signature).length,1);
  row.findings=[action('one','another'),action('two')];
  assert.equal(watchDelta(row,signature).length,2);
  row.findings=[{...action('one'),summary:'Revised.'},action('two')];
  assert.match(watchDelta(row,signature)[0].text,/Updated/);
});

test('older or damaged snapshots degrade gracefully without links from storage',()=>{
  const old=sample();old.findings[0].url='https://old.invalid/old';
  old.family.sources[0].url='javascript:alert(1)';
  old.family.events[0].url='https://old.invalid/past';
  const changes=watchDelta(sample(),watchSignature(old));
  assert.doesNotMatch(JSON.stringify(changes),/old.invalid|javascript:/);
  const legacy=JSON.parse(signature);legacy[6]=[['https://old.invalid/','before','summary']];
  for(const bad of [null,{},'','{"broken":0}','invalid JSON','[]',JSON.stringify(legacy)]){
    const notices=watchDelta(sample(),bad);
    assert.equal(notices.length,1);assert.equal(notices[0].url,undefined);
    assert.match(notices[0].text,/saved comparison/);
  }
  const unsafe=sample();unsafe.issuer.docs=[{...doc(4),url:'javascript:alert(1)'}];
  assert.equal(watchDelta(unsafe,signature)[0].url,undefined);
});

test('profile coverage and identity updates stay distinct from sourced ownership',()=>{
  const row=sample();row.profile.sourceCount++;
  assert.match(watchDelta(row,signature)[0].text,/Archived profile/);
  const other=sample();other.state='possible';
  assert.match(watchDelta(other,signature)[0].text,/Company match/);
});
