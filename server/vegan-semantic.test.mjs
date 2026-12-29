import {test} from 'node:test';
import assert from 'node:assert/strict';
import {embeddingSize, imageSize, imageTensor, semanticItem, semanticMatch, unit} from '../client/src/utils/semanticScores.js';
import {semanticAvailable, semanticBrands} from '../client/src/utils/semanticVision.js';

// Orthogonal test vocabulary with one generic rejection class. These tests
// exercise the acceptance policy, not recognition accuracy on real products.
const labels = ['One', 'Two', null];
const index = new Float32Array(3 * embeddingSize);
for (let i = 0; i < labels.length; i++) index[i*embeddingSize+i] = 1;
const view = (a, b, background = .17) => {
  const values = new Float32Array(embeddingSize);
  values.set([a, b, background, Math.sqrt(1-a*a-b*b-background*background)]);
  return values;
};
const predict = (a, b = a) => semanticMatch([a, b], index, labels);

test('CLIP input is planar normalized RGB', () => {
  const n = imageSize ** 2;
  const pixels = new Uint8ClampedArray(n * 4);
  pixels.set([255, 128, 0, 255]);
  const input = imageTensor(pixels);
  assert.equal(input.length, n * 3);
  assert.ok(Math.abs(input[0] - 1.93034) < .001);
  assert.ok(Math.abs(input[n] - .1689) < .002);
  assert.ok(Math.abs(input[n*2] + 1.48022) < .001);
  assert.throws(() => imageTensor(pixels.subarray(1)));
});

test('two scales must agree and clear both competitors and generic labels', () => {
  const result = predict(view(.32, .24), view(.28, .21));
  assert.equal(result.length, 1);
  assert.equal(result[0].brand, 'One');
  assert.equal(result[0].method, 'semantic');
  assert.ok(Math.abs(result[0].score - .3) < .0001);
  assert.deepEqual(predict(view(.21, .13)), []);
  assert.deepEqual(predict(view(.28, .27)), []);
  assert.deepEqual(predict(view(.33, .12, .35)), []);
  assert.deepEqual(predict(view(.34, .24), view(.25, .32)), []);
  assert.throws(() => unit(new Float32Array(embeddingSize)));
  assert.throws(() => semanticMatch([view(.34,.2)], index, labels));
});

test('an unavailable worker does not trigger automatic image processing', async () => {
  assert.equal(await semanticAvailable(), false);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(semanticBrands(null, {signal: controller.signal}), {name: 'AbortError'});
});

test('item suggestions stay independent of brand guesses and require two agreeing views',()=>{
  const names=['shopping bag','tablet',null];
  const a=view(.31,.22),b=view(.23,.32);
  assert.equal(semanticItem([a,a],index,names),'shopping bag');
  assert.equal(semanticItem([b,b],index,names),'tablet');
  assert.equal(semanticItem([a,b],index,names),'');
  assert.equal(semanticItem([a,view(.31,.22,.34)],index,names),'');
  assert.equal(semanticItem([a,a],index,names.slice(1)),'');
});
