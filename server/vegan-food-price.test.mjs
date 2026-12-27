import test from 'node:test';
import assert from 'node:assert/strict';
import {readFoodPrice as read,readShelfPrice as shelf,compareFoodPrices as compare} from '../client/src/utils/foodPrice.js';

test('one explicit package price and quantity may come from two label panels',()=>{
 const r=read('Dark chocolate\nNet wt. 8 oz\n$4.00');
 assert.equal(r.price,4);
 assert.equal(r.perUnit,0.5);
 assert.equal(r.label,'$4.00 for 8 oz · $0.50 per oz');
 assert.equal(r.printed,false);
 assert.equal(read('$4.00\nCoffee 1 pound').unit,'lb');
 assert.equal(read('Coffee $4.00 500 g').label,'$4.00 for 500 g · $0.80 per 100 g');
});

test('US weight and volume support comparable metric and imperial amounts',()=>{
 assert.match(compare(read('$2.00 8 oz'),read('$8.00 1 lb')),/50% less per oz/);
 assert.match(compare(read('$3.00 250 g'),read('$8.00 1 kg')),/50% more per 100 g/);
 assert.match(compare(read('$2.00 500 ml'),read('$4.00 1 L')),/Same price/);
 assert.match(compare(read('$1.00 16 fl oz'),read('$4.00 1 L')),/47% less per fl oz/);
 assert.match(compare(read('$1.00 28.35g'),read('$1.00 1oz')),/Under 1%/);
});

test('printed unit prices stay distinct from package totals',()=>{
 assert.equal(read('$0.25/oz').printed,true);
 assert.equal(read('$0.25/oz').label,'$0.25 per oz');
 assert.equal(read('$0.80/100g').label,'$0.80 per 100 g');
 assert.equal(read('$1.99 per lb').unit,'lb');
 assert.equal(read('$0.12 / fl. oz.').unit,'fl oz');
 assert.match(compare(read('$0.25 per oz'),read('$8.00 1 lb')),/50% less/);
});

test('only an explicit egg context supports counts',()=>{
 assert.equal(read('Eggs 12 ct $3.00').perUnit,0.25);
 assert.equal(read('12 large eggs $3.00').quantity,12);
 assert.equal(read('Eggs 1 dozen $3.00').quantity,12);
 assert.match(compare(read('18 eggs $4.50'),read('12 eggs $6.00')),/50% less per egg/);
 assert.equal(read('$3.00 12 count'),null);
});

test('ambiguous package or promotion wording never creates a price',()=>{
 for(const text of [
  '',null,'Coffee 3.00 12oz','Coffee $3.00','12 oz $3','12oz $3.0','12oz $3.011','12 oz $0.00',
  '$2.00 8 oz\n$4.00 12oz','$2.00 8oz 2.99','$3.00 10 oz 20 oz','$3.00 1/2 lb','$3.00 1 1/2 lb',
  '$4.00 1,200 g','$4.00 2 x 8oz','2/$4.00 8 oz','2 for $3.00 8 oz','2-pack 8 oz $4.00',
  '$4.00 8 oz now','$4.00 8 oz members','$4.00 8 oz coupon','Was $4.00 8 oz',
  '$3.00 Serving Size 2 oz','Nutrition Facts 120 g $2.49','Ingredients: sugar 10 g $3.00',
  'Shampoo 16 fl oz $8.00','12 oz dish soap $5.00','Laundry detergent 4 L $12.50',
  'Pet food 5 lb $5.00','CAN $2.00 8oz CAD','€2.50 1 kg','$2.00 per pack 8oz'
 ])assert.equal(read(text),null,text);
});

test('missing data and incompatible price bases suppress comparison entirely',()=>{
 const price=read('$4.00 12 oz');
 for(const other of [null,undefined,{},read('$3.00 12 fl oz'),read('12 eggs $2.00'),{...price,perUnit:0}]){
  assert.equal(compare(price,other),'');
  assert.equal(compare(other,price),'');
 }
});

test('matching sizes on the product and the shelf describe one package',()=>{
 for(const [a,b,expected] of [
  ['Coffee Net wt 12 oz','Coffee 12 ounces $6.99','12 oz $6.99'],
  ['12 Grade A large eggs','12 ct $3.50','12 eggs $3.50'],
  ['Eggs 1 dozen','12 count $3.50','12 eggs $3.50'],
  ['Oat milk 32 fluid ounces','32 FL. OZ. $3.99','32 fl oz $3.99'],
  ['100% Arabica coffee 340g','$6.99','340g $6.99'],
  ['Whole milk 1 L','$2.00','1 l $2.00']
 ]){
  assert.deepEqual(shelf([a,b]),read(expected),a);
  assert.deepEqual(shelf([b,a]),read(expected),a);
 }
 assert.equal(read('Coffee 12 oz 12 oz $6.99'),null);
});

test('co-printed US and metric sizes must agree within rounding',()=>{
 assert.deepEqual(shelf(['Coffee 12 oz (340 g)','12 oz $6.99']),read('12 oz $6.99'));
 assert.deepEqual(shelf(['Coffee 1 lb (454g)','$9.99']),read('1 lb $9.99'));
 assert.deepEqual(shelf(['Soda 12 fl oz (355 mL)','355 mL $1.99']),read('12 fl oz $1.99'));
 for(const a of ['12 oz (345g)','12 oz (340.6g)','12 oz (340ml)','12 oz (340g) 16 oz','12 oz or 340g','12 oz 12 oz']){
  assert.equal(shelf([a,'$6.99']),null,a);
 }
});

