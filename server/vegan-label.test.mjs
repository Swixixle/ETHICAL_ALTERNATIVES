import test from 'node:test';
import assert from 'node:assert/strict';
import {assessVegan, veganSources} from '../client/src/utils/veganLabel.js';

const terms = evidence => evidence.map(entry => entry.term);
const empty = {status:'unknown', hits:[], ambiguous:[], traces:[], claim:''};

test('unreadable labels and a clean ingredient scan never earn a pass', () => {
  for (const label of [undefined, null, {}, '', 'vegetarian', '100% plant-based', '100% cotton',
    'Cruelty-free. Not tested on animals', 'Water, salt, sugar, sunflower oil, wheat flour']) {
    assert.deepEqual(assessVegan(label), empty, String(label));
  }
});

test('direct English food, fiber and cosmetic terms are sufficient individually', () => {
  for (const label of ['Contains: milk', 'WHEY PROTEIN', 'Sodium caseinate', 'casein', 'gelatine',
    'honey', 'cochineal extract', 'E-120', 'CI75470', 'carminic acid', 'cera alba', 'beeswax',
    'confectioner’s glaze', 'E904', 'collagen', 'hydrolyzed silk', 'Shell: 100% wool',
    '10% cashmere', 'genuine leather', 'fill: duck down', 'goose feathers', 'mohair', 'lanolin']) {
    const result = assessVegan(label);
    assert.equal(result.status, 'animal', label);
    assert.ok(result.hits[0]?.reason, label);
  }
});

