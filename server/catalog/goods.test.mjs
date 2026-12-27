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

test('Pachamama needs a whole Arabica bean declaration, with no inference from a name or tasting notes',()=>{
 const p={vendor:'Pachamama Coffee',title:'Guatemala - Organic Coffee',...options('Quantity','10 oz','2 lb','5 lb'),
  body_html:'<h5>Caramel | Toffee</h5><p>Medium Roast. Arabica whole beans.</p>'};
 const extract=patch=>goodsEvidence({...p,...patch},'pachamama-coffee');
 const row=extract({});
 assert.deepEqual(row.material_claims,['Whole Arabica coffee beans']);
 assert.deepEqual(row.tags,['coffee','arabica','whole','bean','medium','roast']);
 assert.equal(row.evidence,'Arabica whole beans');
 assert.equal(extract({vendor:'Fellow Wholesale'}).unsupported,true);
 assert.equal(extract(options('Quantity','10 oz vanilla')).reason,'variant_dependent');
 assert.equal(extract({title:'Prepaid - Organic Coffee'}).unsupported,true);
 for(const body_html of ['Medium roast. Notes of cacao.','Unlike Arabica whole beans.',
  'Robusta and Arabica whole beans.','Arabica whole beans. Blended with Robusta.'])
  assert.equal(extract({body_html}).reason,'missing_composition');
});

test('Just Coffee uses a roast and processing field, never a flavor or regional descriptor',()=>{
 const p={vendor:'Just Coffee Cooperative',title:'Nicaragua Las Diosas',product_type:'roasted coffee',
  options:[{position:1,name:'Size',values:['12oz']},{position:2,name:'Grind',values:['Whole Bean','Fine']}],
  variants:['Whole Bean','Fine'].map(grind=>({title:'12oz / '+grind,option1:'12oz',option2:grind})),
  body_html:'<p>ROAST: MEDIUM</p><p>REGION: ESTELI, NICARAGUA</p><p>PROCESS: FULLY WASHED</p><p>FLAVOR NOTES: BARLEY MALT, HAZELNUT, TOBACCO</p>'};
 const extract=patch=>goodsEvidence({...p,...patch},'just-coffee-cooperative');
 const row=extract({});
 assert.deepEqual(row.material_claims,['Medium roast coffee · fully washed']);
 assert.deepEqual(row.tags,['coffee','medium','roast']);
 assert.ok(!row.evidence.includes('HAZELNUT'));
 assert.equal(extract({body_html:p.body_html+' PROCESS: HONEY PROCESS'}).reason,'conflicting_composition');
 assert.equal(extract({body_html:p.body_html.replace('FULLY WASHED','UNSPECIFIED')}).reason,'missing_composition');
 assert.equal(extract({vendor:'Other roaster'}).unsupported,true);
 assert.equal(extract(options('Grind','Medium','Fine')).reason,'variant_dependent');
});

test('a single Little Red Cup Tea ingredient field supports package sizes, never changing tea types',()=>{
 const p={title:'Organic White Monkey',vendor:'Little Red Cup Tea',product_type:'Tea',
  ...options('Title','1.75 oz Canister','8 oz Pouch','16 oz Pouch'),
  body_html:'Tea Type: Chinese tea<br>Ingredients: Organic green tea leaf, nothing else<br>Origin: Hunan Province, China'};
 const extract=patch=>goodsEvidence({...p,...patch},'little-red-cup-tea');
 const row=extract({});
 assert.deepEqual(row.tags,['tea','green']);
 assert.deepEqual(row.material_claims,['Green tea']);
 assert.equal(row.evidence,'Ingredients: Organic green tea leaf, nothing else');
 assert.ok(!safeGoodsOptions({...p,vendor:'Other'}));
 assert.equal(extract({...options('Weight','2 oz Canister'),vendor:'Little Red Cup Tea Co.'}).type,'tea');
 assert.equal(extract(options('Amount','2 oz Canister','16 oz Pouch · flavored')).reason,'variant_dependent');
 assert.equal(extract({title:'Organic Black Tea'}).reason,'conflicting_composition');
 assert.equal(extract({body_html:p.body_html+' Ingredients: black tea'}).reason,'conflicting_composition');
 assert.equal(extract({body_html:p.body_html.replace('nothing else','lemon oil')}).reason,'missing_composition');
});

