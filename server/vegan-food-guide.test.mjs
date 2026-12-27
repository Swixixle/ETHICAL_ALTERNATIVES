import test from 'node:test';
import assert from 'node:assert/strict';
import {foodGuide} from '../client/src/utils/foodGuide.js';
import {labelResult,liveLens,samples,examplesByMode} from '../client/src/utils/labelLens.js';
import {combinePanels,incompatible} from '../client/src/utils/scanPanels.js';
import {catalog} from '../client/src/utils/scanCatalog.js';
import {screeningIds} from '../client/src/utils/productLedger.js';
import {makeReport,validReport} from '../client/src/utils/scanReport.js';
import {scanInsights} from '../client/src/utils/scanInsights.js';
import {randomUUID} from 'node:crypto';

const food=catalog.filter(p=>p.category==='food');
function fixture(){
 const checked_at=new Date().toISOString();
 return {treasury:{checked_at,status:'ok',checked_ids:[...new Set(food.flatMap(screeningIds))]},
  items:Object.fromEntries(food.map(p=>[p.sku_id,{...p,status:{product_id:p.merchant_product_id,checked_at,
   availability:'available',link:'reachable',available_variants:p.eligible_variants,recall:'no_match',
   recall_source:'openfda',recall_since:'2025-12-27',recall_checked_at:checked_at}}]))};
}
const policy=fixture(),read=text=>labelResult(text,[]);
const grade=(text,props={})=>foodGuide(read(text),policy,{now:Date.parse('2026-12-27T12:00:00Z'),...props});
const panels=(...texts)=>foodGuide(combinePanels(texts.map(read)),policy);

