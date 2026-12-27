import test from 'node:test';
import assert from 'node:assert/strict';
import {ingredientNotes, ingredientSources} from '../client/src/utils/labelIngredients.js';

const keys = text => ingredientNotes(text).map(({key,trace}) => (trace ? 'trace:' : '') + key);

test('dairy derivatives are grouped in label order and terms are deduplicated', () => {
  const notes = ingredientNotes('Whey protein, sodium caseinate, milk, casein, whey. Contains: MILK.');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].key, 'milk');
  assert.equal(notes[0].term, 'whey, sodium caseinate, milk, casein');
  assert.equal(notes[0].trace, false);
  assert.match(notes[0].reason, /milk/i);
  assert.deepEqual(keys('Lactose-free milk, egg yolk, ovalbumin'), ['milk','egg']);
  assert.deepEqual(keys('Ingredients: cream, salt'), ['milk']);
});

test('plant substitutes preserve the plant name without inventing dairy', () => {
  for (const input of ['Cacao butter, cocoa butter, shea butter, sunflower seed butter',
    'oat milk, coconut milk, coconut cream, coconut butter, rice milk',
    'body butter, milk thistle, oyster mushrooms, eggplant, nutmeg, buckwheat',
    'Non-dairy creamer, cream of tartar, butter beans, butternut squash', 'Face cream, 5¢ DEP']) {
    assert.deepEqual(keys(input), [], input);
  }
  assert.deepEqual(keys('Almond milk, peanut butter, cashew cheese, soy milk'), ['tree-nuts','peanut','soy']);
  assert.deepEqual(keys('Almondmilk, soybeans, tahini, benne seeds, groundnuts'), ['tree-nuts','soy','sesame','peanut']);
  assert.deepEqual(keys('Coconut milk, whole milk, soy lecithin, coconut milk powder'), ['milk','soy']);
});

test('named grains, fish, shellfish and sesame remain distinct', () => {
  const text = 'Spelt, wheat, rye, barley, tuna, anchovies, crustaceans (shrimp), sesame seeds, eggs';
  assert.deepEqual(keys(text), ['gluten','fish','shellfish','sesame','egg']);
  assert.deepEqual(keys('salmon, oysters, clams, crab meat, fish oil'), ['fish','shellfish']);
  assert.deepEqual(keys('oats, corn flour, buckwheat, rice, tapioca, lecithin, nuts'), []);
  assert.deepEqual(keys('gluten-free biscuit. Ingredients: wheat starch'), ['gluten']);
});

test('warnings remain separate even when the same group appears as an ingredient', () => {
  const text = 'Ingredients: milk chocolate, sugar. May also contain traces of MILK, eggs and soy. May contain whey.';
  const notes = ingredientNotes(text);
  assert.deepEqual(keys(text), ['milk','trace:milk','trace:egg','trace:soy']);
  assert.equal(notes[1].term, 'milk, whey');
  assert.deepEqual(keys('May contain\npeanuts and almonds\nCONTAINS: milk, EGG.'),
    ['trace:peanut','trace:tree-nuts','milk','egg']);
  for (const advisory of ['Made in a facility that also handles', 'Processed on shared equipment with',
    'Traces of', 'Manufactured in the same factory as', 'May contain']) {
    assert.deepEqual(keys(advisory + ' peanuts, sesame. Ingredients: soy.'),
      ['trace:peanut','trace:sesame','soy'], advisory);
  }
});

test('free-from lists and exclusion statements do not become ingredients', () => {
  for (const input of ['Gluten-free, soy-free, dairy-free, fragrance-free, palm oil-free',
    'Free from milk, eggs, soy and sesame.', 'Contains no peanut or tree nuts',
    'No added fragrance or parabens', 'Does not contain milk or eggs',
    'Made without SLS and SLES', 'Peanut and tree nut free', 'Milk and egg free',
    'No milk derivatives or eggs', 'No dairy ingredients, eggs or soy',
    'No phthalates, fragrances or parabens', 'Free from sulfates, parabens and phthalates',
    'Dairy, egg and soy-free', 'wheat and/or gluten-free', 'No sugar, no soy, no gluten']) {
    assert.deepEqual(keys(input), [], input);
  }
  assert.deepEqual(keys('Dairy free. Ingredients: sodium caseinate. May contain milk.'), ['milk','trace:milk']);
  assert.deepEqual(keys('No added sugar, milk powder. Free from eggs. May contain soy.'), ['milk','trace:soy']);
});

test('personal care names stand on their own and fragrance does not imply phthalates', () => {
  assert.deepEqual(keys('Parfum (fragrance), aqua, glycerin'), ['fragrance']);
  assert.deepEqual(keys('Sodium Laureth Sulfate, Sodium Lauryl Sulphate (SLS), parfum, methylparaben, phenoxyethanol, diethyl phthalate'),
    ['sulfates','fragrance','preservatives','phthalates']);
  assert.deepEqual(keys('Dimethylphthalate, dibutyl phthalate, methylisothiazolinone, SLES'), ['phthalates','preservatives','sulfates']);
  assert.deepEqual(keys('Sodium lauryl sulfoacetate, sodium sulfate, phosphates, unscented'), []);
});

test('only named palm oils are translated', () => {
  for (const item of ['palm oil', 'organic palm fruit oil', 'palm kernel oil', 'Elaeis Guineensis (Palm) Oil']) {
    assert.deepEqual(keys(item), ['palm'], item);
  }
  assert.deepEqual(keys('Vegetable oils, glycerin, sodium palmitate, vitamin A palmitate, palm sugar, palm hearts'), []);
});

test('output is restricted to fixed vocabulary, has no safety verdict and links to named sources', () => {
  for (const input of [undefined, null, '', 'water, rice, salt']) assert.deepEqual(ingredientNotes(input), []);
  const result = ingredientNotes('private123@example.invalid. Order #XYZ. Ingredients: cashews. May contain fish');
  assert.doesNotMatch(JSON.stringify(result), /private123|XYZ|example/);
  for (const row of result) {
    assert.deepEqual(Object.keys(row).sort(), ['key','reason','term','trace']);
    assert.equal(typeof row.trace, 'boolean');
    assert.ok(row.term && row.reason);
  }
  assert.ok(ingredientSources.length);
  for (const source of ingredientSources) {
    assert.ok(source.label);
    assert.equal(new URL(source.url).protocol, 'https:');
  }
});
