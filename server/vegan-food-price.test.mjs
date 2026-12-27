import test from 'node:test';
import assert from 'node:assert/strict';
import {readFoodPrice as read,compareFoodPrices as compare} from '../client/src/utils/foodPrice.js';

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
