import test from 'node:test';
import assert from 'node:assert/strict';
import {
  samples, rules, validRules, readRules, writeRules, labelResult, priorities, profileOption,
  makerQuestion, codeNotices, liveLens
} from '../client/src/utils/labelLens.js';

const upc='840059614922';
const profiles=[{name:'Northwind',slug:'northwind'}];
const keys=notes=>notes.map(row=>row.key);

test('preferences persist only recognized choices, deduplicate and clear on reset',()=>{
  const data=new Map();
  const store={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  assert.deepEqual(readRules(store),[]);
  const input=['milk','strict','milk','__proto__','person@example.invalid',null];
  assert.equal(writeRules(input,store),true);
  assert.equal(data.size,1);
  const [key,value]=[...data][0];
  assert.deepEqual(JSON.parse(value).sort(),['milk','strict']);
  assert.deepEqual(readRules(store).sort(),['milk','strict']);
  data.set(key,'["soy","soy","toString","unknown"]');
  assert.deepEqual(readRules(store),['soy']);
  assert.equal(writeRules([],store),true);
  assert.equal(data.size,0);
});

test('blocked storage and damaged profiles do not break scanning',()=>{
  const deny=()=>{throw Error('storage blocked')};
  const store={getItem:deny,setItem:deny,removeItem:deny};
  assert.deepEqual(readRules(store),[]);
  assert.equal(writeRules(['strict'],store),false);
  assert.equal(writeRules([],store),false);
  for(const value of ['{','null','"milk"','{"milk":true}']){
    assert.deepEqual(readRules({getItem:()=>value}),[]);
  }
  assert.deepEqual(validRules('milk'),[]);
});

test('watches distinguish direct mentions, trace warnings and strict uncertainty',()=>{
  const cookies=labelResult(samples.Cookies);
  assert.deepEqual(priorities(cookies,[]),[]);
  const rows=priorities(cookies,['strict','milk','peanut','fish']);
  assert.equal(rows.length,3);
  assert.equal(rows[0].label,rules.strict);
  assert.match(rows[0].detail,/caseinate/i);
  const milk=rows.find(r=>r.label.startsWith(rules.milk));
  assert.match(milk.detail,/caseinate/i);
  assert.doesNotMatch(milk.label,/trace/i);
  assert.match(rows.find(r=>r.label.startsWith(rules.peanut)).label,/trace/i);
  const strict=text=>priorities(labelResult(text),['strict'])[0].detail;
  assert.match(strict(samples.Shampoo),/glycerin/i);
  assert.match(strict(samples['Oat drink']),/claim/i);
  assert.match(strict('100% cotton'),/unverified/i);
});

test('label results separate company headings, composition, care, origin and contextual questions',()=>{
  assert.equal(labelResult('NORTHWIND\nIngredients: oats',profiles).brand,'Northwind');
  assert.equal(labelResult('Ingredients: oats, Northwind',profiles).brand,'');
  const care=labelResult(samples['Care tag']);
  assert.ok(keys(care.materials).includes('blend'));
  assert.ok(keys(care.materials).some(k=>k.startsWith('care-')));
  assert.ok(care.origin.some(r=>/Portugal/.test(r.term)));
  assert.deepEqual(care.ingredients,[]);
  const supplement=labelResult(samples.Supplement);
  assert.ok(keys(supplement.supplement).includes('blend'));
  assert.deepEqual(supplement.menu,[]);
  assert.ok(keys(labelResult(samples.Wine).menu).includes('fining'));
  assert.ok(keys(labelResult(samples.Menu).menu).includes('sauce'));
  assert.match(labelResult('Cruelty-free').testing,/unverified/i);
  assert.doesNotMatch(labelResult('Not cruelty-free').testing,/cruelty.free/i);
});

test('a symbol or decoded barcode cannot establish ingredients, sourcing or a vegan claim',()=>{
  const result=labelResult('',profiles,upc,'Milk & Honey');
  assert.equal(result.mark,'Milk & Honey');
  assert.equal(result.brand,'');
  assert.deepEqual(result.codes,[upc]);
  assert.deepEqual(result.ingredients,[]);
  assert.deepEqual(result.materials,[]);
  assert.deepEqual(result.origin,[]);
  assert.equal(result.analysis.status,'unknown');
  assert.deepEqual(priorities(result,['milk','egg']),[]);
  const text=labelResult('NORTHWIND\nIngredients: oats',profiles,'vegan milk','Silk');
  assert.equal(text.mark,'');
  assert.equal(text.brand,'Northwind');
  assert.equal(text.analysis.status,'unknown');
  assert.deepEqual(text.codes,[]);
});

test('maker questions ask about the unresolved term while excluding identifying label details',()=>{
  const question=makerQuestion(labelResult('Shampoo order 7824\nIngredients: glycerin, salt.\nContact: alex@example.invalid\nUPC '+upc));
  assert.match(question,/shampoo/i);
  assert.match(question,/glycerin/i);
  assert.match(question,/source/i);
  assert.doesNotMatch(question,/7824|alex|example|840059|order|salt/i);
  assert.doesNotMatch(makerQuestion(labelResult('John Smith Shampoo\nIngredients: glycerin')),/john|smith/i);
  assert.match(makerQuestion(labelResult('Gentle Shampoo\nIngredients: glycerin')),/gentle shampoo/i);
  const generic=makerQuestion(labelResult('Not vegan. Nike black hoodie'));
  assert.doesNotMatch(generic,/not vegan/i);
  assert.match(generic,/processing aids/i);
  assert.match(generic,/test/i);
});

test('barcode notices match padded GTINs once and exclude wrong codes and unofficial links',()=>{
  const valid={upcs:['00'+upc],url:'https://www.cpsc.gov/Recalls/2026/example'};
  const data={notices:[valid,null,{url:valid.url},{...valid,upcs:[Number(upc)]},{...valid,upcs:['840059615370']},
    {...valid,url:'https://www.cpsc.gov.example.invalid/Recalls/'},
    {...valid,url:'http://cpsc.gov/Recalls/'}]};
  const codes=labelResult(samples['UPC example'],profiles,upc).codes;
  assert.deepEqual(codes,[upc]);
  assert.deepEqual(codeNotices(codes,data),[valid]);
  assert.deepEqual(codeNotices([],data),[]);
  assert.deepEqual(codeNotices(codes,null),[]);
  assert.deepEqual(codeNotices(codes,{notices:{}}),[]);
  assert.deepEqual(labelResult('UPC 840059614923').codes,[]);
});

test('each lens stops on repeated relevant evidence including company marks and codes',()=>{
  for(const [mode,text,code,mark] of [
    ['company','Northwind'], ['company','',upc], ['company','','','Silk'],
    ['ingredients',samples.Cookies], ['ingredients',samples.Supplement],
    ['materials',samples['Care tag']], ['vegan',samples.Chocolate], ['vegan',samples.Wine]
  ]){
    const read=liveLens(profiles);
    assert.equal(read(text,mode,'',code,mark).done,false,mode);
    assert.equal(read(text,mode,'',code,mark).done,true,mode);
  }
});

test('switching lenses starts a fresh count and excludes animal evidence from the old view',()=>{
  const read=liveLens(profiles);
  assert.equal(read('Ingredients: milk','vegan').done,false);
  const next=read('Ingredients: wheat','ingredients');
  assert.equal(next.done,false);
  assert.deepEqual(keys(next.result.ingredients),['gluten']);
  assert.equal(read('Ingredients: wheat','ingredients').done,true);
  const repeat=liveLens(profiles);
  assert.equal(repeat(samples.Chocolate,'ingredients').done,false);
  assert.equal(repeat(samples.Chocolate,'vegan').done,false);
  assert.equal(repeat(samples.Chocolate,'vegan').done,true);
});

test('a different ingredient list restarts the count while a vegan conflict stays visible',()=>{
  const read=liveLens(profiles);
  assert.equal(read('Ingredients: milk','ingredients').done,false);
  const changed=read('Ingredients: oats','ingredients');
  assert.equal(changed.done,false);
  assert.deepEqual(changed.result.ingredients,[]);
  assert.equal(read('Ingredients: oats','ingredients').done,true);
  const vegan=liveLens(profiles);
  vegan('Ingredients: milk','vegan');
  const conflict=vegan('Suitable for vegans','vegan');
  assert.equal(conflict.result.conflict,true);
  assert.equal(conflict.done,true);
});

test('even a blank frame after a lens switch resets the count',()=>{
  const read=liveLens(profiles);
  assert.equal(read(samples.Chocolate,'vegan').done,false);
  assert.equal(read('','company').done,false);
  assert.equal(read(samples.Chocolate,'vegan').done,false);
  assert.equal(read(samples.Chocolate,'vegan').done,true);
});

test('a care instruction below the blend cannot change the shopping category',()=>{
 const r=labelResult('BLACK SWEATSHIRT\nBody: 65% polyester 35% cotton\nMachine wash cold. Do not bleach.\nMade in Portugal');
 assert.equal(r.item,'black sweatshirt');
 assert.ok(r.materials.some(row=>row.term==='65% listed plastic fibers'));
 assert.equal(labelResult('Body wash\nIngredients: water, glycerin').item,'body wash');
});
test('Ingredients stops on common uncertain and animal sources even without a list heading',()=>{
 const read=liveLens([]);
 for(const term of ['glycerin','gelatin']){
  assert.equal(read(term,'ingredients').done,false);
  const next=read(term,'ingredients');
  assert.equal(next.done,true);
  assert.ok(next.result.additional.some(n=>n.term===term));
 }
});
test('a company guess never confirms itself from a subsequent unrelated panel',()=>{
 const read=liveLens(profiles);
 read('Northwind','company');
 const next=read('Ingredients: oats','company');
 assert.equal(next.done,false);
 assert.equal(next.result.brand,'');
});

test('a vegan statement never satisfies other personal rules on its own',()=>{
 const soap={product:{category:'household',sku_id:'dr-bronners:baby-unscented-pure-castile-bar-soap'}};
 const shampoo={product:{category:'household',sku_id:'ethique:clarifying-shampoo-bar'}};
 const food={product:{category:'food',sku_id:'vegan-oat-bar'}};
 assert.match(profileOption(soap,['fragrance']).note,/palm oil/);
 assert.equal(profileOption(soap,['fragrance','palm']),undefined);
 assert.equal(profileOption(shampoo,['fragrance']),undefined);
 assert.equal(profileOption(food,['strict','milk']),undefined);
 assert.ok(profileOption(food,['strict']));
});