test('ownership and the maker screen, not premium claims, determine cooperative status',()=>{
 for(const name of ["Dean's Beans Coffee",'Equal Exchange Milk Chocolate','Pachamama Coffee']){
  const result=read(name);
  assert.equal(foodGuide(result,policy).tier,'A',name);
  assert.equal(foodGuide(read('Organic '+name),policy).tier,'A');
  assert.equal(foodGuide(result,null).tier,'B');
  const stale=fixture();stale.treasury.checked_at='2000-01-01T00:00:00Z';
  assert.equal(foodGuide(result,stale).tier,'B');
 }
 assert.equal(grade('Organic eggs').tier,'?');
 assert.equal(grade('Farm-raised salmon').tier,'?');
 assert.equal(grade('Good & Gather Organic Whole Milk').tier,'?');
 assert.equal(grade('Great Value Milk').info.owner,'Walmart Inc.');
 assert.equal(grade('Non-organic eggs').info.claim,'');
 assert.equal(grade('Milk Ingredients: organic cream').info.claim,'');
});
test('private labels show retailer context without inheriting a company grade or record',()=>{
 for(const label of [samples['Store brand'],'Great Value Oats','Good & Gather Organic Whole Milk',
   'Marketside Organic Eggs',"Member's Mark Coffee","SAM'S CHOICE Coffee",'Favorite Day Chocolate','bettergoods oats']){
  const r=grade(label);
  assert.equal(r.tier,'?',label);
  assert.equal(r.title,'Maker unconfirmed',label);
  assert.ok(r.info.owner&&r.info.source.url.startsWith('https://'),label);
  assert.deepEqual(r.records,[],label);
 }
 for(const wording of ['Distributed\nby','Dist. by:','Manufactured exclusively for','PACKAGED BY',
   'Imported by','Bottled by','Distribuido por','Distribué par']){
  const r=grade('Coffee\n'+wording+' Starbucks');
  assert.equal(r.tier,'?',wording);
  assert.ok(!r.records.length&&!r.lead,wording);
 }
});
test('an explicit producer is distinct from a matching retailer on another side',()=>{
 const front='Good & Gather Coffee 12 oz',store='DISTRIBUTED BY TARGET CORPORATION';
 const r=panels(front,store,'12 oz $6.00');
 assert.equal(r.tier,'?');
 assert.equal(r.info.owner,'Target Corporation');
 assert.equal(r.price.perUnit,0.5);
 assert.equal(panels(front,store,'Manufactured by: Example Roasters').tier,'?');
 assert.equal(panels(front,store,'Manufactured by: Example Roasters, a partner of Starbucks').tier,'?');
 const maker=panels(front,store,'Roasted by:\nEqual Exchange');
 assert.equal(maker.info.name,'Equal Exchange');
 assert.equal(maker.tier,'A');
 assert.equal(panels(front,'Manufactured by Equal Exchange','Made by Starbucks').tier,'?');
 assert.equal(incompatible(read(front),read('Distributed by Walmart Inc.')),true);
 assert.equal(incompatible(read(front),read('Starbucks Coffee 12 oz $6.00')),true);
 assert.equal(incompatible(read('Great Value Coffee 12 oz'),read('PepsiCo Coffee 12 oz $6.00')),true);
 assert.equal(incompatible(read(front+'\nUPC 036000291452'),read(store+'\nUPC 840035231242')),true);
});
test('one grocery retains a unit price across all four views',()=>{
 const r=panels('GREAT VALUE\nOats 16 oz','DISTRIBUTED BY WALMART INC.',
  'Nutrition facts. Serving size 40 g. Ingredients oats.','16 oz $4.00 Unit price $0.25/oz');
 assert.equal(r.tier,'?');
 assert.equal(r.info.kind,'oats');
 assert.equal(r.price.perUnit,0.25);
 const other=grade('Quaker Oats 20 oz $3.00',{previous:r.info});
 assert.match(other.comparison,/40% less per oz/);
 assert.equal(other.tier,'B');
 assert.ok(!panels('Oats 16 oz','$4.00 18 oz').price);
 assert.ok(!panels('Oats 16 oz','$4.00 16 oz $0.75/oz').price);
});
test('live price capture needs two consistent complete readings and uses earlier size and egg context',()=>{
 const next=liveLens([],true,read('Organic eggs 1 dozen'));
 for(const tag of ['12 ct $3.','12 ct $3.','12 ct $3.60','12 ct $3.90']){
  assert.equal(next(tag,'food').done,false,tag);
 }
 assert.equal(next('12 ct $3.90','food').done,true);
 const coffee=liveLens([],true,read('Starbucks Coffee 12 oz'));
 for(const tag of ['Starbucks Coffee 16 oz $3.99','Starbucks Coffee 12 oz $3.9','Starbucks Coffee 12 oz $3.9']){
  const frame=coffee(tag,'food');
  assert.equal(frame.done,false,tag);
  assert.ok(frame.retry,tag);
 }
 assert.equal(coffee('$4.00','food').done,false);
 assert.equal(coffee('$4.00','food').done,true);
});
test('recent direct outcomes surface with attribution and expire, older history stays accessible',()=>{
 for(const name of ['Starbucks Coffee','Blue Bell Ice Cream','Kraft Heinz']){
  const row=grade(name);
  assert.equal(row.tier,'C',name);
  assert.ok(row.event.url.startsWith('https://'));
  assert.equal(row.event.scope,'Named company');
  assert.equal(grade(name,{now:Date.parse('2036-01-01')}).tier,'B');
 }
 assert.equal(grade('Tyson Foods Chicken Nuggets').tier,'B');
 assert.equal(grade('Kraft Mac & Cheese').tier,'B');
 assert.ok(grade('Kraft Mac & Cheese').records.some(r=>r.status==='settlement'&&r.scope==='Group context'));
});
test('dismissals, closed warnings, old recalls and group-level news never grade another party',()=>{
 const d=grade('Doritos');
 assert.equal(d.tier,'B');
 assert.ok(d.records.some(r=>r.status==='dismissed'));
 assert.ok(d.records.some(r=>r.status==='closed'));
 assert.ok(d.records.every(r=>r.scope==='Group context'));
 const oats=grade('Quaker Oats');
 assert.equal(oats.tier,'B');
 assert.ok(oats.records.some(r=>r.status==='recall'&&r.scope==='Named company'));
 assert.ok(!oats.notices);
 assert.equal(grade('Jimmy Dean Sausage').tier,'B');
 assert.equal(grade('Jimmy Dean Sausage').records.some(r=>r.scope==='Named company'),false);
});
test('conflicting roles, misleading product words, menu and nonfood labels abstain',()=>{
 for(const title of ['Distributed by Starbucks Coffee','Made by Acme, distributed by Nestlé USA',
  'Made by Nestlé USA, distributed by PepsiCo','Equal Exchange Dark Chocolate made by Nestlé USA',
  'Distributed by Equal Exchange coffee','JIF cleaning spray','Milk of Magnesia','coffee mug',
  samples['Care tag'],samples['Face wash'],samples.Shampoo,samples.Supplement,samples.Menu]){
  const r=grade(title);
  assert.equal(r.tier,'?',title); assert.ok(!r.lead,title);assert.equal(r.records.length,0,title);
 }
 assert.equal(grade('Made by Starbucks Coffee').tier,'C');
 assert.equal(grade('Ingredients: milk and eggs').likely,false);
});
test('a notice supersedes grades and offers, including for a multi-side scan',()=>{
 const data=fixture();
 const url='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/test-notice';
 data.publicNotices={fda:{notices:[{url,upcs:['036000291452']}]}};
 const result=combinePanels([read('Starbucks Coffee'),read('UPC 036000291452')]);
 const match=foodGuide(result,data);
 assert.equal(match.tier,'!');assert.equal(match.notices[0].url,url);assert.ok(!match.lead);
 assert.equal(foodGuide({...result,mixed:true},data).tier,'!');
 assert.equal(foodGuide({...result,boundary:true},policy).tier,'?');
 assert.equal(foodGuide({...result,conflict:true},policy).tier,'?');
});
test('offers require screened in-stock food and respect the shopper’s profile and form',()=>{
 const result=read('Doritos Nacho Cheese Tortilla Chips');
 const r=foodGuide(result,policy);
 assert.equal(r.lead.product.maker,'Zack’s Mighty');
 assert.equal(foodGuide(result,policy,{prefs:['milk']}).lead,undefined);
 assert.equal(foodGuide(result,policy,{prefs:['strict']}).lead,undefined);
 assert.ok(!foodGuide(result,null).lead);
 const changed=fixture();
 changed.items[r.lead.product.sku_id].status.recall='review';
 assert.ok(!foodGuide(result,changed).lead);
 for(const t of ['Starbucks Coffee Cake','Starbucks Caramel Latte','Great Value Decaf Black Tea',
  'Great Value Herbal Tea','Nestlé Hot Chocolate Mix','Great Value chocolate hazelnut spread','Diet Coke'])
  assert.ok(!grade(t).lead,t);
 assert.match(grade('Starbucks Decaf Coffee').lead.product.name,/decaf/i);
 assert.match(grade('Great Value Green Tea').lead.product.name,/green/i);
});
test('only unambiguous prices for matching food types are compared',()=>{
 const last=panels('Large eggs','12 large eggs $3.00');
 const eggs=grade('Organic eggs $4.80 12 eggs',{previous:{kind:last.info.kind,price:last.price}});
 assert.match(eggs.comparison,/60% more per egg/);
 assert.ok(!grade('Milk $4.49 16 fl oz',{previous:{kind:'juice',price:eggs.price}}).comparison);
 assert.equal(panels('Whole milk 1L','$2.00').price.price,2);
 assert.ok(!panels('Oat milk 1L','Buy one get one free','$2.00').price);
 for(const t of [['Organic bananas','Apples $1.99/lb'],['Fresh Salmon','Ground beef $6.99/lb']]){
  const r=panels(...t);assert.ok(!r.price);assert.equal(r.tier,'?');
 }
});
test('food mode requires two matching reads and can capture a shelf tag as another side',()=>{
 for(const s of examplesByMode.food){
  const next=liveLens([]),text=samples[s];
  assert.equal(next(text,'food').done,false,s);
  assert.equal(next(text,'food').done,true,s);
 }
 const readNext=liveLens([],true);
 assert.equal(readNext('$2.99','food').done,false);
 assert.equal(readNext('$2.99','food').done,true);
 const row={item:1,side:1,firstMode:'food',mode:'food',elapsedMs:2000,itemMs:2000,
  readyMs:150,snapMs:null,frames:3,retries:1,retake:false,outcome:'saved'};
 assert.ok(validReport(makeReport([row],false,randomUUID())));
 assert.match(scanInsights([row]).join(' '),/Food/);
});

test('a pending notice lookup defers the grade, and a logo alone cannot convict a maker',()=>{
 const coded=read('Starbucks Ground Coffee UPC 036000291452');
 const pending=foodGuide(coded,null);
 assert.equal(pending.tier,'!');
 assert.ok(!pending.lead);
 const logo=labelResult('',[],null,'Starbucks');
 const guide=foodGuide(logo,policy);
 assert.equal(guide.tier,'?');
 assert.equal(guide.records.length,0);
});
