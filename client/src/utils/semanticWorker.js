import { imageSize, modelBase, semanticMatch, semanticItem } from './semanticScores.js';

const base = new URL(modelBase, self.location.origin).href;
const progress = message => self.postMessage({progress: message});
async function asset(name) {
  const response = await fetch(base + name, {credentials: 'omit', mode: 'same-origin'});
  if (!response.ok) throw new Error('Missing optional asset');
  return response;
}

async function init() {
  progress('Loading the visual model on this device…');
  const runtimeURL = base + 'ort.wasm.min.mjs';
  const ort = await import(/* @vite-ignore */ runtimeURL);
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.numThreads = 1;
  const manifest = await (await asset('manifest.json')).json();
  const vectors = new Float32Array(await (await asset('labels.bin')).arrayBuffer());
  const response = await asset('vision.onnx');
  // Read into a single allocation. Do not retain a second 89 MB staging copy.
  if (!(manifest.bytes > 0 && manifest.bytes < 100000000)) throw new Error('Bad model size');
  const bytes = new Uint8Array(manifest.bytes);
  const reader = response.body.getReader();
  let offset = 0, shown = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    bytes.set(value, offset);
    offset += value.length;
    const percent = Math.floor(100 * offset / bytes.length);
    if (percent >= shown + 5) {
      shown = percent;
      progress('Loading the visual model · ' + percent + '%');
    }
  }
  if (offset !== bytes.length) throw new Error('Incomplete model');
  progress('Starting visual recognition…');
  const session = await ort.InferenceSession.create(bytes, {executionProviders: ['wasm']});
  return {ort, session, vectors, labels: manifest.labels, items: manifest.items};
}

let model, itemVectors;
self.onmessage = async ({data: {images, item}}) => {
  try {
    model ??= await init();
    const {ort, session, vectors, labels} = model;
    const outputs = [];
    for (const values of images) {
      progress(['Checking the selected product…','Comparing a second view…','Looking at the logo…','Checking detail…'][outputs.length]);
      const input = new ort.Tensor('float32', values, [1, 3, imageSize, imageSize]);
      const result = await session.run({pixel_values: input}, ['image_embeds']);
      outputs.push(result.image_embeds.data);
    }
    let category = '';
    if (item && model.items) {
      try {
        itemVectors ??= new Float32Array(await (await asset('items.bin')).arrayBuffer());
        category = semanticItem(outputs.slice(0,2), itemVectors, model.items);
      } catch { /* The brand result is independent of this optional index. */ }
    }
    const whole=semanticMatch(outputs.slice(0,2),vectors,labels);
    const detail=outputs.length===4?semanticMatch(outputs.slice(2),vectors,labels):[];
    // A conflicting logo and package may be a store and a different maker.
    // Surface no positive brand guess from the model in that case.
    const conflict=detail.length&&whole.length&&detail[0].brand!==whole[0].brand;
    self.postMessage({results:conflict?[]:detail.length?detail:whole,item:category});
  } catch {
    self.postMessage({error: true});
  }
};
