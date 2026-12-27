import test from 'node:test';
import assert from 'node:assert/strict';
import {makerIdentity} from '../../client/src/utils/makerLedger.js';
import {intent,feedCard,relevant,scannerItem,shortcut,words} from '../../client/src/utils/batchMatch.js';
import {catalog,suggestions} from '../../client/src/utils/scanCatalog.js';
import {verifiedBatch} from '../../client/src/utils/verifiedBatch.js';

function product(type,tags,category='apparel'){
 const maker=makerIdentity(({apparel:'KNOWN SUPPLY',food:'Equal Exchange',household:'Meliora'})[category]);
 return {type,category,verification:'feed',review_status:'published',maker:maker.name,maker_id:maker.entity_id,
  name:'Sample '+type,tags:[type,...tags],labor_source:maker.labor_url,material_claims:[tags.join(' ')]};
}
const card=(...args)=>feedCard(product(...args));
const matches=(p,text)=>relevant(intent(words(text)),p);

test('batch cards describe the seller claim and keep maker-level labor evidence separate',()=>{
 const draft=product('shirt',['organic','cotton']);
 const p=feedCard(draft);
 assert.equal(p.proof,draft.labor_source);
 assert.ok(p.detail.includes('organic cotton'));
 assert.equal(p.source,undefined);
 assert.doesNotMatch(p.detail,/certified|living wage|100%|approved|cleared/);
 for(const override of [{review_status:'draft'},{verification:'unknown'},{maker:'Other'}, {type:'toString'}, {tags:null}]){
  assert.equal(feedCard({...draft,...override}),undefined);
 }
});

test('known scanner words survive OCR and hash input without exposing account text',()=>{
 for(const q of ['linen pants','kids t-shirt','dark roast coffee','organic cotton dress','green tea','tank top','olive oil','chocolate chips']){
  assert.equal(shortcut(q),q);
  assert.equal(scannerItem('PRIVATE 120983\n'+q+'\nReference Alice'),q);
 }
 for(const q of ['private 123','see https://private.invalid','<img>','shirt&email','unknown black shirt','user@host.com dress'])
  assert.equal(shortcut(q),undefined);
 assert.equal(scannerItem('ALMONDS'),'almonds');
 assert.equal(scannerItem('dried mango'),'dried mango');
 assert.equal(scannerItem('Black Nike hoodie'),'black hoodie');
 assert.equal(scannerItem('milk chocolate'),'milk chocolate');
});

test('a youth listing requires a youth query and overlapping garment names stay distinct',()=>{
 const child=card('t-shirt',['kids','cotton']),adult=card('t-shirt',['cotton']);
 assert.ok(matches(child,'kids cotton tee'));
 assert.ok(matches(child,'youth t-shirt'));
 assert.ok(!matches(adult,'kids t-shirt'));
 assert.ok(!matches(child,'cotton tee'));
 for(const type of ['polo','tank top','shirt','socks','vest','beanie','bra','cardigan']){
  const item=card(type,['cotton']);
  assert.ok(matches(item,type),type);
  assert.ok(!matches(item,'cotton tee'),type);
 }
 assert.ok(!matches(adult,'tee socks'));
 assert.ok(!matches(card('socks',['cotton']),'jersey tee'));
 assert.ok(!matches(card('shirt',['linen']),'shirt jacket'));
 assert.ok(!matches(card('sweater',['cotton']),'sweater dress'));
 assert.ok(!matches(card('sweatshirt',['cotton']),'hooded sweatshirt'));
 assert.ok(matches(card('hoodie',['cotton']),'hooded sweatshirt'));
 assert.ok(!matches(card('pants',['linen']),'denim pants'));
});

