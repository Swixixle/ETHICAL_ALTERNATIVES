import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../client/src/utils/scanCatalog.js';
import {screeningIds} from '../client/src/utils/productLedger.js';
import {veganProof} from '../client/src/utils/veganProof.js';
import {
  checkLabel, liveLabels, productContext, replacementIdea, sampleLabels, shoppingLinks, veganMatches
} from '../client/src/utils/veganScan.js';

test('sample labels separate direct ingredients, uncertain origins and trace warnings',()=>{
  const chocolate=checkLabel(sampleLabels.Chocolate);
  assert.equal(chocolate.item,'chocolate');
  assert.equal(chocolate.analysis.status,'animal');
  assert.ok(chocolate.analysis.hits.some(h=>h.term==='milk'));
  assert.equal(replacementIdea(chocolate).query,'dairy alternatives');

  const hoodie=checkLabel(sampleLabels.Hoodie);
  assert.equal(hoodie.item,'black hoodie');
  assert.equal(hoodie.analysis.status,'animal');
  assert.ok(hoodie.panel);
  assert.match(replacementIdea(hoodie).tip,/cotton|hemp/i);

  const shampoo=checkLabel(sampleLabels.Shampoo);
  assert.equal(shampoo.analysis.status,'uncertain');
  assert.ok(shampoo.analysis.ambiguous.some(h=>h.term==='glycerin'));
  assert.equal(replacementIdea(shampoo),null);

  const oats=checkLabel(sampleLabels['Oat drink']);
  assert.equal(oats.item,'oat milk');
  assert.equal(checkLabel('Oat milk chocolate').item,'chocolate');
  assert.equal(new URL(shoppingLinks(oats.item)[1][1]).searchParams.get('query'),'vegan oat milk near me');
  assert.equal(oats.analysis.status,'claimed');
  assert.deepEqual(oats.analysis.traces,['milk']);
  assert.deepEqual(oats.analysis.hits,[]);
  assert.equal(replacementIdea(oats),null);
});

test('only a fixed product description reaches external search links',()=>{
  const raw='Nike black wool hoodie Order 9241 pat@example.invalid\nShell: 80% cotton, 20% merino wool.';
  assert.deepEqual(productContext(raw),{brand:'Nike',item:'black hoodie'});
  const links=shoppingLinks(checkLabel(raw).item).map(([,href])=>new URL(href));
  assert.equal(links.length,2);
  assert.equal(links[0].searchParams.get('q'),'vegan black hoodie');
  assert.equal(links[1].searchParams.get('query'),'vegan black hoodie near me');
  for(const url of links){
    assert.equal(url.protocol,'https:');
    assert.equal(url.hostname,'www.google.com');
    assert.doesNotMatch(decodeURIComponent(url.href),/pat|9241|nike|cotton|wool|merino|order/i);
  }
  for(const raw of ['Ingredients: milk chocolate, sugar','Prescription cream','ZZ-9241 pat@example.invalid']){
    assert.deepEqual(shoppingLinks(checkLabel(raw).item),[]);
  }
  const tag=checkLabel('Shell: 90% wool, 10% nylon');
  assert.equal(tag.item,'');
  assert.equal(replacementIdea(tag).query,'cotton or hemp knitwear');
  const fallback=shoppingLinks(replacementIdea(tag).query);
  assert.equal(new URL(fallback[0][1]).searchParams.get('q'),'vegan cotton or hemp knitwear');
  assert.deepEqual(shoppingLinks(raw),[]);
  assert.deepEqual(shoppingLinks('black hoodie pat@example.com'),[]);
  assert.equal(checkLabel('20% off').panel,false);
});

test('a visual suggestion only affects the search after two views, never the assessment',()=>{
  const scan=liveLabels();
  assert.equal(scan('','black sweatshirt').result,undefined);
  const view=scan('','black sweatshirt');
  assert.equal(view.result.item,'black sweatshirt');
  assert.equal(view.result.visual,true);
  assert.equal(view.result.analysis.status,'unknown');
  assert.equal(view.done,false);
  const sleeve=scan('50% cotton 50% merino wool');
  assert.equal(sleeve.result.item,'black sweatshirt');
  assert.equal(sleeve.result.analysis.status,'animal');
  assert.equal(sleeve.done,false);
  assert.equal(scan('50% cotton 50% merino wool').done,true);
  const other=liveLabels();
  other('','black sweatshirt');
  other('','black sweatshirt');
  assert.equal(other('Ingredients: cocoa, sugar').result.item,'');
});

test('tips and matches respect the product form',t=>{
  const policy=stocked(t,bar,'dr-bronners:baby-unscented-pure-castile-bar-soap');
  for(const name of ['chocolate milk','chocolate cake','chocolate shake','chocolate cookies','liquid hand soap']){
    assert.notEqual(productContext(name).item,'chocolate');
    assert.deepEqual(veganMatches(checkLabel(name),policy),[]);
  }
  assert.doesNotMatch(replacementIdea(checkLabel('Shampoo with honey')).tip,/syrup/);
});

