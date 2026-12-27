// Run with node server/scan-tests.mjs. All images and profiles are synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scanPixels, scanSymbols } from '../client/src/utils/scanSymbols.js';
import { findBrands, suggestedItem } from '../client/src/utils/scanMatch.js';

import {tapBox,widerBox,wordAtTap} from '../client/src/utils/scanVision.js';

const profiles = [
  {slug: 'target', name: 'Target'},
  {slug: 'apple', name: 'Apple Inc.'},
  {slug: 'nike', name: 'Nike'},
  {slug: 'microsoft', name: 'Microsoft'},
  {slug: 'northwind', name: 'Northwind', parent: 'Sample Holdings', aliases: ['Sample Goods']},
];

test('ambiguous words need confirmation and do not match in ordinary sentences', () => {
  assert.deepEqual(findBrands(profiles, 'daily exercise target and an apple'), []);
  const hits = findBrands(profiles, 'Target');
  assert.deepEqual(hits.map(h => [h.slug, h.level]), [['target', 'possible']]);
  const both = findBrands(profiles, 'Nike and Microsoft');
  assert.deepEqual(both.map(h => h.slug).sort(), ['microsoft', 'nike']);
  assert.ok(both.every(h => h.level === 'possible'));
});

test('archived relationships and OCR corrections are tentative', () => {
  assert.deepEqual(findBrands(profiles, 'Sample Holdings'), []);
  assert.equal(findBrands(profiles, 'Sample Holdings', true)[0].level, 'possible');
  assert.equal(findBrands(profiles, 'Sample Goods')[0].level, 'possible');
  assert.equal(findBrands(profiles, 'Micr0soft')[0].level, 'possible');
});

test('item suggestions use a single unambiguous item and normalized descriptors', () => {
  for (const [input, expected] of [
    ['COTTON striped navy T-shirts', 'navy striped cotton t-shirt'],
    ['Ceramic coffee mug', 'ceramic mug'],
    ['trousers', 'pants'],
    ['running shoes and socks', ''],
    ['red or blue hoodie', ''],
    ['unrecognized item', ''],
    ['a'.repeat(300) + ' coat', ''],
  ]) assert.equal(suggestedItem(input), expected, input);
});

test('raw OCR text never appears in brand results or suggested shopping terms', () => {
  const secret = 'private-741@example.invalid Order ZX490';
  const text = 'Nike black hoodie ' + secret;
  assert.deepEqual(findBrands(profiles, text), findBrands(profiles, 'Nike black hoodie'));
  assert.equal(findBrands(profiles, text)[0].slug, 'nike');
  assert.equal(suggestedItem(text), 'black hoodie');
  assert.equal(suggestedItem(secret), '');
});

const W = 220;
const red = 0xcc0000, white = 0xffffff, black = 0x000000;
function expectMark(pixel, slug) {
  const data = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const rgb = pixel(x, y);
    data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], (y * W + x) * 4);
  }
  assert.deepEqual(scanPixels(data, W, W).map(h => h.slug), slug ? [slug] : []);
}

function ring(cx, cy, radius, core = true) {
  return (x, y) => {
    const r = Math.hypot(x - cx, y - cy) / radius;
    return (core && r <= 1 / 3) || (r >= 2 / 3 && r <= 1) ? red : white;
  };
}
function panes(left, top, size, gap, swap = false) {
  const colors = [0xf25022, 0x7fba00, 0x00a4ef, 0xffb900];
  if (swap) [colors[1], colors[2]] = [colors[2], colors[1]];
  return (x, y) => {
    const cell = d => d < 0 || d % (size + gap) >= size ? -1 : Math.floor(d / (size + gap));
    const col = cell(x - left), row = cell(y - top);
    return col < 0 || row < 0 || col > 1 || row > 1 ? white : colors[2 * row + col];
  };
}

test('missing crops, solid colors and block text provide no symbol hint', () => {
  assert.deepEqual(scanSymbols(null), []);
  assert.deepEqual(scanPixels(new Uint8Array(4), W, W), []);
  for (const color of [white, black, red, 0xffc400, 0x559900]) expectMark(() => color);
  const ok = ['1110101', '1010110', '1010100', '1010110', '1110101'];
  expectMark((x, y) => ok[Math.floor((y - 80) / 12)]?.[Math.floor((x - 68) / 12)] === '1' ? black : white);
});

test('bullseye needs a center dot and must be near the chosen area', () => {
  expectMark(ring(110, 110, 55), 'target');
  expectMark(ring(92, 106, 40), 'target');
  expectMark(ring(110, 110, 60, false));
  expectMark(ring(27, 28, 22));
});

