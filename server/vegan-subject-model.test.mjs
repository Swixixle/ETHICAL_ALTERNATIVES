import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copySubjectMask, segmentSubject} from '../client/src/utils/subjectModel.js';

const point = {x: .2, y: .5};
const mask = (values, width = 6) => ({
  width, height: values.length / width, getAsFloat32Array: () => values
});

test('the tapped foreground stays high regardless of channel order', () => {
  const left = new Float32Array([1,1,1,0,0,0,1,1,1,0,0,0]);
  const right = left.map(v => 1 - v);
  for (const confidenceMasks of [[mask(left), mask(right)], [mask(right), mask(left)]]) {
    const out = copySubjectMask({confidenceMasks}, point);
    assert.deepEqual(out, {width: 6, height: 2, data: left});
    assert.deepEqual(copySubjectMask({confidenceMasks}, {x: 1, y: 1}).data, right);
  }
});

test('detach probabilities before MediaPipe releases the result', () => {
  const values = new Float32Array([-.01,.2,.4,.6,.8,1.01]);
  const {data} = copySubjectMask({confidenceMasks: [mask(values)]}, point);
  values.fill(0);
  assert.deepEqual(data, new Float32Array([0,.2,.4,.6,.8,1]));
});

test('bad masks and invalid or canceled taps fail without loading assets', async () => {
  assert.throws(() => copySubjectMask({}, point));
  assert.throws(() => copySubjectMask({confidenceMasks: [mask([0,NaN,0,0,0,0])]}, point));
  assert.throws(() => copySubjectMask({confidenceMasks: [mask([0,1,1])]}, point));
  const canvas = {width: 32, height: 16};
  for (const x of [undefined, null, NaN, -.1, 1.2]) {
    await assert.rejects(segmentSubject(canvas, {x, y: .2}), /Select a point/);
  }
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(segmentSubject(canvas, point, {signal: controller.signal}), {name: 'AbortError'});
});
