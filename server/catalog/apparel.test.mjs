import test from 'node:test';
import assert from 'node:assert/strict';
import {apparelEvidence} from './apparel.mjs';

const parse=(title,body_html,product_type='',maker='known-supply')=>
 apparelEvidence({title,body_html,product_type},maker);
const held=result=>{
 assert.ok(result.reason);
 assert.deepEqual(Object.keys(result),['reason']);
};

test('extracts a complete listing blend without copying certification or production claims',()=>{
 const item=parse('Women’s cropped tee - Black',
  '<p>Fair Trade Certified</p><ul><li>95% Organic Cotton / 5% Spandex</li><li>Made in India</li></ul>');
 assert.equal(item.type,'t-shirt');
 assert.deepEqual(item.material_claims,['95% organic cotton','5% spandex']);
 assert.equal(item.evidence,'95% Organic Cotton / 5% Spandex');
 for(const tag of ['black','cropped','women','spandex','organic'])assert.ok(item.tags.includes(tag));
 assert.doesNotMatch(JSON.stringify(item),/certified|india|fair trade|published|verified/i);
});

test('merchant material rows work with HTML, marks, split percentages and repeated brand fractions',()=>{
 const knit=parse('Big Kids Legend Sweater Shirt - Navy',
  '<ul><li><u>Material:</u>&nbsp;64% REPREVE® Recycled Polyester, 34% LENZING™ ECOVERO™ Viscose, 2% Elastane</li></ul>',
  "Kid’s Boys",'faherty');
 assert.equal(knit.type,'shirt');
 assert.ok(knit.tags.includes('kids'));
 assert.deepEqual(knit.material_claims,['64% recycled polyester','34% viscose','2% elastane']);
 const socks=parse('Organic Crew Socks',
  '<p>Content: 88% organic cotton 10% stretch nylon 2% elastic.</p><p>100% domestic supply chain</p>',
  'Socks','harvest-and-mill');
 assert.deepEqual(socks.material_claims,['88% organic cotton','10% nylon','2% elastic']);
 const shorts=parse('Day Short (5")',
  '<p>Material: 37% REPREVE® Takeback™ Recycled Polyester, 35% REPREVE® Recycled Polyester, 20% Organic Cotton, 8% Elastane</p>',
  "Men’s Bottoms",'faherty');
 assert.deepEqual(shorts.material_claims,['72% recycled polyester','20% organic cotton','8% elastane']);
 assert.match(shorts.evidence,/37%.*35%/);
 const fleece=parse('Unisex Fleece Crew',
  '<li>Lightweight USA Fleece | 50% cotton, 50% polyester | 7.2 oz</li>','','goex-apparel');
 assert.equal(fleece.type,'sweatshirt');
 assert.deepEqual(fleece.material_claims,['50% cotton','50% polyester']);
});

test('unknown makers, missing body, marketing, malformed amounts and partial compositions stay held',()=>{
 held(parse('Cotton tee','Material: 100% cotton','T-Shirt','unknown'));
 held(apparelEvidence({title:'Organic cotton sweater',tags:['100% cotton']},'faherty'));
 for(const line of [
  '100% vegan','100% satisfaction guaranteed','Only cotton','Fabric: 95% cotton',
  'Material: 0% polyester, 100% cotton','Fabric: 50% cotton, 25% nylon, 35% wool',
  'Material: 60% cotton, 40% other fibers','Content: 99.9% wool', '95% Organic Cotton / 5% Span Rib',
  '<script>100% Cotton</script>','<!--100% organic cotton-->',
  '<p>Pair with our 100% organic cotton tee.</p>'
 ])held(parse('Men’s Tee',line));
});