test('four panes need gaps and the correct color order', () => {
  expectMark(panes(55, 55, 52, 5), 'microsoft');
  expectMark(panes(55, 55, 52, 0));
  expectMark(panes(55, 55, 52, 5, true));
});

test('conflicting shape hints cancel each other', () => {
  const left = ring(60, 105, 30), right = panes(124, 80, 31, 3);
  expectMark(left, 'target');
  expectMark(right, 'microsoft');
  expectMark((x, y) => x < 110 ? left(x, y) : right(x, y));
});

// Scan-line crossing parity for simple silhouette fixtures.
function polygon(points) {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [a, b] = points[i], [c, d] = points[j];
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
    }
    return inside ? black : white;
  };
}

test('a curved taper can suggest a mark, a straight check cannot', () => {
  expectMark(polygon([[46,80],[43,95],[45,105],[53,111],[66,113],[200,80],
    [68,140],[54,144],[42,144],[32,140],[24,132],[20,121],[23,109],[31,95]]), 'nike');
  expectMark(polygon([[20,132],[48,102],[61,117],[200,77],[60,145]]));
});

test('second pass must hit the tapped word, never a nearby label',()=>{
  const make=(text,x0,x1,confidence=90)=>({text,bbox:{x0,x1,y0:20,y1:65},confidence});
  const blocks=[{paragraphs:[{lines:[{words:[make('Microsoft',10,205),make('Nike',260,360),make('Northwind',380,520,40)]}]}]}];
  assert.equal(wordAtTap(blocks,104,36,profiles),'Microsoft');
  assert.equal(wordAtTap(blocks,293,60,profiles),'Nike');
  assert.equal(wordAtTap(blocks,210,31,profiles),'');
  assert.equal(wordAtTap(blocks,420,28,profiles),'');
  assert.equal(wordAtTap(blocks,302,70,profiles),'');
  assert.equal(wordAtTap([],302,70,profiles),'');
});
test('taps stay in bounds on portraits, panoramas and edges',()=>{
  for(const r of [.21,.5,1,1.5,3.3,5])for(const x of [0,.5,1])for(const y of [0,.5,1]){
    const p={x,y},a=tapBox(p,r),b=widerBox(p,r);
    for(const rect of [a,b]){
      assert(rect.x>=0&&rect.y>=0&&rect.x+rect.w<=1.00001&&rect.y+rect.h<=1.00001);
      assert(rect.x<=x&&rect.y<=y&&rect.x+rect.w>=x&&rect.y+rect.h>=y);
    }
    assert(a.w<b.w);
  }
});

import {letterLine} from '../client/src/utils/scanLettering.js';
import {catalog,suggestions,themes} from '../client/src/utils/scanCatalog.js';

test('straighten a high-contrast line without pulling in the row above',()=>{
  const w=200,h=146,p=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const letter=(x>=20&&x<169&&(x-20)%27<18);
    const light=letter&&Math.abs(y-(64+.21*x))<13;
    const red=letter&&Math.abs(y-22)<10;
    p.set(light?[248,248,248,255]:red?[228,25,24,255]:[80,99,155,255],(y*w+x)*4);
  }
  const row=letterLine(p,w,h,90,82);
  assert.equal(row.count,6);
  assert.equal(row.tone,1);
  assert(Math.abs(row.tilt-.21)<.03);
  assert.equal(letterLine(p,w,h,90,22).tone,2);
  assert.equal(letterLine(p,w,h,80,137),null);
});
test('a missing spoke or an extra filled center cancels a six-ray mark',()=>{
  const rays=(missing=false,center=false)=>(x,y)=>{
    const u=x-W/2,v=y-W/2;
    if(center&&Math.hypot(u,v)<29)return 0xf7bb10;
    for(let k=missing?1:0;k<6;k++){
      const a=k*Math.PI/3,s=Math.sin(a),c=Math.cos(a),r=u*s-v*c;
      if(r>28&&r<66&&Math.abs(u*c+v*s)<4+r*.056)return 0xf7bb10;
    }
    return 0x1d5ba9;
  };
  expectMark(rays(),'walmart');
  expectMark(rays(true));expectMark(rays(false,true));
});
test('catalog requires distinct product URLs and documented topic links',()=>{
  assert(catalog.length>=27);
  assert.equal(catalog.length,new Set(catalog.map(p=>p.product)).size);
  for(const m of catalog){
    assert(m.name&&m.maker&&m.focus.length&&m.detail);
    assert(m.focus.every(k=>Object.hasOwn(themes,k)));
    assert.notEqual(m.product,m.proof);
    for(const href of [m.product,m.proof,...(m.source?[m.source[1]]:[])]){
      const u=new URL(href);
      assert.equal(u.protocol,'https:');
      assert(!u.searchParams.has('ref')&&!u.searchParams.has('affiliate'));
    }
    if(m.source)assert.notEqual(new URL(m.product).hostname,new URL(m.source[1]).hostname);
  }
});
test('style matching keeps ownership and product terms separate',()=>{
  assert.equal(suggestions('navy sweatshirt')[0].maker,'KNOWN SUPPLY');
  assert(suggestions('black hoodie').length>=2);
  assert(suggestions('black hoodie','Known Supply Inc.').every(m=>m.maker!=='KNOWN SUPPLY'));
  assert(suggestions('vegan sneakers').every(m=>!m.tags.includes('leather')));
  assert(suggestions('coffee').some(m=>m.focus.includes('ownership')));
  assert(suggestions('coffee mug').length&&suggestions('coffee mug').every(m=>m.tags.includes('mug')));
  assert(suggestions('canvas tote bag').length>=2);
  for(const name of ['coffee table','bottle cap','shoe laces','sticker','coffee maker','baby bottle','bagel']) assert.deepEqual(suggestions(name),[],name);
});

