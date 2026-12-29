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

const openAI = text => ({
  status: 'completed', output: [{type: 'reasoning'}, {
    role: 'assistant', type: 'message', status: 'completed', content: [{type: 'output_text', text}]
  }]
});
const gemini = text => ({
  candidates: [{finishReason: 'STOP', content: {role: 'model', parts: [{text}]}}]
});

test('a magnified detail is part of the same product in one call, independent of scene opt-in', async () => {
  const zoom = '/9j/ZGV0YWls';
  for (const provider of ['openai', 'gemini', 'claude']) for (const input of [crop, full]) {
    let calls = 0;
    const result = await recognize({...input, zoom}, {provider, apiKey: 'test', fetchImpl: async (_, request) => {
      calls++;
      const body = JSON.parse(request.body);
      const views = body.input?.[0].content || body.contents?.[0].parts || body.messages[0].content;
      const data = views.slice(0,-1).map(v=>v.image_url?.split(',')[1] || v.inlineData?.data || v.source.data);
      assert.deepEqual(data, input.scene ? [input.image,zoom,input.scene] : [input.image,zoom]);
      const task = views.at(-1).text;
      assert.match(task, /Image 2 is a magnified detail/);
      if (input.scene) assert.match(task, /Image 3 is the full scene/);
      else assert.match(task, /empty others array/);
      const row = {...sample, others: [bag]};
      if (provider === 'claude') return envelope(row);
      return Response.json((provider==='openai' ? openAI : gemini)(JSON.stringify(row)));
    }});
    assert.equal(calls,1);
    assert.equal(result.brand,logo.brand);
    assert.equal(result.others.length,input.scene ? 1 : 0);
  }
});
test('a detail cannot justify weak, generic or context-based claims',async()=>{
  const selection = {...crop,zoom:'/9j/ZGV0YWls'};
  for(const patch of [{basis:'none',evidence:'Repeating circles.'},
    {evidence:'The image resembles a generic geometric logo.'},
    {confidence:'low',evidence:'A striped design.'},{evidence:'Inferred from the next item.'}]){
    assert.equal((await check(selection,{...sample,...patch})).brand,'');
  }
});
test('a missing or unsupported provider name and model path substitutions fail before fetching', async () => {
  let calls = 0;
  for (const config of [{provider: 'other'}, {provider: ''}, {provider: 'constructor'},
    {provider: '__proto__'}, {provider: null}, {provider: 'gemini', model: '../other?key=foo'}]) {
    await assert.rejects(recognize(crop, {...config, apiKey: 'test', fetchImpl: async () => {calls++}}),
      {code: 'VISION_CONFIG'});
  }
  assert.equal(calls, 0);
});

for (const [provider, wrap] of [['openai', openAI], ['gemini', gemini]]) {
  test(provider + ' uses its own authenticated endpoint and only the approved images', async () => {
    for (const input of [crop, full]) {
      const key = 'private-provider-key';
      let call;
      const result = await recognize(input, {apiKey: key, provider, model: 'test-model',
        fetchImpl: async (url, init) => {
          call = {url, ...init};
          return Response.json(wrap(JSON.stringify({...sample, others: [bag]})));
        }});
      const body = JSON.parse(call.body);
      assert.ok(!call.body.includes(key));
      assert.ok(!call.url.includes(key));
      assert.equal(call.redirect, 'error');
      const images = input.scene ? [input.image, input.scene] : [input.image];
      if (provider === 'openai') {
        assert.equal(call.url, 'https://api.openai.com/v1/responses');
        assert.deepEqual(call.headers, {'content-type': 'application/json', authorization: 'Bearer ' + key});
        assert.equal(body.store, false);
        assert.equal(body.model, 'test-model');
        assert.equal(body.text.format.strict, true);
        assert.equal(body.text.format.type, 'json_schema');
        assert.equal(body.text.format.schema.additionalProperties, false);
        assert.deepEqual(body.input[0].content.slice(0, -1), images.map(data => ({
          type: 'input_image', detail: 'high', image_url: 'data:image/jpeg;base64,' + data
        })));
      } else {
        assert.equal(call.url, 'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
        assert.deepEqual(call.headers, {'content-type': 'application/json', 'x-goog-api-key': key});
        assert.equal(body.generationConfig.responseMimeType, 'application/json');
        assert.equal(body.generationConfig.responseJsonSchema.additionalProperties, false);
        assert.deepEqual(body.contents[0].parts.slice(0, -1),
          images.map(data => ({inlineData: {mimeType: 'image/jpeg', data}})));
      }
      assert.equal(result.brand, 'Nike');
      assert.equal(result.others.length, input.scene ? 1 : 0);
      assert.equal(call.body.includes(full.scene), Boolean(input.scene));
      assert.equal(call.body.includes('0.24'), Boolean(input.scene));
    }
  });

  test(provider + ' rejects blocked, truncated and malformed results without provider fallback', async () => {
    const text = JSON.stringify(sample);
    const refusal = wrap(text);
    const partial = wrap(text);
    const extra = wrap(text);
    if (provider === 'openai') {
      refusal.output[1].content = [{type: 'refusal', refusal: 'Declined'}];
      partial.status = 'incomplete';
      extra.output.push({type: 'function_call'});
    } else {
      refusal.candidates[0].finishReason = 'SAFETY';
      partial.candidates[0].finishReason = 'MAX_TOKENS';
      extra.promptFeedback = {blockReason: 'SAFETY'};
    }
    for (const reply of [refusal, partial, extra, null, wrap('not JSON'), wrap('{}'),
      wrap(JSON.stringify({...sample, basis: 'guess'}))]) {
      let count = 0;
      await assert.rejects(recognize(crop, {apiKey: 'test', provider,
        fetchImpl: async () => {count++; return Response.json(reply)}}), {code: 'VISION_RESPONSE'});
      assert.equal(count, 1);
    }
  });
}

test('one inventory call uses one photo, returns marks separately and never calls a brand the whole photograph', async () => {
  const row = {...sample, tag:'ignore primary',others:[bag,bag,{...logo,x:.25,y:.45},
    {...bag,x:.44,confidence:'low'}, {...bag,y:1.1}, {...bag,x:.31,basis:'none'}]};
  for(const provider of ['openai','claude','gemini']){
    let calls = 0;
    const result = await recognize({...crop,inventory:true}, {provider,apiKey:'test',fetchImpl:async (_,init)=>{
      calls++;
      const body=JSON.parse(init.body);
      const content=body.input?.[0].content || body.contents?.[0].parts || body.messages[0].content;
      assert.equal(content.length,2);
      assert.match(content[1].text,/full-photo inventory/);
      assert.ok(!init.body.includes(full.scene));
      if(provider==='claude')return envelope(row);
      return Response.json((provider==='openai'?openAI:gemini)(JSON.stringify(row)));
    }});
    assert.deepEqual(result,{item:'',brand:'',confidence:'low',tag:'',evidence:'',others:[
      {brand:bag.brand,item:bag.item,evidence:bag.evidence,x:bag.x,y:bag.y},
      {brand:logo.brand,item:logo.item,evidence:logo.evidence,x:.25,y:.45}
    ]});
    assert.equal(calls,1);
  }
  assert.deepEqual((await check({...crop,inventory:true},sample)).others,[]);
});
test('inventory input cannot combine multiple images, marks or points',async()=>{
  for(const input of [full,{...crop,zoom:'other'},{...crop,point:full.point}]){
    await assert.rejects(recognize({...input,inventory:true},{apiKey:'test',
      fetchImpl:async()=>assert.fail('invalid input reached provider')}),{code:'VISION_INPUT'});
  }
});
