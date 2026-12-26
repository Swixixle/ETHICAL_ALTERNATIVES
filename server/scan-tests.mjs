// Run with node server/scan-tests.mjs. All images and profiles are synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scanPixels, scanSymbols } from '../client/src/utils/scanSymbols.js';
import { findBrands, suggestedItem } from '../client/src/utils/scanMatch.js';

const profiles = [
  {slug: 'target', name: 'Target'},
  {slug: 'apple', name: 'Apple Inc.'},
  {slug: 'nike', name: 'Nike'},
  {slug: 'microsoft', name: 'Microsoft'},
  {slug: 'northwind', name: 'Northwind', parent: 'Sample Holdings', aliases: ['Sample Goods']},
];

test('ambiguous words need confirmation and do not match in ordinary sentences', () => {
  assert.deepEqual(findBrands(profiles, 'daily exercise target and an apple'), []);
  const hits = findBrands(profiles, 'Target');
  assert.deepEqual(hits.map(h => [h.slug, h.level]), [['target', 'possible']]);
  const both = findBrands(profiles, 'Nike and Microsoft');
  assert.deepEqual(both.map(h => h.slug).sort(), ['microsoft', 'nike']);
  assert.ok(both.every(h => h.level === 'possible'));
});

test('archived relationships and OCR corrections are tentative', () => {
  assert.deepEqual(findBrands(profiles, 'Sample Holdings'), []);
  assert.equal(findBrands(profiles, 'Sample Holdings', true)[0].level, 'possible');
  assert.equal(findBrands(profiles, 'Sample Goods')[0].level, 'possible');
  assert.equal(findBrands(profiles, 'Micr0soft')[0].level, 'possible');
});

test('item suggestions use a single unambiguous item and normalized descriptors', () => {
  for (const [input, expected] of [
    ['COTTON striped navy T-shirts', 'navy striped cotton t-shirt'],
    ['Ceramic coffee mug', 'ceramic mug'],
    ['trousers', 'pants'],
    ['running shoes and socks', ''],
    ['red or blue hoodie', ''],
    ['unrecognized item', ''],
    ['a'.repeat(300) + ' coat', ''],
  ]) assert.equal(suggestedItem(input), expected, input);
});

test('raw OCR text never appears in brand results or suggested shopping terms', () => {
  const secret = 'private-741@example.invalid Order ZX490';
  const text = 'Nike black hoodie ' + secret;
  assert.deepEqual(findBrands(profiles, text), findBrands(profiles, 'Nike black hoodie'));
  assert.equal(findBrands(profiles, text)[0].slug, 'nike');
  assert.equal(suggestedItem(text), 'black hoodie');
  assert.equal(suggestedItem(secret), '');
});

const W = 220;
const red = 0xcc0000, white = 0xffffff, black = 0x000000;
function expectMark(pixel, slug) {
  const data = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const rgb = pixel(x, y);
    data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], (y * W + x) * 4);
  }
  assert.deepEqual(scanPixels(data, W, W).map(h => h.slug), slug ? [slug] : []);
}

function ring(cx, cy, radius, core = true) {
  return (x, y) => {
    const r = Math.hypot(x - cx, y - cy) / radius;
    return (core && r <= 1 / 3) || (r >= 2 / 3 && r <= 1) ? red : white;
  };
}
function panes(left, top, size, gap, swap = false) {
  const colors = [0xf25022, 0x7fba00, 0x00a4ef, 0xffb900];
  if (swap) [colors[1], colors[2]] = [colors[2], colors[1]];
  return (x, y) => {
    const cell = d => d < 0 || d % (size + gap) >= size ? -1 : Math.floor(d / (size + gap));
    const col = cell(x - left), row = cell(y - top);
    return col < 0 || row < 0 || col > 1 || row > 1 ? white : colors[2 * row + col];
  };
}

test('missing crops, solid colors and block text provide no symbol hint', () => {
  assert.deepEqual(scanSymbols(null), []);
  assert.deepEqual(scanPixels(new Uint8Array(4), W, W), []);
  for (const color of [white, black, red, 0xffc400, 0x559900]) expectMark(() => color);
  const ok = ['1110101', '1010110', '1010100', '1010110', '1110101'];
  expectMark((x, y) => ok[Math.floor((y - 80) / 12)]?.[Math.floor((x - 68) / 12)] === '1' ? black : white);
});

test('bullseye needs a center dot and must be near the chosen area', () => {
  expectMark(ring(110, 110, 55), 'target');
  expectMark(ring(92, 106, 40), 'target');
  expectMark(ring(110, 110, 60, false));
  expectMark(ring(27, 28, 22));
});

test('four panes need gaps and the correct color order', () => {
  expectMark(panes(55, 55, 52, 5), 'microsoft');
  expectMark(panes(55, 55, 52, 0));
  expectMark(panes(55, 55, 52, 5, true));
});

test('conflicting shape hints cancel each other', () => {
  const left = ring(60, 105, 30), right = panes(124, 80, 31, 3);
  expectMark(left, 'target');
  expectMark(right, 'microsoft');
  expectMark((x, y) => x < 110 ? left(x, y) : right(x, y));
});

// Scan-line crossing parity for simple silhouette fixtures.
function polygon(points) {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [a, b] = points[i], [c, d] = points[j];
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
    }
    return inside ? black : white;
  };
}

test('a curved taper can suggest a mark, a straight check cannot', () => {
  expectMark(polygon([[46,80],[43,95],[45,105],[53,111],[66,113],[200,80],
    [68,140],[54,144],[42,144],[32,140],[24,132],[20,121],[23,109],[31,95]]), 'nike');
  expectMark(polygon([[20,132],[48,102],[61,117],[200,77],[60,145]]));
});