test('the title, neighboring prose, layers and color exceptions cannot overrule one another',()=>{
 held(parse('Alpaca Cozy Beanie','Material: 44% Wool, 24% Polyamide, 18% Viscose, 11% Yak, 3% Elastane'));
 held(parse('Essential Drawstring Short','<p>The fabric is a cotton linen blend.</p><li>Material: 98% Organic Cotton, 2% Elastane</li>'));
 held(parse('Organic cotton shirt','Material: 100% cotton'));
 held(parse('V-neck tee','<p>100% cotton</p><p>Material: 100% wool</p>'));
 held(parse('T-shirt','<p>Fabric: 100% cotton</p><p>Fabric: 100% polyester</p>'));
 held(parse('T-shirt','<p>Fabric: 100% cotton</p><p>Composition varies by color.</p>'));
 held(parse('Jacket','<li>Outer material - 100% cotton</li><li>Batting - 100% polyester</li>'));
 held(parse('Top','<p>Lining:</p><li>100% cotton</li>'));
 held(parse('Hoodie','<p>Trim:</p><li>100% recycled polyester</li>'));
 held(parse('Tee','<p>Ivory: 50% organic cotton | 50% upcycled cotton</p>'));
 held(parse('Tee','<p>Material: Heather: 50% cotton, 50% polyester White: 100% cotton</p>'));
});

test('composite names preserve the actual type and multi-item packs stay private',()=>{
 const material='<li>100% organic cotton</li>';
 for(const [name,type] of [['Sweater Dress','dress'],['Sweater Hoodie','hoodie'],['Shirt Jacket','jacket'],
  ['V-Neck Tee','t-shirt'],['Unisex Crewneck Sweatshirt','sweatshirt'],['Zip Cardigan','cardigan'],
  ['Cotton Tank Top','tank top'],['Women’s 3 Pack Socks','socks'],['Short-Sleeve Polo','polo']]){
  assert.equal(parse(name,material).type,type);
 }
 for(const name of ['Black Pack: Jogger Pants + Unisex Tee','Tee/Shorts','Dog Tank','Sample Pack','Gift Card','Unknown'])held(parse(name,material));
 held(parse('Heavyweight T-shirt',material,'Socks'));
});

test('intake accepts apparel only and reads percentages separately from program claims',()=>{
 const raw='<li>100% Fairtrade and GOTS certified organic cotton that was grown and harvested close to our factory in India, and dyed with non-toxic dyes.</li>';
 const tee=parse('Long Sleeve T-Shirt',raw,'T-shirts','conscious-step');
 assert.deepEqual(tee.material_claims,['100% organic cotton']);
 assert.ok(!tee.tags.includes('certified')&&!tee.tags.includes('india'));
 assert.match(tee.evidence,/certified/);
 held(parse('Long Sleeve T-Shirt',raw+'<li>5% spandex</li>','T-shirts','conscious-step'));
 held(parse('Long Sleeve T-Shirt',raw.replace('100%','90%'),'T-shirts','conscious-step'));
 held(parse('Tee','100% cotton','','pachamama-coffee'));
 assert.equal(parse('Cap Sleeve Dress','100% cotton','','mata-traders').type,'dress');
 assert.equal(parse('Vintage Tee','100% cotton','Shirt','mata-traders').type,'t-shirt');
 assert.equal(parse('Striped Tee','100% cotton','Top','mata-traders').type,'t-shirt');
 assert.equal(parse('Sleeve Cardi','100% cotton','Top','mata-traders').type,'cardigan');
 held(parse('Striped Tee','100% cotton','Dress Shirt','mata-traders'));
 held(parse('Striped Tee','100% cotton','Socks','mata-traders'));
});

test('cause names, grippers and underwear styles cannot masquerade as sizing evidence',()=>{
 const spec='<li>80% organic cotton, 20% nylon</li>';
 for(const title of ['Socks that Support Youth Sports','Socks that Support Women’s Equality','Socks that Protect Red Pandas']){
  const item=parse(title,spec,'Socks','conscious-step');
  assert.equal(item.type,'socks');
  assert.ok(!item.tags.some(tag=>['kids','women','red'].includes(tag)));
 }
 assert.ok(parse('Kids Socks that Support Youth Sports',spec,'Socks','conscious-step').tags.includes('kids'));
 held(parse('Kids Socks',spec+'<li>Toddler size has silicone grippers.</li>','Socks','conscious-step'));
 held(parse('Boy Short',spec,'','bgreen'));
 const item=apparelEvidence({title:'BOY SHORT',body_html:spec,tags:['underwear','women']},'bgreen');
 assert.equal(item.type,'underwear');
 assert.ok(item.tags.includes('women')&&!item.tags.includes('kids'));
});
