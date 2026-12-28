import test from 'node:test';
import assert from 'node:assert/strict';
import {foodGuide} from '../client/src/utils/foodGuide.js';
import {labelResult} from '../client/src/utils/labelLens.js';
import {combinePanels} from '../client/src/utils/scanPanels.js';

const read=text=>labelResult(text,[]);
const guide=(...sides)=>foodGuide(combinePanels(sides.map(read)),null,{now:Date.parse('2026-12-28T12:00:00Z')});
function expectUnknown(...sides){
 const result=guide(...sides),label=sides.join(' | ');
 assert.equal(result.tier,'?',label);
 assert.deepEqual(result.records,[],label);
 assert.ok(!result.info?.name&&!result.info?.owner&&!result.info?.source,label);
 assert.ok(!result.event&&!result.ownership&&!result.lead,label);
}

test('comparisons and disclaimers cannot identify a grocery maker',()=>{
 for(const text of ['Compare to Blue Bell ice cream','Inspired by Starbucks coffee',
   'Like Starbucks coffee','Tastes like Starbucks coffee','Starbucks Bakery Coffee House','Not Starbucks Coffee','Starbucks-style coffee','Blue Bell Ice Cream alternative',
   'Not affiliated with Starbucks coffee','We sell Starbucks coffee alternatives',
   'An alternative to Equal Exchange chocolate','Doritos vs Fritos',
   'Coffee NOT made by Starbucks','Not produced by The Kraft Heinz Company',
   'Oats\nNo affiliation with Quaker Oats','Not manufactured\nby Blue Bell Creameries L.P.'])
  expectUnknown(text);
 expectUnknown('Starbucks Ground Coffee','No connection with Starbucks');
});

test('a longer business name cannot borrow a published maker’s record',()=>{
 for(const text of ['Made by Starbucks Bakery Coffee House','Kraft Heinz Solutions',
   'Starbucks Coffee Partners LLC','Starbucks Foundation',
   'Made by Tyson Foods Partners','Made by Starbucks\nCoffee Partners',
   'Coffee roasted by Starbucks Coffee Partners','Chocolate made by Equal Exchange Trading',
   'Made by Blue Bell Creameries Holdings ice cream','Milk made by Nestlé USA Distributors',
   'Cola manufactured by PepsiCo Partners','Oats produced by Quaker Oats Trading'])
  expectUnknown(text);
});

test('a disputed manufacturer leaves both the grade and the product suggestion open',()=>{
 expectUnknown('Blue Bell ice cream made by Starbucks');
 expectUnknown('Blue Bell ice cream','Manufactured by Starbucks');
 expectUnknown('Pachamama Coffee made by PepsiCo');
 expectUnknown('Made by Starbucks','Made by Equal Exchange');
 expectUnknown('Coffee roasted by Starbucks and Equal Exchange');
});

test('a complete maker name, legal punctuation or ordinary product qualifier still works',()=>{
 for(const text of ['Starbucks Coffee','Made by Starbucks Coffee','Coffee made by Starbucks Corporation',
  'Blue Bell ice cream','Ice cream manufactured by Blue Bell Creameries, L.P.',
  'The Kraft Heinz Company','Ketchup produced by The Kraft Heinz Company',
  'Starbucks coffee not made with dairy']){
  const result=guide(text);
  assert.equal(result.tier,'C',text);
  assert.equal(result.event.scope,'Named company',text);
 }
 assert.equal(guide('Coffee','Roasted by: Equal Exchange').info.name,'Equal Exchange');
 assert.equal(guide('Organic Quaker Oats 16 oz').tier,'B');
 assert.equal(guide('Doritos made by PepsiCo, Inc.').info.name,'PepsiCo');
 assert.equal(guide('Manufactured by Example Toys').likely,false);
});

test('a matching product notice remains visible even when the brand is uncertain',()=>{
 const url='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/test-notice';
 const policy={publicNotices:{fda:{notices:[{url,upcs:['036000291452']}]}}};
 const result=foodGuide(read('Compare to Starbucks Coffee UPC 036000291452'),policy);
 assert.equal(result.tier,'!');
 assert.equal(result.notices[0].url,url);
 assert.ok(!result.event&&!result.lead);
});
