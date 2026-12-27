import test from 'node:test';
import assert from 'node:assert/strict';
import {foodLibrary} from './food-library.mjs';

const article='https://www.fooddive.com/news/pepsico-walmart-price-fixing-class-action-lawsuit/808485/';
const recall='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/frito-lay-issues-limited-recall-tostitos-cantina-traditional-yellow-corn-tortilla-chips-undeclared';
const dough='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-limited-quantity-edible-chocolate-chip-cookie-dough-tubs';
const archive=(slug,...items)=>new Map([[slug,{items}]]);
const row=(url,entity)=>({url,entity});

test('archive link requires both the named actor and exact reviewed source',()=>{
 const {entries}=foodLibrary(archive('pepsico',
  row(article,'PepsiCo, Inc. and affiliates'),row(article,'Pepsi Beverages Company'),
  row(article,'Frito-Lay, Inc.'),row(recall,'PepsiCo'),row(dough,'Nestlé USA'),
  row(article+'?example=1','PepsiCo'),row(article.replace('fooddive.com','fooddive.com.fake.org'),'PepsiCo'),
  row('javascript:alert(1)','PepsiCo'),null));
 assert.deepEqual(entries,{});
 assert.deepEqual(foodLibrary(new Map()),{version:1,entries:{}});
 assert.deepEqual(foodLibrary(archive('amazon',row(article,'PepsiCo'))).entries,{});
});

test('only reviewed publisher metadata is exposed, with publication date and original actor',()=>{
 const {entries}=foodLibrary(archive('pepsico',
  row(recall,'Frito Lay Inc.'),
  {...row(article,'PepsiCo'),date:'2024-12-15',category:'regulatory_and_legal',outcome:'private',round:3},
  row(article,'PEPSICO, INC.'),row(recall,'Frito-Lay')));
 assert.deepEqual(entries.pepsico,[
  {actor:'PepsiCo, Inc.',topic:'Pricing lawsuit allegations',date:'2025-12-22',source:'Food Dive',url:article},
  {actor:'Frito-Lay, Inc.',topic:'Tostitos recall notice',date:'2025-03-27',source:'FDA',url:recall}
 ]);
});

test('accent normalization preserves the difference between the parent and US business',()=>{
 assert.deepEqual(foodLibrary(archive('nestle',row(dough,'Nestlé S.A.'))).entries,{});
 const {entries}=foodLibrary(archive('nestle',row(dough,'Nestle USA, Inc.')));
 assert.equal(entries.nestle[0].actor,'Nestlé USA, Inc.');
});