test('a printed rate stays a rate even with package sizes present',()=>{
 for(const [a,b,rate] of [
  ['Coffee 12 oz','Unit price $0.50/oz','$0.50/oz'],
  ['Coffee 12 oz','12 oz $6.00 per lb','$6.00 per lb'],
  ['Eggs 1 dozen','12 ct $0.25/egg','Eggs $0.25/egg'],
  ['Soda 1 L','1L $0.20/100ml','$0.20/100ml']
 ])assert.deepEqual(shelf([a,b]),read(rate),a);
 assert.equal(read('12 oz $0.50/oz'),null);
});

test('one total and rate on one tag must agree to the printed cent',()=>{
 for(const [a,b,expected] of [
  ['Coffee 12 oz','12 oz $6.99 Unit price: $0.58/oz','12 oz $6.99'],
  ['Coffee 12 oz (340g)','$0.58 per ounce\n$6.99','12 oz $6.99'],
  ['Coffee','Coffee 1 lb $8.00 $0.50/oz','1 lb $8.00'],
  ['Eggs 1 dozen','12 ct $3.00 ($0.25/egg)','12 eggs $3.00'],
  ['Oat milk 1 L','Unit price $0.30/100ml | $2.99','1 L $2.99'],
  ['Oats 8 oz','$1.00 $0.13/oz','8 oz $1.00']
 ])assert.deepEqual(shelf([a,b]),read(expected),b);
 assert.equal(read('12 oz $6.99 $0.58/oz'),null);
 for(const tag of [
  '$6.99 $0.59/oz','$6.99 $0.58/fl oz','$6.99 $0.58','$6.99 $0.58/oz $4.99',
  '$6.99 $0.58/oz member price','Sale $6.99 $0.58/oz','16 oz $6.99 $0.58/oz',
  'Unit price $6.99 $0.58/oz','$6.99 $0.58/oz serving','2 for $6.99 $0.58/oz',
  '$6.99 $0.58/oz 7.99','Dish soap $6.99 $0.58/oz','$6.99/lb $0.58/oz'
 ])assert.equal(shelf(['Coffee 12 oz',tag]),null,tag);
 assert.equal(shelf(['Coffee $6.99 $0.58/oz']),null);
 assert.equal(shelf(['Coffee 12 oz','$6.99','$0.58/oz']),null);
 assert.equal(shelf(['Coffee 12 oz','$6.99 $0.58/oz','$6.99']),null);
 assert.equal(shelf(['Oats 8 oz','$1.00 $0.12/oz']),null);
});

test('standalone lot and UPC identifiers never supply or replace a size',()=>{
 const panels=['Coffee 12 oz','12 oz $6.99 $0.58/oz'];
 assert.deepEqual(shelf([...panels,'LOT 26243','UPC 012345678901']),read('12 oz $6.99'));
 assert.equal(shelf(['LOT 26243','$6.99']),null);
 assert.equal(shelf([...panels,'LOT 26243 $5.00']),null);
 assert.equal(shelf([...panels,'UPC 012345678901 16 oz']),null);
});

test('back panels cannot supply package size or hide price conditions',()=>{
 const back='Nutrition facts. Serving size 1 cup (240 ml) 100 calories. Ingredients milk.';
 assert.deepEqual(shelf(['Milk 1 L',back,'Milk 1 L $3.00']),read('1 L $3.00'));
 assert.deepEqual(shelf(['Coffee 12 oz\nIngredients ground coffee','$6.99']),read('12 oz $6.99'));
 assert.equal(shelf(['8 oz serving size','$2.99']),null);
 assert.equal(shelf(['Coffee 12 oz Nutrition facts','16 oz $4.00']),null);
 assert.equal(shelf(['Coffee 12 oz','12 oz | $6.99']).price,6.99);
 for(const p of [[back,'$3.00'],['Serving size 8 oz','$3.00'],['Nutrition facts 50 g $3.00'],['Coffee 12oz','Ingredients coffee. Member price','$6.99'],['Coffee 12oz','Ingredients coffee $5.99','$6.99']]){
  assert.equal(shelf(p),null,JSON.stringify(p));
 }
});

test('conflicts and partial readings never become a shelf comparison',()=>{
 for(const p of [
  {},null,[],[null],['Coffee 12 oz','6.99'],['Coffee 12 oz','16 oz $6.99'],
  ['Coffee 12 oz','340 g $6.99'],['Coffee 12 oz','12 fl oz $6.99'],
  ['18 eggs','12 ct $4.99'],['12 ct','$4.99'],['Coffee 12 oz','$0.10/fl oz'],
  ['Coffee 12 oz','$6.99','$6.99'],['Coffee 12 oz','$6.99','$0.50/oz'],
  ['Coffee 12 oz','2 for','$6.99'],['Coffee 12 oz','coupon','$6.99'],
  ['Coffee 12 oz','Was 7.99','$6.99'],['Dish soap 12 oz','12 oz $4.00'],
  ['Milk 1 gal','1 L $4.49'],['Milk 1L','2 qt $4.49'],['Coffee 12 oz','Unit price $0.50'],
  ['Coffee 12','oz $6.99'],['Coffee 12 oz $','6.99'],['Coffee 12 oz','$0.50','per oz'],
  ['12 oz','2 x 12 oz $6.99'],['Coffee 12 oz','12 oz $6.99 8.99']
 ])assert.equal(shelf(p),null,JSON.stringify(p));
});
