import test from 'node:test';
import assert from 'node:assert/strict';
import {goodsEvidence,safeGoodsOptions} from './goods.mjs';

function options(name,...values){
 return {options:[{name,values,position:1}],variants:values.map(v=>({title:v,option1:v}))};
}
const single=options('Title','Default Title');
const tea={...single,title:'Organic Jasmine Green Tea',product_type:'Tea',
 body_html:'<p>A blend of green tea leaves and jasmine.</p><p>Serve with milk.</p>'};
const coffee={...options('Grind','Whole Bean','Drip'),title:'Organic Light Roast Coffee',
 product_type:'Coffee',body_html:'Notes of caramel, cocoa and lime. No added flavoring.'};
const chocolate={...single,title:'Dark Chocolate, 71% cacao',product_type:'Chocolate',
 body_html:'Each box contains six dark chocolate bars.'};
const dean={...options('Whole Bean/Grind','Whole Bean','Coarse (French Press)'),
 title:'Morning brew',body_html:'<p>[Roast Level] Medium</p><p>[Varietal] Bourbon, Catuai</p><p>[Origin] Sample location</p>'};
const meliora={...options('Scent','Unscented'),title:'Oxygen Brightener Bleach Alternative Booster - Refill',
 body_html:'An unscented powder made from sodium percarbonate and washing soda.'};

test('only default, plain package units, grinds or a single unscented formulation are accepted',()=>{
 for(const product of [single,coffee,dean,meliora,options('Size','5lb','1lb'),options('Unit of Measure','12 Pack','6 Pack')])
  assert.equal(safeGoodsOptions(product),true);
 for(const product of [null,{},options('Flavor','Vanilla'),options('Scent','Unscented','Lemon'),
  options('Title','Default Title','New formula'),options('Caffeination','Decaf'),options('Size','8oz vanilla'),
  {...single,variants:[{title:'Default Title',option1:'Default Title',option2:'flavor'}]},
  {...single,variants:[{title:'Lemon',option1:'Default Title'}]},
  {...single,variants:[{title:'Default Title',option1:'Lemon'}]}])assert.equal(safeGoodsOptions(product),false);
});
test('composition evidence never promotes coffee tasting notes, origin, or certification to ingredient claims',()=>{
 const row=goodsEvidence(coffee,'equal-exchange');
 assert.equal(row.type,'coffee');
 assert.equal(row.evidence,'No added flavoring');
 assert.deepEqual(row.material_claims,['Coffee with no added flavoring']);
 assert.deepEqual(row.tags,['coffee','light','roast']);
 assert.ok(goodsEvidence({...coffee,body_html:'Notes of caramel.'},'equal-exchange').reason);
 const result=goodsEvidence(dean,'deans-beans');
 assert.deepEqual(result.material_claims,['Coffee varieties listed · Bourbon, Catuai']);
 assert.deepEqual(result.tags,['coffee','medium','roast']);
 assert.ok(!result.evidence.includes('Origin'));
 for(const tail of ['[Varietal] Typica','[Roast Level] Light']){
  assert.equal(goodsEvidence({...dean,body_html:dean.body_html+tail},'deans-beans').reason,'conflicting_composition');
 }
});
test('tea, chocolate bars and baking chips retain their own qualifying evidence',()=>{
 assert.deepEqual(goodsEvidence(tea,'equal-exchange').material_claims,['Green tea leaves']);
 assert.deepEqual(goodsEvidence(chocolate,'equal-exchange').material_claims,['71% cacao']);
 const coconut=goodsEvidence({...chocolate,title:'Chocolate with Coconut Milk, 55% cacao'},'equal-exchange');
 assert.ok(coconut.tags.includes('coconut')&&!coconut.tags.includes('milk'));
 assert.equal(goodsEvidence({...chocolate,title:'Chocolate Chips, 65% cacao',body_html:'Chocolate chips for baking.'},'equal-exchange').type,'chocolate-chips');
 assert.equal(goodsEvidence({...chocolate,body_html:'A bar with 55% cacao'},'equal-exchange').reason,'conflicting_composition');
 assert.ok(goodsEvidence({...tea,body_html:'<!-- green tea leaves --><script>green tea leaves</script>'},'equal-exchange').reason);
});
test('tortilla chips require their own stated recipe and a single style',()=>{
 const chips={...single,title:'Original Corn Tortilla Chips',
  body_html:'Made with five simple ingredients - organic white corn, organic sunflower oil, water, sea salt, trace of lime.'};
 const row=goodsEvidence(chips,'mi-rancho');
 assert.equal(row.type,'tortilla-chips');assert.match(row.material_claims[0],/sunflower oil/);
 assert.ok(goodsEvidence({...chips,body_html:'Corn chips with lime.'},'mi-rancho').reason);
 assert.ok(goodsEvidence({...chips,body_html:chips.body_html+' Includes Original Corn Tortilla Chips and Thin Corn Tortilla Chips.'},'mi-rancho').reason);
});
test('household composition cannot be borrowed across formulas or accessory listings',()=>{
 const result=goodsEvidence(meliora,'meliora-cleaning-products');
 assert.equal(result.type,'oxygen-boost');assert.equal(result.category,'household');
 assert.equal(goodsEvidence({...meliora,...options('Scent','Unscented','Lavender')},'meliora-cleaning-products').reason,'variant_dependent');
 assert.ok(goodsEvidence({...meliora,title:'Soap Stick Stain Remover'},'meliora-cleaning-products').reason);
 assert.equal(goodsEvidence({...meliora,title:'Replacement Sprayer'},'meliora-cleaning-products').unsupported,true);
 assert.equal(goodsEvidence(meliora,'unknown').unsupported,true);
});
