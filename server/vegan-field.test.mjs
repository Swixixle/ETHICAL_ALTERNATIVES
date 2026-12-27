import test from 'node:test';
import assert from 'node:assert/strict';
import {labelResult,liveLens,correctLabel,samples,priorities,makerQuestion} from '../client/src/utils/labelLens.js';
import {incompatible,combinePanels,sameSide} from '../client/src/utils/scanPanels.js';
import {packageIds,recallResults} from '../client/src/utils/recallLens.js';
import {enhancePrint} from '../client/src/utils/scanVision.js';

const sides=(...labels)=>combinePanels(labels.map(t=>labelResult(t)));
const lotCode='A1B-2',upc='036000291452';
const fda={upcs:[upc],url:'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/test-product'};
const usda={upcs:[],lots:[lotCode],establishments:['12345A'],url:'https://content.govdelivery.com/accounts/USFSIS/bulletins/ff12345'};
const sample={publicNotices:{usda:{notices:[usda]},fda:{notices:[fda]}}};
const match=(result,policy=sample)=>recallResults(result,policy).matches;
test('selected bilingual terms keep the original text and scope of a trace warning',()=>{
 const r=labelResult(samples.Bilingual);
 assert.equal(r.text,samples.Bilingual);
 assert.deepEqual(r.ingredients.map(i=>i.key),['gluten','milk','palm','peanut']);
 assert.match(priorities(r,['peanut'])[0].label,/traces/);
 assert.ok(r.glosses.some(g=>g.meaning==='may contain'));
 const f=labelResult('Ingrédients: lait d’avoine. Peut contenir des traces de lait.');
 assert.equal(f.analysis.status,'unknown');
 assert.deepEqual(f.analysis.traces,['milk']);
 assert.ok(!labelResult('Ingredientes: leche de almendra.').ingredients.some(i=>i.key==='milk'));
});
test('negations, plurals and non-vegan wording stay scoped in both languages',()=>{
 for(const t of ['Sans lait ni œufs','Ne contient pas de lait ni d’œufs','Sin leche ni huevos']){
  const r=labelResult(t);
  assert.deepEqual(r.ingredients,[],t);
  assert.equal(r.analysis.status,'unknown',t);
 }
 for(const t of ['No es vegan','No es vegana','Pas vegan','Non végane']){
  assert.equal(labelResult(t).analysis.status,'uncertain',t);
 }
 assert.equal(labelResult('Ingrédients: miel, beurre').analysis.status,'animal');
 assert.equal(labelResult('100% cuero').analysis.status,'animal');
 assert.equal(labelResult('Vegan. 100% cuir').analysis.status,'animal');
});
test('care panels retain the measured body blend and hold mismatched percentages',()=>{
 const r=sides('Composition: 65% poliéster 35% algodón','Machine wash cold.');
 assert.equal(r.materials.find(m=>m.key==='synthetic').term,'65% listed plastic fibers');
 assert.ok(r.materials.some(m=>m.key.startsWith('care-')));
 const conflict=sides('65% polyester 35% cotton','100% cotton');
 assert.ok(!conflict.materials.some(m=>m.key==='synthetic'));
 assert.ok(conflict.materials.some(m=>m.key==='blend-incomplete'));
});
test('cross-panel warnings cannot qualify another side or override a conflicting vegan slogan',()=>{
 const r=sides('Vegan','Ingredients: whey. May contain eggs.','Ingredients: whey.');
 assert.equal(r.analysis.status,'animal');
 assert.equal(r.analysis.hits.length,1);
 assert.deepEqual(r.analysis.traces,['eggs']);
 assert.equal(r.sides.length,3);
 for(const q of ['May contain','Free from','Sin','Sans','Peut contenir du','Puede contener trazas de']){
  assert.ok(sides('Vegan. '+q,'milk').boundary,q);
 }
 assert.ok(!sides('May contain milk','Ingredients: oats').boundary);
});
test('keep the product heading for a question but never add raw text from the second side',()=>{
 const r=sides('Clarifying shampoo','Ingredients: glycerin. Order ABC4223');
 assert.match(makerQuestion(r),/shampoo.*glycerin/i);
 assert.doesNotMatch(makerQuestion(r),/ABC4223/);
 assert.equal(combinePanels([r.sides[0]]),r.sides[0]);
 assert.equal(combinePanels([]),null);
});
test('different products, brands and conflicting codes cannot silently share a result',()=>{
 assert.ok(sides('Nike black hoodie','Shampoo\nIngredients: milk').mixed);
 assert.ok(sides('Nike hoodie','Adidas hoodie').mixed);
 assert.ok(!sides('Black hoodie','Hoodie').mixed);
 assert.ok(!incompatible({...labelResult('hoodie'),visual:true},labelResult('Shampoo')));
 assert.ok(sides('UPC '+upc,'UPC 840059614922').mixed);
 assert.ok(!sides('UPC '+upc,'EAN 0'+upc).mixed);
});
test('only validated product identifiers on the expected agency host can surface',()=>{
 const r=labelResult('EAN 0'+upc);
 assert.equal(match(r)[0].agency,'FDA');
 assert.deepEqual(match(labelResult('Phone: '+upc)),[]);
 assert.deepEqual(match(labelResult('UPC 036000291453')),[]);
 assert.deepEqual(match(r,null),[]);
 for(const url of [usda.url,fda.url+'?bad',fda.url.replace('gov','gov.example.com')]){
  assert.deepEqual(match(r,{publicNotices:{fda:{notices:[{...fda,url}]}}}),[]);
 }
});
test('text correction preserves independent barcode detection, discards edited OCR codes',()=>{
 const r=correctLabel(labelResult('Body wash',[],upc),'Shampoo');
 assert.equal(match(r).length,1);
 const corrected=correctLabel(labelResult('UPC '+upc),'Shampoo');
 assert.equal(match(corrected).length,0);
});
test('USDA requires an exact lot and establishment pair from the same notice',()=>{
 const lot='Lot code '+lotCode,plant='EST. 12345-A';
 assert.equal(match(sides(lot,plant))[0].agency,'USDA');
 assert.equal(match(labelResult(lot+' · '+plant))[0].method,'Lot and establishment');
 for(const text of [lot,plant,lot+'X '+plant,lot+' A '+plant,lot+' to ABC '+plant,lot+' '+plant+'6',
   lot+' '+plant+' to 40005',lot+' '+plant+' EST 1345',lot+' '+plant+' LOT 5555']){
  assert.deepEqual(match(labelResult(text)),[],text);
 }
 assert.deepEqual(match(sides('Shampoo '+lot,'Hoodie '+plant)),[]);
 assert.deepEqual(packageIds('Est. P-1234').plants,['P1234']);
});
test('deduplicate USDA matches and show how the notice was found',()=>{
 const r=labelResult('UPC '+upc+'\nLot '+lotCode+'\nEST. 12345-A');
 const found=match(r,{publicNotices:{usda:{notices:[{...usda,upcs:[upc]}]}}});
 assert.equal(found.length,1);
 assert.equal(found[0].method,'Barcode, lot and establishment');
});
test('live reads of the USDA mark require a repeat, including after a view change',()=>{
 const read=liveLens([]);
 assert.ok(!read('EST. 12345-A','company').done);
 assert.ok(!read('EST. 12345-A','ingredients').done);
 assert.ok(read('EST. 12345-A','ingredients').done);
});
test('even out variable illumination and enhance both print polarities',()=>{
 const make=values=>new Uint8ClampedArray(values.flatMap(v=>[v,v,v,255]));
 for(const delta of [-35,35]){
  const data=make([100+delta,100,180+delta,180]);
  enhancePrint(data,make([100,100,180,180]));
  assert.equal(data[0],data[8]);
  assert.equal(data[4],data[12]);
  assert.ok(data[4]-data[0]>=150);
  assert.equal(data[3],255);
 }
});

test('adding a side can finish on a different kind of evidence without extra taps',()=>{
 for(const [mode,text] of [['company','Ingredients: water, oats'],['materials','May contain milk.'],['vegan','Machine wash cold.']]){
  const read=liveLens([],true);
  assert.ok(!read(text,mode).done);
  assert.ok(read(text,mode).done,mode);
 }
});
test('avoid counting the panel still in front of the camera twice',()=>{
 const r=sides('SHAMPOO','Ingredients: glycerin, water');
 assert.ok(sameSide(r,labelResult('Ingredients: glycerin,\nwater')));
 assert.ok(!sameSide(r,labelResult('Ingredients: glycerin, water. May contain milk.')));
 assert.ok(!sameSide(r,labelResult('SHAMPOO',[],upc)));
});
