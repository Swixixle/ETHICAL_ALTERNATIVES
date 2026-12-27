import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inventory} from './inventory.mjs';
import {directory} from './directory.mjs';
import {exclusion,projection} from './service.mjs';
import {makerIntake} from '../../client/src/utils/makerIntake.js';
import {candidate,screeningIds,makerCheck} from '../../client/src/utils/productLedger.js';
import {makerIdentity} from '../../client/src/utils/makerLedger.js';
import {suggestions} from '../../client/src/utils/scanCatalog.js';
import {scannerItem} from '../../client/src/utils/batchMatch.js';
import {simpleApparelOptions} from './verify.mjs';

const seed=JSON.parse(readFileSync(new URL('./seed.json',import.meta.url)));
const treasury=JSON.parse(readFileSync(new URL('./treasury-seed.json',import.meta.url)));
const checked=Date.parse(treasury.checked_at);
const policy=projection(seed,checked,treasury);

test('each new maker has attributable sources and separate screened IDs for its related organizations',()=>{
 const ids=new Set(directory.map(r=>r.entity_id));
 for(const m of makerIntake){
  const maker=makerIdentity(m.name);
  assert.equal(maker.entity_id,m.entity_id);
  assert.ok(maker.ownership_note&&maker.labor_scope);
  for(const url of [m.labor_url,m.ownership_url,m.outside[1]])assert.equal(new URL(url).protocol,'https:');
  assert.notEqual(new URL(m.outside[1]).hostname,new URL(m.origin).hostname);
  const entries=inventory.filter(p=>p.maker_id===m.entity_id);
  if(m.publication_hold){
   assert.ok(makerCheck(maker).hold);
   assert.equal(entries.length,0);
   assert.ok(!policy.makers.some(x=>x.entity_id===m.entity_id));
   continue;
  }
  assert.ok(entries.length,m.name);
  for(const p of entries){
   assert.ok(screeningIds(p).every(id=>ids.has(id)&&treasury.checked_ids.includes(id)));
   assert.equal(new URL(p.product).origin,m.origin);
   assert.deepEqual(p.source,m.outside);
   assert.equal(p.labor_source,m.labor_url);
   assert.equal(p.category,m.category);
   assert.equal(candidate(p,m.name),undefined);
  }
 }
});

test('a possible owner or partner hit holds the product, without transferring a penalty',()=>{
 for(const [maker,other] of [['mata-traders','small-shop-chicago'],['bgreen','nature-usa'],['la-relaxed','screen:vector-apparel-projects']]){
  const p=inventory.find(x=>x.maker_id===maker);
  assert.ok(screeningIds(p).includes(other));
  const check={...treasury,possible:[other]};
  assert.equal(exclusion(p,seed[p.sku_id],check,checked),'identity_review');
  assert.equal(candidate(p,'',{...policy,treasury:check},checked),undefined);
  assert.equal(makerCheck(makerIdentity(p.maker)).actions.length,0);
 }
 const mata=inventory.find(x=>x.maker_id==='mata-traders');
 assert.equal(candidate(mata,'Small Shop'),undefined);
});

test('leaf types use ingredients and product searches respect scent and form',()=>{
 const find=q=>suggestions(scannerItem(q),'');
 for(const word of ['green','white','oolong','yellow']){
  const items=find(word+' tea');
  assert.ok(items.length);
  assert.ok(items.every(x=>x.material_claims.join(' ').toLowerCase().includes(word)||x.tags.includes(word)));
 }
 assert.ok(!find('white tea').some(x=>/white monkey/i.test(x.name)));
 assert.ok(find('all purpose cleaner concentrate').some(x=>x.maker_id==='mamasuds'));
 assert.ok(!find('unscented all purpose cleaner').some(x=>x.tags.includes('scented')));
 assert.ok(find('whole bean dark roast coffee').some(x=>x.maker_id==='pachamama-coffee'));
});

test('equal matches from different makers appear before repeated styles within the same tier',()=>{
 const matches=suggestions('organic cotton dress','');
 const tie=matches.filter(x=>x.hits.length===matches[0].hits.length&&x.check.stock===matches[0].check.stock);
 const n=new Set(tie.map(p=>p.maker_id)).size;
 assert.ok(n>1);
 assert.equal(new Set(tie.slice(0,n).map(p=>p.maker_id)).size,n);
 assert.ok(matches.every((p,i)=>!i||matches[i-1].hits.length>=p.hits.length));
});

test('sizing formats apply only to the associated garment, excluding any material change',()=>{
 const item=(title,name,value)=>({title,options:[{name,position:1,values:[value]}],variants:[{option1:value}]});
 assert.ok(simpleApparelOptions(item('Triangle Bra','Bra Size','34bc')));
 assert.ok(simpleApparelOptions(item('Cotton Tee','Size','XXLarge')));
 assert.ok(!simpleApparelOptions(item('Cotton Tee','Bra Size','34bc')));
 assert.ok(!simpleApparelOptions(item('Triangle Bra','Bra Size','34bc Silk')));
 assert.ok(!simpleApparelOptions(item('Triangle Bra','Fabric','32ab')));
});