test('explicit fibers, exclusions and household constraints are checked before ranking',()=>{
 const pants=card('pants',['linen','cotton','polyester']);
 assert.ok(matches(pants,'linen pants'));
 for(const q of ['linen pants without polyester','no polyester pants','plastic-free pants','wool pants','cotton free pants',
   'free of polyester pants','pants without any polyester','pants without wool or polyester','no synthetics pants']){
  assert.ok(!matches(pants,scannerItem(q)),q);
  assert.ok(!matches(pants,q),q);
 }
 const pure={...pants,material_claims:['100% cotton'],tags:['pants','cotton']};
 assert.ok(matches(pure,scannerItem('black 100% cotton pants')));
 assert.ok(!matches(pants,scannerItem('black 100% cotton pants')));
 assert.ok(!matches(card('jacket',['leather']),'vegan jacket'));
 assert.ok(!matches(card('dress',['linen']),'organic cotton dress'));
 assert.ok(matches(card('dress',['cotton','organic']),'organic cotton dress'));
 const cleaner=card('surface-cleaner',['refill','unscented'],'household');
 assert.ok(matches(cleaner,'all purpose cleaner refill'));
 assert.ok(!matches(cleaner,'disinfectant surface cleaner'));
 assert.ok(!matches(cleaner,'surface cleaner for skin'));
});

test('maker feed forms distinguish roast, ingredients, coffee containers and chocolate chips',()=>{
 const coffee=card('coffee',['medium','dark','roast'],'food');
 assert.ok(matches(coffee,'dark roast coffee'));
 for(const query of ['coffee mug','coffee machine','light roast coffee','decaf coffee','instant coffee','coffee tea'])assert.ok(!matches(coffee,query),query);
 assert.ok(!matches(card('chocolate',['dark'],'food'),'chocolate chips'));
 assert.ok(!matches(card('chocolate-chips',['dark'],'food'),'chocolate bar'));
 assert.ok(matches(card('chocolate-chips',['dark'],'food'),'dark chocolate chips'));
 assert.ok(!matches(card('cocoa',['baking'],'food'),'hot chocolate'));
 assert.ok(!matches(card('nuts',['cashews'],'food'),'almonds'));
 assert.ok(!matches(card('nuts',['cashews'],'food'),'cashews milk'));
 for(const q of ['tea towel','tea tree oil','sliced almonds','chocolate powder','coffee table','chocolate spread','milk-free chocolate']){
  assert.equal(scannerItem(q),'',q);
  assert.deepEqual(suggestions(q),[],q);
 }
});

test('every published batch card is searchable by its approved type and retains its source URL',()=>{
 const batch=catalog.filter(p=>p.verification==='feed');
 const results=new Map();
 assert.equal(batch.length,verifiedBatch.length);
 for(const p of batch){
  assert.ok(p.proof&&p.detail&&p.product===p.availability_url&&p.focus.includes('materials'),p.name);
  const item=[p.tags.includes('kids')?'kids':'',p.tags.includes('decaf')?'decaf':'',p.type.replaceAll('-',' ')].join(' ');
  const q=scannerItem(item);
  if(!results.has(q))results.set(q,new Set(suggestions(q).map(m=>m.sku_id)));
  assert.ok(results.get(q).has(p.sku_id),p.name);
  assert.ok(!p.tags.includes('kids')||!matches(p,p.type.replaceAll('-',' ')));
 }
 assert.ok(suggestions('black hoodie').every(p=>!p.tags.includes('kids')));
 assert.ok(suggestions('kids t-shirt').every(p=>p.tags.includes('kids')));
 assert.deepEqual(suggestions('tee socks'),[]);
 assert.ok(suggestions('coffee mug').every(p=>p.category==='other'));
 assert.ok(suggestions('sweater dress').every(p=>p.type==='dress'&&/sweater/i.test(p.name)));
 assert.ok(suggestions('shirt jacket').every(p=>/jacket/i.test(p.name)));
 assert.ok(suggestions('crewneck t-shirt').every(p=>p.type==='t-shirt'||/tee/i.test(p.name)));
});
