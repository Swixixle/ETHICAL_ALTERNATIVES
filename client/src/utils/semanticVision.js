import { imageSize, imageTensor, modelBase } from './semanticScores.js';

// Only the tiny capability manifest is fetched before opting in. A missing
// optional model must never break local OCR, barcode or geometric recognition.
export async function semanticAvailable() {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return false;
  try {
    const response = await fetch(modelBase + 'manifest.json', {
      signal: AbortSignal.timeout(4500), credentials: 'omit', cache: 'no-cache'
    });
    if (!response.ok) return false;
    const manifest = await response.json();
    return manifest.version === 1 && manifest.brands > 0;
  } catch {
    return false;
  }
}

// Never resize the source, include UI overlays, stretch a logo, or send
// coordinates or pixels to a server. The second view zooms into the tap.
function views(source, point, product = false) {
  const {width, height} = source;
  if (!width || !height) throw new Error('Select a product first.');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = imageSize;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.imageSmoothingQuality = 'high';
  const side = Math.min(width, height) * .76;
  const left = Math.max(0, Math.min(width - side, width * point.x - side / 2));
  const top = Math.max(0, Math.min(height - side, height * point.y - side / 2));
  const scale = imageSize / Math.max(width, height);
  const w = width * scale, h = height * scale;
  ctx.fillStyle = 'rgb(123,117,104)';
  ctx.fillRect(0, 0, imageSize, imageSize);
  ctx.drawImage(source, (imageSize-w)/2, (imageSize-h)/2, w, h);
  const read = () => imageTensor(ctx.getImageData(0, 0, imageSize, imageSize).data);
  const wide = read();
  if(product)ctx.fillStyle='#f7f6f1';
  ctx.fillRect(0, 0, imageSize, imageSize);
  if(product){
    // Preserve the entire silhouette in both views. A crop of the center
    // of a tall product can lose the handles, sleeves or cap that identify it.
    const sw=w*.84,sh=h*.84;
    ctx.drawImage(source,(imageSize-sw)/2,(imageSize-sh)/2,sw,sh);
  }else ctx.drawImage(source, left, top, side, side, 0, 0, imageSize, imageSize);
  return [wide, read()];
}

let worker, current, idle;
function release() {
  worker?.terminate();
  worker = null;
  clearTimeout(idle);
}

// Single-flight so two taps cannot hold two copies of the weights. Aborting
// also interrupts an in-flight download or a long-running WASM evaluation.
export async function semanticBrands(canvas, {
  signal, onProgress, onItem, detail, point = {x: .5, y: .5}
} = {}) {
  signal?.throwIfAborted();
  const images = views(canvas, point, !!onItem);
  if(detail)images.push(...views(detail,{x:.5,y:.5}));
  current?.abort();
  clearTimeout(idle);
  worker ??= new Worker(new URL('./semanticWorker.js', import.meta.url), {type: 'module'});
  return new Promise((resolve, reject) => {
    function finish(error, results) {
      if (current?.abort !== abort) return;
      current = null;
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (error) {
        release();
        reject(error);
      } else {
        idle = setTimeout(release, 60000);
        resolve(results);
      }
    }
    const abort = () => finish(new DOMException('Recognition canceled', 'AbortError'));
    const fail = () => finish(new Error('The optional visual model could not run on this device.'));
    const timeout = setTimeout(fail, 150000);
    current = {abort};
    signal?.addEventListener('abort', abort, {once: true});
    worker.onerror = worker.onmessageerror = fail;
    worker.onmessage = ({data}) => {
      if (data.progress) onProgress?.(data.progress);
      else if (Array.isArray(data.results)) {
        if (data.item && onItem) onItem(data.item);
        finish(null, data.results);
      }
      else fail();
    };
    try {
      worker.postMessage({images, item: !!onItem}, images.map(t => t.buffer));
    } catch { fail(); }
  });
}
