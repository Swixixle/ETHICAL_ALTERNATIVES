import test from 'node:test';
import assert from 'node:assert/strict';
import {materialNotes,originNotes,materialSources,printedCodes} from '../client/src/utils/labelMaterials.js';

const get=(notes,key)=>notes.find(n=>n.key===key);
const plastic=text=>get(materialNotes(text),'synthetic');

test('plastic share counts whole main-fabric percentages and attributes recycling only to the marked fiber',()=>{
 const notes=materialNotes('SHELL: 50% recycled cotton / 33.5% recycled polyester / 14.5% polyester / 2% elastane. LINING 100% nylon');
 assert.equal(get(notes,'blend').term,'50% recycled cotton · 33.5% recycled polyester · 14.5% polyester · 2% elastane');
 const synthetic=get(notes,'synthetic');
 assert.match(synthetic.term,/^50%/);
 assert.match(synthetic.reason,/33.5%.*recycled plastic/);
 assert.match(synthetic.reason,/unspecified.*16.5%/);
 assert.doesNotMatch(JSON.stringify(notes),/virgin|sustainable|durable|quality|eco-friendly|plastic.free/i);
 assert.match(plastic('70% viscose 28% polyamide 2% LYCRA').term,/^30%/);
 assert.match(plastic('MAIN FABRIC 80% merino wool, 20% acrylic').term,/^20%/);
 assert.match(plastic('100% organic cotton\nTrim: 100% polyester').term,/^0%/);
 assert.doesNotMatch(plastic('100% recycled polyester').reason,/unspecified/);
 assert.match(plastic('100% polyester').reason,/unspecified/);
});

test('never compute a plastic share from an incomplete or ambiguous body panel',()=>{
 for(const input of ['100% mystery','50% cotton','50% cotton 50% recycled unknown','l00% cotton',
  '95% wool 10% nylon','1OO% cotton 100% polyester','100% cotton 0% nylon','100% cotton plus polyester',
  '100% cotton + 15%','50% cotton, 50% acrylic, 2% unknown','-100% cotton','100% cotton blend',
  'lining: 100% polyester','100% polyester lining','SHELL 50% cotton LINING 50% nylon',
  'Body: 50% cotton. Shell: 50% polyester','Collar: 100% nylon','T-shirt cotton and polyester']){
  assert.equal(plastic(input),undefined,input);
 }
 assert.equal(get(materialNotes('80% cotton 10% nylon'),'blend-incomplete').key,'blend-incomplete');
 assert.match(plastic('LINING: 100% polyester. BODY: 100% wool').term,/^0%/);
});

test('care instructions stay separate from composition and preserve negation',()=>{
 const notes=materialNotes('CARE INSTRUCTIONS\nMachine wash cold. Do not bleach. Tumble dry low. Do not iron.');
 assert.deepEqual(notes.map(n=>n.term),['Machine wash cold','Tumble dry low','Do not bleach','Do not iron']);
 assert.equal(get(materialNotes('Hand wash only. Do not tumble dry. Dry flat.'),'care-tumble').term,'Do not tumble dry');
 assert.equal(get(materialNotes('Do not machine wash cold. Dry clean only.'),'care-wash').term,'Wash restriction');
 assert.equal(get(materialNotes('100% rayon. Do not dry clean.'),'care-clean').term,'Do not dry clean');
 assert.equal(get(materialNotes('HAND WASH ONLY'),'care-wash').term,'Hand wash');
 assert.equal(get(materialNotes('DO NOT BLEACH'),'care-bleach').term,'Do not bleach');
 assert.equal(get(materialNotes('T-shirt. Do not line dry.'),'care-line'),undefined);
});

test('food, cosmetics, packaging, empty and arbitrary data do not get clothing advice',()=>{
 for(const text of [null,42,{},undefined,'','Cotton', '100% hemp seed oil', '100% cottonseed oil',
  '100% hemp protein powder','Silk oat milk','Shampoo. Ingredients: 100% silk','Hand wash liquid',
  '100% recycled PET bottle','100% cotton extract face wash','Ingredients: 100% cotton, water',
  'Nutrition Facts 100% dietary fiber','Liquid detergent. Machine wash cold.']){
  assert.deepEqual(materialNotes(text),[],String(text));
 }
});

