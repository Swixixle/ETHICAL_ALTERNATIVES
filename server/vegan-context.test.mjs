import test from 'node:test';
import assert from 'node:assert/strict';
import {supplementNotes,menuNotes,contextSources} from '../client/src/utils/labelContext.js';

function keys(notes){
 for(const row of notes){
  assert.deepEqual(Object.keys(row).sort(),['key','reason','term']);
  assert.ok(row.key&&row.term&&row.reason);
 }
 const ids=notes.map(row=>row.key);
 assert.equal(ids.length,new Set(ids).size);
 return ids;
}
const facts=s=>keys(supplementNotes(s));
const menu=s=>keys(menuNotes(s));

test('English panel headings keep ordinary serving sizes and marketing out of the health reader',()=>{
 for(const text of [null,{},'', 'Nutrition Facts\nCalcium 50 mg','Protein powder 1 g',
   'Proprietary blend · NSF Certified for Sport','Drugstore facts','Vitamin B12','capsule 20 mg']){
  assert.deepEqual(supplementNotes(text),[]);
 }
 assert.deepEqual(facts('SUPPLEMENT\nFACTS'),['supplement']);
 assert.deepEqual(facts('DrugFacts: inactive ingredients'),['drug']);
});

test('facts panels flag printed units without exposing OCR numbers or making dosage recommendations',()=>{
 for(const amount of ['10 mg','12.5mcg','15 µg','2 g','5,000 IU','250μg','80 mg/mL']){
  const notes=supplementNotes('Supplement facts\nProprietary blend '+amount+'\nLot AB6544 patient@example.invalid');
  assert.deepEqual(keys(notes),['supplement','blend','amount']);
  assert.doesNotMatch(JSON.stringify(notes),/\d|example|patient|@|\btake\b/i);
 }
 assert.deepEqual(facts('Drug Facts\nActive ingredient: 1%\nInactive ingredients: glycerin'),['drug','amount']);
 assert.deepEqual(facts('Supplement Facts 50% DV, 30 servings. Directions: 100 mg'),['supplement']);
 assert.deepEqual(facts('Drug Facts\nWarnings: 500 mg. Directions: 2 tablets.'),['drug']);
 assert.deepEqual(facts('Supplement Facts. No proprietary blends. Net wt 400 g'),['supplement']);
});

test('mark wording suggests directory checks without treating ingredient standards or facilities as verified products',()=>{
 const marks='SUPPLEMENT FACTS\nUSP® Verified NSF Certified for Sport® Informed-Sport third-party tested';
 assert.deepEqual(facts(marks+' '+marks),['supplement','usp','sport','informed','thirdParty']);
 assert.deepEqual(facts('Supplement Facts NSF contents certified'),['supplement','nsf']);
 assert.deepEqual(facts('Supplement Facts: not USP Verified. Made in an NSF-certified facility.'),['supplement']);
 assert.deepEqual(facts('Drug Facts\nAcetaminophen USP 500 mg'),['drug','amount']);
 assert.deepEqual(facts('Supplement Facts\nGMP lab, no third-party testing'),['supplement']);
});

test('menu questions follow the dish or drink and never decide what its recipe or processing contains',()=>{
 const notes=menuNotes('Menu: Soup of the day, fries with house sauce, Caesar salad, beer and wine.');
 assert.deepEqual(keys(notes),['sauce','stock','cooking','fining']);
 for(const row of notes){
  assert.match(row.reason,/\?$/);
  assert.doesNotMatch(row.reason,/vegan|certified|safe|contains/i);
 }
 assert.deepEqual(menu('Restaurant menu: noodle bowl'),['menu']);
 assert.deepEqual(menu('Pad Thai'),['sauce']);
 assert.deepEqual(menu('Miso ramen'),['stock']);
 assert.deepEqual(menu('House red wine'),['fining']);
 assert.deepEqual(menu('Craft beer'),['fining']);
 assert.deepEqual(menu('Craft beer\nIngredients: barley, water, hops'),['fining']);
 assert.deepEqual(menu('Red wine sauce'),['sauce']);
 assert.deepEqual(menu('Beer battered fries'),['cooking']);
});

test('package labels, other senses and empty readings give no restaurant prompts',()=>{
 for(const s of [undefined,7,{},'Menu','No sauce','Wine glasses','Dressing gown','Wound dressing',
  'Root beer','Ginger beer','Champagne color','Red wine vinegar','Out of stock',
  'Drug Facts: sauce', 'Supplement Facts: red wine extract', 'Ingredients: broth, water, wine',
  'Nutrition Facts\nSalad dressing','Wine red hoodie']){
  assert.deepEqual(menuNotes(s),[],String(s));
 }
});

test('sources are fixed HTTPS links including searchable label and mark directories',()=>{
 const links=contextSources.map(s=>{
  assert.ok(s.label);
  const url=new URL(s.url);
  assert.equal(url.protocol,'https:');
  assert.equal(url.search,'');
  return url;
 });
 assert.equal(new Set(links.map(u=>u.href)).size,links.length);
 for(const host of ['dsld.od.nih.gov','dailymed.nlm.nih.gov','www.fda.gov','www.quality-supplements.org',
  'listings.nsf.org','www.nsfsport.com','sport.wetestyoutrust.com','www.gov.uk','www.vegansociety.com']){
  assert.ok(links.some(u=>u.hostname===host),host);
 }
});