test('front-to-back camera turns keep identity but assess only the current label',()=>{
  const scan=liveLabels();
  const front=scan('Nike BLACK HOODIE');
  assert.equal(front.done,false);
  assert.equal(scan('Nike BLACK HOODIE').done,false);
  const back=scan('Shell: 80% cotton, 20% wool');
  assert.equal(back.done,false);
  assert.equal(back.result.item,'black hoodie');
  assert.equal(back.result.brand,'Nike');
  assert.equal(back.result.analysis.status,'animal');
  assert.doesNotMatch(back.result.text,/Nike|hoodie/i);
  assert.equal(scan('Shell: wool 20% cotton 80%').done,true);
  const other=checkLabel('SHAMPOO',back.result);
  assert.equal(other.item,'shampoo');
  assert.equal(other.brand,'');
  assert.equal(other.analysis.status,'unknown');
});

test('repetition needs matching evidence and an actual panel for unknown results',()=>{
  const scan=liveLabels();
  for(let n=0;n<4;n++)assert.equal(scan('BLACK HOODIE').done,false);
  for(const done of [false,false,true])assert.equal(scan('Shell: 100% cotton').done,done);
  for(const example of ['Shampoo','Oat drink']){
    const read=liveLabels();
    assert.equal(read(sampleLabels[example]).done,false);
    assert.equal(read(sampleLabels[example]).done,true);
  }
  const animal=liveLabels();
  assert.equal(animal('Ingredients: milk').done,false);
  assert.equal(animal('Ingredients: honey').done,false);
  assert.equal(animal('Ingredients: honey, sugar').done,true);
});

test('a conflicting slogan cannot silently erase a previous animal ingredient',()=>{
  const scan=liveLabels();
  scan('Ingredients: milk powder');
  assert.equal(scan(' ').done,false);
  const stopped=scan('Suitable for vegans');
  assert.equal(stopped.done,true);
  assert.equal(stopped.conflict,true);
  assert.equal(stopped.result.conflict,true);
  assert.equal(stopped.result.analysis.status,'animal');
  assert.ok(stopped.result.analysis.hits.some(h=>h.term==='milk'));
});

const now=Date.parse('2026-12-27T12:00:00Z');
const black='harvest-and-mill:mens-organic-hoodie-sweatshirt-in-black';
const natural='harvest-and-mill:mens-organic-hoodie-sweatshirt-in-natural';
const cotton='known-supply:unisex-hoodie-black';
const bar='equal-exchange:organic-very-dark-chocolate-71-cacao';
const milk='equal-exchange:organic-milk-chocolate-43-cacao';
function stocked(t,...skus){
  // General catalog screening calls Date.now independently of the proof check.
  t.mock.method(Date,'now',()=>now);
  const checked_at=new Date(now).toISOString();
  const items={},ids=new Set();
  for(const sku of skus){
    const p=catalog.find(item=>item.sku_id===sku);
    assert.ok(p,sku);
    for(const id of screeningIds(p))ids.add(id);
    items[sku]={...p,status:{
      product_id:p.merchant_product_id,checked_at,availability:'available',link:'reachable',
      available_variants:p.eligible_variants,recall:'no_match',recall_checked_at:checked_at,
      recall_since:'2025-12-27',recall_source:p.category==='food'?'openfda':'cpsc'
    }};
  }
  return {items,treasury:{checked_at,status:'ok',checked_ids:[...ids]}};
}

test('hoodie swaps require the requested color, a different maker and specific evidence',t=>{
  const policy=stocked(t,black,natural,cotton);
  const options=label=>veganMatches(checkLabel(label),policy);
  const matches=options(sampleLabels.Hoodie);
  assert.deepEqual(matches.map(m=>m.product.sku_id),[black]);
  assert.equal(matches[0].proof,veganProof.find(r=>r.sku_id===black));
  assert.equal(matches[0].proof.scope,'line');
  assert.ok(options('Hoodie').some(m=>m.product.sku_id===natural));
  assert.deepEqual(options('Blue hoodie'),[]);
  assert.deepEqual(options('Harvest & Mill black hoodie'),[]);
  policy.items[black].status.availability='sold_out';
  assert.deepEqual(options(sampleLabels.Hoodie),[]);
});

test('food suggestions attach the item receipt and disappear without current screening',t=>{
  const policy=stocked(t,bar,milk);
  const label=checkLabel(sampleLabels.Chocolate);
  const matches=veganMatches(label,policy);
  assert.deepEqual(matches.map(m=>m.product.sku_id),[bar]);
  assert.equal(matches[0].proof.scope,'item');
  assert.equal(matches[0].proof.source,matches[0].product.product);
  assert.deepEqual(veganMatches(checkLabel('Equal Exchange milk chocolate'),policy),[]);
  assert.deepEqual(veganMatches(label,null),[]);
  policy.items[bar].status.recall='review';
  assert.deepEqual(veganMatches(label,policy),[]);
});
