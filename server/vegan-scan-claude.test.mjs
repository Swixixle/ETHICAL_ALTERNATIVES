import test from 'node:test';
import assert from 'node:assert/strict';
import {recognize} from './scan-claude.mjs';

const crop = {image: '/9j/c2VsZWN0ZWQ='};
const full = {...crop, scene: '/9j/c2NlbmU=', point: {x: .24, y: .66}};
const logo = {item: 'sweatshirt', brand: 'Nike', basis: 'logo',
  evidence: 'A white swoosh is on the chest.', confidence: 'high'};
const bag = {item: 'shopping bag', brand: 'Target', basis: 'logo', x: .71, y: .38,
  evidence: 'Red bullseye on the front.', confidence: 'medium'};
const sample = {...logo, tag: '', others: []};
const envelope = (row, stop_reason = 'end_turn') => Response.json({
  content: [{type: 'text', text: JSON.stringify(row)}], stop_reason
});
const check = (input, row) => recognize(input, {apiKey: 'test', fetchImpl: async () => envelope(row)});

test('only the selected pixels go to the fixed provider by default', async () => {
  let call;
  const result = await recognize({...crop, point: full.point}, {
    apiKey: 'test', model: 'test-model',
    fetchImpl: async (url, init) => {
      call = {url, ...init};
      return envelope({...sample, others: [bag]});
    }
  });
  assert.equal(call.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(call.redirect, 'error');
  assert.equal(call.method, 'POST');
  assert.equal(call.headers['x-api-key'], 'test');
  const request = JSON.parse(call.body);
  assert.equal(request.model, 'test-model');
  assert.equal(request.output_config.format.type, 'json_schema');
  assert.equal(request.output_config.format.schema.additionalProperties, false);
  const [image, text] = request.messages[0].content;
  assert.deepEqual(image.source, {media_type: 'image/jpeg', type: 'base64', data: crop.image});
  assert.equal(text.type, 'text');
  assert.ok(!call.body.includes('0.24'));
  assert.deepEqual(result, {item: logo.item, brand: logo.brand, evidence: logo.evidence,
    confidence: 'high', tag: '', others: []});
});

test('a logo elsewhere in the scene never supplies the missing brand of a selection', async () => {
  const others = [bag, bag, {...bag, x: -1}, {...bag, y: '0.7'}, {...bag, x: .2, confidence: 'low'}];
  let content;
  const result = await recognize(full, {apiKey: 'test', fetchImpl: async (_, request) => {
    content = JSON.parse(request.body).messages[0].content;
    return envelope({...sample, basis: 'none', others, tag: '100%\u0000 cotton\n Size L'});
  }});
  assert.deepEqual(content.slice(0, 2).map(b => b.source.data), [full.image, full.scene]);
  assert.match(content[2].text, /x=0\.24, y=0\.66/);
  assert.deepEqual(result, {item: logo.item, brand: '', evidence: '', confidence: 'low',
    tag: '100% cotton Size L', others: [{item: bag.item, brand: bag.brand, evidence: bag.evidence, x: bag.x, y: bag.y}]});
});

test('ambiguous or unsupported product claims are suppressed', async () => {
  for (const patch of [{confidence: 'low'}, {evidence: ''}, {brand: 'unknown'},
    {evidence: 'Inferred from the nearby shop.'}, {basis: 'none'}]) {
    const response = await check(crop, {...sample, ...patch});
    assert.equal(response.brand, '');
    assert.equal(response.evidence, '');
    assert.equal(response.confidence, 'low');
  }
  const label = await check(crop, {...sample, basis: 'label', tag: 'NIKE\u202e    S'});
  assert.equal(label.tag, 'NIKE S');
});

test('malformed structures, overlong fields, partial and non-JSON replies fail closed', async () => {
  for (const row of [null, [], {brand: 'Test'}, {...sample, brand: 1},
    {...sample, confidence: 'sure'}, {...sample, basis: 'scene_inference'},
    {...sample, tag: 'x'.repeat(521)}, {...sample, others: {}}]) {
    await assert.rejects(check(crop, row), {code: 'VISION_RESPONSE'});
  }
  for (const reply of [envelope(sample, 'max_tokens'), envelope(sample, 'refusal'),
    new Response('bad JSON'), Response.json({stop_reason: 'end_turn', content: [{type: 'text', text: 'oops'}]})]) {
    await assert.rejects(recognize(crop, {apiKey: 'test', fetchImpl: async () => reply}),
      {code: 'VISION_RESPONSE'});
  }
});

test('invalid scene coordinates and missing configuration stop before fetch', async () => {
  const fetchImpl = async () => {throw Error('must not fetch')};
  await assert.rejects(recognize(crop, {fetchImpl}), {code: 'VISION_CONFIG'});
  for (const point of [null, {x: -.1, y: .5}, {x: 'test', y: .5}, {x: 0, y: Infinity}]) {
    await assert.rejects(recognize({...full, point}, {apiKey: 'test', fetchImpl}), {code: 'VISION_INPUT'});
  }
});

test('provider errors never echo details and are not automatically retried', async () => {
  let count = 0;
  const http = async () => {count++; return new Response('private content', {status: 429})};
  await assert.rejects(recognize(crop, {apiKey: 'test', fetchImpl: http}),
    {code: 'VISION_UPSTREAM', status: 429, message: 'Vision check unavailable'});
  assert.equal(count, 1);
  const network = async () => {throw Error('private content')};
  await assert.rejects(recognize(crop, {apiKey: 'test', fetchImpl: network}),
    {code: 'VISION_UPSTREAM', message: 'Vision check unavailable'});
});

test('aborting before and during a request stops recognition', async () => {
  const controller = new AbortController();
  const input = {...crop, signal: controller.signal};
  let count = 0;
  const fetchImpl = async (_, {signal}) => {
    count++;
    assert.equal(signal, controller.signal);
    controller.abort();
    signal.throwIfAborted();
  };
  for (let i = 0; i < 2; i++) {
    await assert.rejects(recognize(input, {apiKey: 'test', fetchImpl}), {name: 'AbortError'});
  }
  assert.equal(count, 1);
});