import {labelBrand,shoppingLead} from '../client/src/utils/shopping.js';
import {productNotice} from '../client/src/utils/productNotice.js';

test('full label recognition preserves a unique brand and the actual item over a category example',()=>{
 assert.equal(labelBrand('TIDE laundry detergent').brand,'Tide');
 assert.equal(labelBrand('Cat & Jack\n95% cotton').group,'Target Corporation');
 assert.equal(labelBrand('PEPSI ZERO SUGAR 12 fl oz').brand,'Pepsi Zero Sugar');
 for(const words of ['Dove','Nike with Converse','a high tide at noon','A great value','Nikeish','Doritos and Tide detergent'])
  assert.equal(labelBrand(words),undefined,words);
 const example=shoppingLead('Nike');
 assert.equal(example.item,'sneakers');assert.ok(example.example);
 const actual=shoppingLead('NIKE black cotton hoodie\ncustomer 49311119');
 assert.equal(actual.item,'black cotton hoodie');
 assert.equal(actual.product.maker,'KNOWN SUPPLY');assert.ok(!actual.example);
 assert.doesNotMatch(JSON.stringify(actual),/49311119|customer/);
 assert.equal(shoppingLead('Nike socks').product.type,'socks');
 assert.equal(shoppingLead('Tide','Tide',''),undefined);
});
test('everyday swaps preserve category and avoid the same maker and misleading flavors',()=>{
 const pairs=[['Tide','Laundry powder'],['Dawn dish soap','Dish soap bar'],['DORITOS Nacho Cheese','tortilla chips'],
  ['Dove soap','Bar Soap'],['Pantene','shampoo'],['Coca-Cola','Cola'],['milk chocolate','Milk Chocolate'],['dark chocolate','Dark Chocolate']];
 for(const [text,part] of pairs)assert.ok(shoppingLead(text)?.product.name.includes(part),text);
 assert.equal(shoppingLead('chocolate chips').product.type,'chocolate-chips');
 assert.ok(shoppingLead('green tea').product.tags.includes('green'));
 for(const q of ['white chocolate','dog shampoo','dishwasher detergent','coffee maker'])
  assert.equal(shoppingLead(q),undefined,q);
 for(const [term,brand] of [['soap','Dr Bronner'],['laundry detergent','Meliora'],['cola','Olipop']])
  assert.deepEqual(suggestions(term,brand),[]);
});
test('a product code only triggers the narrow notice, never a safety verdict or broad recall',()=>{
 for(const code of ['206-09-6476','206096478','206 09 6482'])assert.match(productNotice('',code).detail,/Possible item number/);
 for(const code of ['206-09-6475','206096483','1206096476','2060964821'])assert.equal(productNotice('',code),undefined);
 assert.match(productNotice('Tide').detail,/lot code/);
 assert.equal(productNotice('Dawn dish soap'),undefined);
 assert.match(productNotice('Cat & Jack').url,/cpsc.gov/);
});
test('coffee maker example uses the public brand and respects explicit roast and ingredient constraints',()=>{
 assert.equal(shoppingLead('Starbucks Corporation','Starbucks Corporation').item,'coffee');
 assert.ok(shoppingLead('Starbucks decaf coffee').product.tags.includes('decaf'));
 assert.equal(shoppingLead('instant coffee'),undefined);
 assert.ok(!shoppingLead('vegan sneakers')?.product.tags.includes('leather'));
});