test('explicit country, assembly and distributor claims are distinct and addresses never leave the parser',()=>{
 const notes=originNotes('MADE IN VIET NAM. Assembled in the U.S.A. Distributed by SECRET COMPANY, 23 Hill St, Canada');
 assert.deepEqual(notes.map(n=>n.key),['made','assembled','distributor']);
 assert.match(notes[0].term,/Vietnam/);
 assert.match(notes[1].term,/USA/);
 assert.doesNotMatch(JSON.stringify(notes),/secret|Hill St|Canada/i);
 assert.match(originNotes('Country of origin: Bangladesh')[0].term,/Bangladesh/);
 assert.match(originNotes('Product of Turkey')[0].term,/Turkey/);
 for(const input of ['Designed in USA','Ships from Los Angeles','Printed in Italy','Made in a facility handling milk',
  'Not made in the USA','Made in UNKNOWN','Assembled with imported components','123 Main St, USA']){
  assert.deepEqual(originNotes(input),[],input);
 }
});

test('UPC-A recognition checks digits but never concludes country or recall status',()=>{
 for(const input of ['036000291452','0 36000 29145 2','UPC: 036000291452']){
  assert.deepEqual(originNotes(input).map(n=>n.key),['upc']);
  assert.doesNotMatch(JSON.stringify(originNotes(input)),/036000/);
 }
 for(const text of ['036000291451','000000000000','0036000291451','001234567891234','Phone 036000291452']){
  assert.deepEqual(originNotes(text),[]);
 }
 assert.equal(originNotes('UPC 036000291451')[0].term,'Check UPC');
 const n=originNotes('LOT # A234-E6. Batch No. 13B. See recall notice.');
 assert.deepEqual(n.map(i=>i.key),['lot','recall']);
 assert.doesNotMatch(JSON.stringify(n),/A234|13B|is recalled|safe to use/i);
 assert.deepEqual(originNotes('a lot of sugar'),[]);
});

test('explanations link to public sources and emit only the note contract',()=>{
 assert.ok(materialSources.length>=5);
 for(const s of materialSources)assert.ok(s.label&&new URL(s.url).protocol==='https:');
 for(const n of [...materialNotes('100% wool. Dry clean only.'),...originNotes('Made in India. LOT 123')]){
  assert.deepEqual(Object.keys(n),['key','term','reason']);
  assert.ok(n.key&&n.term&&n.reason);
 }
});

test('printedCodes accepts UPC-A, EAN-13 and GTIN-14, preserving zeros and order for local matching',()=>{
 assert.deepEqual(printedCodes('036000291452'),['036000291452']);
 assert.deepEqual(printedCodes('0036000291452'),['0036000291452']);
 assert.deepEqual(printedCodes('Product\n0 36000 29145 2\nEAN-13: 4006381333931. GTIN-14: 10012345000017\nUPC 036000291452'),
  ['036000291452','4006381333931','10012345000017']);
 assert.deepEqual(printedCodes('UPC: 0-36000-29145-2 EAN 4 006381 333931'),['036000291452','4006381333931']);
 assert.deepEqual(printedCodes('UPC: 036000291451 EAN 4006381333931'),['4006381333931']);
});

test('printedCodes ignores unrelated numbers, unreadable, bad check digits and truncated codes',()=>{
 for(const text of [undefined,{},'', '0000000000000','UPCs 12345','12345678901','UPC 036000291451',
  'EAN: 4006381333932','GTIN 10012345000018','EAN 4006381333931X','UPC 0036000291452222',
  'Order # 036000291452','LOT:\n036000291452','Batch No.\n4006381333931','Call 036000291452',
  'Phone:\n036000291452','SKU: 036000291452','UPC 03600029145O','000 36000 29145 2 9']){
  assert.deepEqual(printedCodes(text),[],String(text));
 }
});

test('unquantified parts retain their scope and alternative-material qualifiers',()=>{
 const part=materialNotes('UPPER: leather. Lining: wool. Trim: suede.');
 assert.deepEqual(part.map(n=>n.term),['Upper · leather','Lining · wool','Trim · suede']);
 assert.equal(get(part,'synthetic'),undefined);
 for(const term of ['vegan leather','faux leather','synthetic suede','pu leather','plant-based leather']){
  assert.equal(materialNotes('Upper: '+term)[0].term,'Upper · '+term);
  assert.equal(materialNotes(term+' upper')[0].term,'Upper · '+term);
 }
 assert.equal(materialNotes('vegan leather')[0].term,'Material · vegan leather');
 assert.deepEqual(materialNotes('Trim: leather-free. Lining: no wool. Upper: leather alternative.'),[]);
 const coat=materialNotes('Shell: 100% cotton. Lining: wool. Trim: faux fur');
 assert.equal(get(coat,'synthetic').term,'0% listed plastic fibers');
 assert.equal(get(coat,'part-lining').term,'Lining · wool');
 assert.equal(get(coat,'part-trim').term,'Trim · faux fur');
 assert.equal(get(coat,'part-shell'),undefined);
});