test('The Tea Spot extracts one visible, complete, plain ingredient list only',()=>{
 const p={title:'Meleng Assam',vendor:'The Tea Spot',product_type:'Loose Leaf Tea',
  ...options('Size','Loose leaf sample (15 g)','60 g Loose'),
  body_html:'<p><strong>Ingredients:</strong> organic black tea</p><p>Serve with milk.</p>'};
 const extract=patch=>goodsEvidence({...p,...patch},'the-tea-spot');
 const row=extract({});
 assert.deepEqual(row.material_claims,['Black tea']);
 assert.deepEqual(row.tags,['tea','black','assam']);
 assert.equal(extract({body_html:p.body_html+'<p>Ingredients: green tea</p>'}).reason,'conflicting_composition');
 assert.equal(extract({body_html:'<script>'+p.body_html+'</script>'}).reason,'missing_composition');
 assert.equal(extract({body_html:'Ingredients: black tea, artificial flavor'}).reason,'missing_composition');
 assert.equal(extract(options('Size','60 g Loose','vanilla sachets')).reason,'variant_dependent');
});

test('MamaSuds soap stick and oxygen powder need their own matching recipe and package options',()=>{
 const soap={...single,vendor:'MamaSuds',product_type:'Household Cleaning Products',
  title:'Laundry Stain Remover Stick | Nontoxic',body_html:'<li>Ingredients: sodium olivate (saponified olive oil)</li>'};
 const powder={...soap,...options('SCOOP','WITH','WITHOUT'),title:'Bleach Alternative Extra Strength Oxygen Powder',
  body_html:'The cleaning power of sodium percarbonate and sodium carbonate.'};
 const extract=p=>goodsEvidence(p,'mamasuds');
 assert.equal(extract(soap).category,'household');
 assert.equal(extract(soap).type,'stain-remover');
 assert.deepEqual(extract(soap).material_claims,['Sodium olivate (saponified olive oil)']);
 assert.equal(extract(powder).type,'oxygen-boost');
 assert.deepEqual(extract(powder).material_claims,['Sodium percarbonate and sodium carbonate']);
 assert.equal(extract({...powder,body_html:soap.body_html}).reason,'missing_composition');
 assert.equal(extract({...soap,body_html:soap.body_html+' Ingredients: coconut oil'}).reason,'conflicting_composition');
 assert.equal(extract({...soap,vendor:'Other'}).unsupported,true);
 assert.equal(extract({...powder,...options('SCOOP','WITH','WITH FRAGRANCE')}).reason,'variant_dependent');
 assert.equal(extract({...soap,...options('SCOOP','WITH')}).reason,'variant_dependent');
});

test('MamaSuds surface cleaners distinguish a scented spray from a concentrated refill',()=>{
 const spray={...single,vendor:'MamaSuds',product_type:'Household Cleaning Products',
  title:'Non-toxic All-Purpose Cleaner Spray',body_html:'Saponified olive oil paired with an exquisite blend of clove, organic cinnamon leaf, lemon, eucalyptus, and rosemary essential oils.'};
 const refill={...spray,title:'All-Purpose Cleaner CONCENTRATE refill',
  body_html:'Formulated with saponified olive oil, reflecting our traditional Castile Soap, combined with soothing aloe vera gel juice. Scented with essential oils.'};
 const extract=p=>goodsEvidence(p,'mamasuds');
 assert.deepEqual(extract(spray).tags,['surface','cleaner','spray','scented']);
 assert.deepEqual(extract(refill).tags,['surface','cleaner','refill','concentrate','scented']);
 assert.equal(extract({...spray,body_html:refill.body_html}).reason,'missing_composition');
 assert.equal(extract({...refill,body_html:refill.body_html+' Unscented.'}).reason,'missing_composition');
});