test('OCR separators, direct warnings and E numbers yield deduplicated evidence in reading order', () => {
  const result = assessVegan('Ingredients: Milk, milk solids, E 120, whey. CONTAINS: MILK & EGG.');
  assert.deepEqual(terms(result.hits), ['milk', 'e120', 'whey', 'egg']);
  assert.deepEqual(result.traces, []);
  for (const label of ['E1200', 'eggplant', 'honeydew', 'butternut squash', 'butterfly', 'milkweed', 'silky']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
});

test('plant products, synthetic fabrics and everyday expressions do not imply animal content', () => {
  for (const label of ['Cocoa butter, peanut butter, shea butter, coconut milk powder',
    'Oat milk, almond milk, soy milk, rice milk, hemp milk, coconut cream',
    'Cashew cheese and soya yoghurt', 'Silk unsweetened almond milk',
    'butter beans, oyster mushrooms, milk thistle', 'fruit leather, cotton wool, corn silk',
    'faux fur, synthetic leather, PU leather, cactus leather', 'down alternative',
    'Button-down cotton shirt made in Turkey', 'Body butter', 'coconut\nmilk',
    'vegan leather upper', '100% vegan leather', 'vegan-friendly leather',
    'vegan suede, polyester lining', 'vegetable glycerine, sunflower lecithin']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
});

test('a negation or imitation in one clause does not hide the actual ingredient elsewhere', () => {
  for (const label of ['NO milk, eggs or honey.', 'Free from: dairy and eggs', 'Contains no whey',
    'Dairy-free, egg-free, made without honey', 'Does not contain gelatin or beeswax', 'Milk and egg free',
    'No whey protein or milk', 'No milk, soy, eggs or gluten', 'Whey protein-free']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
  for (const [label, hit] of [
    ['Dairy-free. INGREDIENTS: sugar, whey', 'whey'],
    ['Vegan leather upper. Lining: 10% wool', 'wool'],
    ['No honey. Made with beeswax', 'beeswax'],
    ['coconut milk, milk chocolate', 'milk'],
    ['synthetic leather, leather trim', 'leather'],
    ['No added sugar, milk powder', 'milk'],
  ]) {
    assert.deepEqual(terms(assessVegan(label).hits), [hit], label);
  }
});

test('dairy terms on food labels do not spill over to cosmetic creams and plant substitutes', () => {
  for (const label of ['HEAVY CREAM', 'Whipped cream', 'Heavy whipping cream',
    'Ingredients: pasteurized whole milk, cream, salt', 'Ingredients: cream, sugar',
    'Milk protein concentrate', 'Ingredients: salt, butter', 'Unsalted dairy butter',
    'Shell 80% lamb’s wool, 20% nylon', "100% lamb's wool"]) {
    assert.equal(assessVegan(label).status, 'animal', label);
  }
  for (const label of ['Body butter. Ingredients: shea butter, cocoa butter',
    'Face cream, moisturizer', 'Cream colored sweater', 'Cream of tartar',
    'Ingredients: water, coconut whipped cream, sugar', 'Dairy-free whipping cream',
    'Oat heavy whipping cream', 'Non-dairy ice cream']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
});

test('an allergen declaration resets advisory scope even across unpunctuated OCR lines', () => {
  const result = assessVegan('ALLERGENS: MAY CONTAIN MILK AND EGG\nCONTAINS: WHEY PROTEIN, SOY.');
  assert.equal(result.status, 'animal');
  assert.deepEqual(terms(result.hits), ['whey']);
  assert.deepEqual(result.traces, ['milk','egg']);
});

test('precautionary warnings stay separate from intentional ingredients and claims', () => {
  const result = assessVegan('SUITABLE FOR VEGANS. May also contain traces of milk, eggs and milk.');
  assert.equal(result.status, 'claimed');
  assert.equal(result.claim, 'suitable for vegans');
  assert.deepEqual(result.hits, []);
  assert.deepEqual(result.traces, ['milk', 'eggs']);
  for (const label of ['May contain\nmilk', 'Traces of milk', 'Made in a facility that processes milk',
    'Manufactured on shared equipment with milk', 'Processed in the same facility as milk']) {
    assert.deepEqual(assessVegan(label), {...empty, traces:['milk']}, label);
  }
  const mixed = assessVegan('May contain milk, eggs\nINGREDIENTS: oats, honey. May contain whey. Contains: fish');
  assert.deepEqual(terms(mixed.hits), ['honey', 'fish']);
  assert.deepEqual(mixed.traces, ['milk', 'eggs', 'whey']);
});

test('negative statements and questions are not vegan claims', () => {
  for (const label of ['NOT VEGAN','non-vegan','not suitable for vegans', 'Not certified vegan',
    'nonvegan', 'not\nvegan', 'Vegan: no', 'Not suitable for a vegan diet']) {
    const result = assessVegan(label);
    assert.equal(result.status, 'uncertain', label);
    assert.equal(result.claim, '');
    assert.ok(result.ambiguous[0]?.reason);
  }
  for (const label of ['Is it vegan?', 'vegan options', 'made with vegan ingredients', 'may be vegan',
    'Vegan-friendly synthetic leather', 'Vegan friendly faux leather upper', 'Lining: 100% vegan',
    'Leather-free shoes. The upper is vegan.']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
});

test('a claim never overrides a conflicting animal term or unresolved source', () => {
  assert.equal(assessVegan('Certified Vegan. Ingredients: water, oats').status, 'claimed');
  const conflict = assessVegan('100% VEGAN. Ingredients: glycerin, gelatin, E120');
  assert.equal(conflict.status, 'animal');
  assert.equal(conflict.claim, '100% vegan');
  assert.deepEqual(terms(conflict.hits), ['gelatin','e120']);
  assert.deepEqual(terms(conflict.ambiguous), ['glycerin']);
  assert.equal(assessVegan('Vegan-friendly. Glycerin').status, 'uncertain');
});

test('unknown origins stay unresolved unless a local qualifier supplies the source', () => {
  for (const label of ['glycerin', 'glycerol', 'mono- and diglycerides', 'e471', 'vitamin D3',
    'stearic acid', 'squalane', 'rennet', 'natural flavors', 'vegetable oil, glycerine']) {
    const result = assessVegan(label);
    assert.equal(result.status, 'uncertain', label);
    assert.ok(result.ambiguous[0].reason);
  }
  for (const label of ['vitamin D3 (from lichen)', 'plant-derived glycerin', 'glycerine (vegetable)',
    'microbial rennet', 'soy lecithin', 'plant based squalane']) {
    assert.deepEqual(assessVegan(label), empty, label);
  }
  assert.equal(assessVegan('Animal-derived glycerin').status, 'animal');
  assert.equal(assessVegan('Glycerine (bovine origin)').status, 'animal');
});

test('results contain only known vocabulary and sources have link labels', () => {
  const result = assessVegan('ORDER private123@example.invalid Milk. MAY CONTAIN: EGGS');
  assert.doesNotMatch(JSON.stringify(result), /private123|example|ORDER/);
  assert.ok(veganSources.length);
  for (const {label, url} of veganSources) {
    assert.ok(label);
    assert.equal(new URL(url).protocol, 'https:');
  }
});
