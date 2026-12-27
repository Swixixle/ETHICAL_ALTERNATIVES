import assert from 'node:assert/strict';
import test from 'node:test';
import {foodHistory} from '../client/src/utils/foodHistory.js';

const key=value=>value.normalize('NFKD').replace(/[^a-z0-9]/gi,'').toLowerCase();
const named=name=>foodHistory.filter(row=>row.terms.some(term=>key(term)===key(name)));
const hosts=new Set(['www.fda.gov','www.sec.gov','www.justice.gov']);
const reporting=new Set(['www.theguardian.com','www.kcur.org','ipmnewsroom.org']);

test('each history item has an exact actor, dated primary source or attributed news report, and no score',()=>{
 assert.ok(new Set(foodHistory.map(r=>r.actor)).size>=8);
 assert.ok(foodHistory.filter(r=>r.status==='report').length>=3);
 assert.equal(new Set(foodHistory.map(r=>r.url)).size,foodHistory.length);
 for(const row of foodHistory){
  const {actor,terms,date,topic,status,summary,source,url}=row;
  assert.deepEqual(Object.keys(row).sort(),['actor','date','source','status','summary','terms','topic','url']);
  assert.ok(actor&&terms.length&&source&&summary);
  assert.ok(terms.every(t=>typeof t==='string'&&key(t).length>3));
  assert.equal(new Date(date).toISOString().slice(0,10),date);
  assert.ok(['handling','conduct','corruption'].includes(topic));
  assert.ok(['recall','warning','allegation','settlement','judgment','plea','report','closed'].includes(status));
  const link=new URL(url);
  assert.equal(link.protocol,'https:');
  assert.ok(!link.username&&!link.password&&!link.search&&link.pathname.length>10);
  assert.ok((status==='report'?reporting:hosts).has(link.hostname),url);
 }
});

test('direct party names cannot transfer plant, subsidiary or product history to other companies',()=>{
 const actor=(term,expected)=>{
  assert.deepEqual([...new Set(named(term).map(row=>row.actor))],[expected]);
 };
 actor('PepsiCo','PepsiCo, Inc.');
 actor('Quaker Oats','The Quaker Oats Company');
 actor('Frito Lay','Frito-Lay');
 actor('Nestle USA','Nestlé USA');
 actor('Nestlé','Nestlé');
 actor('Coca-Cola','The Coca-Cola Company');
 actor('Tyson Foods','Tyson Foods, Inc.');
 actor('Kraft Heinz','The Kraft Heinz Company');
 actor('ConAgra Grocery Products','ConAgra Grocery Products LLC');
 for(const term of ['Pepsi','Doritos','Gatorade','Cheetos','Coca-Cola Consolidated','Jif','Lean Cuisine',
  'Cadbury Dairy Milk','Kraft','Conagra Brands','Hillshire Farm','Coca-Cola Europacific Partners']){
  assert.deepEqual(named(term),[],term);
 }
});

test('the FDA closeout accompanies the Danville warning and recalls remain product-specific',()=>{
 const [closed,warning]=named('PepsiCo').filter(r=>r.url.includes('679972'));
 assert.equal(closed.status,'closed');
 assert.equal(closed.date,'2024-09-10');
 assert.equal(warning.status,'warning');
 assert.equal(warning.date,'2024-06-12');
 assert.match(warning.summary,/closed out/i);
 assert.match(closed.summary,/Danville/);
 for(const r of foodHistory.filter(row=>row.status==='recall')){
  assert.equal(r.topic,'handling');
  assert.equal(new URL(r.url).hostname,'www.fda.gov');
  assert.match(r.summary,/certain|specific|selected|additional/i);
 }
});

test('a deferred prosecution, a joint accounting settlement and a guilty plea remain distinct',()=>{
 const tyson=named('Tyson Foods').find(r=>r.topic==='corruption');
 assert.equal(tyson.status,'settlement');
 assert.match(tyson.summary,/deferred prosecution/);
 assert.match(tyson.summary,/Mexican subsidiary/);
 const [joint]=named('Cadbury Limited');
 assert.ok(named('Mondelez International').includes(joint));
 assert.match(joint.summary,/accounting/);
 assert.doesNotMatch(joint.summary,/bribe|conviction/i);
 assert.ok(!named('Kraft Heinz').includes(joint));
 assert.equal(named('ConAgra Grocery Products')[0].status,'plea');
 assert.equal(named('Blue Bell Creameries')[0].status,'judgment');
});
