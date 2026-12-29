// MagicTouch v1 and the existing MediaPipe WASM runtime are both self-hosted.
// Only model assets are requested. Image pixels and the tap stay on this device.
let loading, idle;

async function createModel() {
  const src = '/vision/vision_bundle.mjs';
  const {FilesetResolver, InteractiveSegmenter} = await import(/* @vite-ignore */ src);
  const [files, response] = await Promise.all([
    FilesetResolver.forVisionTasks('/vision/wasm'),
    fetch('/vision/magic-touch-v1.tflite', {
      mode: 'same-origin', credentials: 'omit', signal: AbortSignal.timeout(45000)
    })
  ]);
  if (!response.ok) throw new Error('Object selection is unavailable.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(4, 8)) !== 'TFL3') throw new Error('Invalid object model.');
  return InteractiveSegmenter.createFromOptions(files, {
    baseOptions: {modelAssetBuffer: bytes, delegate: 'CPU'},
    outputConfidenceMasks: true,
    outputCategoryMask: false
  });
}

// Single-flight loading lets a new tap reuse a pending download. Release the
// native heap on idle, including when the photo was cleared during startup.
function getModel() {
  clearTimeout(idle);
  if (!loading) {
    loading = createModel().catch(error => {
      loading = null;
      throw error;
    });
  }
  const pending = loading;
  idle = setTimeout(() => {
    if (pending !== loading) return;
    loading = null;
    pending.then(model => model.close(), () => {});
  }, 90000);
  return pending;
}

// In the binary two-channel output, identify the prompted channel locally.
// A single confidence map is already foreground. Always detach the mask
// from MediaPipe memory before the result's close() releases its buffers.
export function copySubjectMask(result, point) {
  const masks = result?.confidenceMasks;
  if (!masks?.length || masks.length > 2) throw new Error('Missing foreground mask.');
  const {width, height} = masks[0];
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('Invalid mask dimensions.');
  }
  const x = Math.min(width - 1, Math.floor(point.x * width));
  const y = Math.min(height - 1, Math.floor(point.y * height));
  let selected, best = -Infinity;
  for (const mask of masks) {
    const pixels = mask.getAsFloat32Array();
    if (mask.width !== width || mask.height !== height || pixels.length !== width * height) {
      throw new Error('Inconsistent foreground mask.');
    }
    let sum = 0;
    for (let j = Math.max(0, y-1); j <= Math.min(height-1, y+1); j++) {
      for (let i = Math.max(0, x-1); i <= Math.min(width-1, x+1); i++) sum += pixels[j*width+i];
    }
    if (sum > best) {
      best = sum;
      selected = pixels;
    }
  }
  if (!selected) throw new Error('Invalid foreground mask.');
  const data = new Float32Array(selected);
  for (let i = 0; i < data.length; i++) {
    if (!Number.isFinite(data[i])) throw new Error('Invalid mask probability.');
    data[i] = Math.max(0, Math.min(1, data[i]));
  }
  return {data, width, height};
}

export async function segmentSubject(canvas, point, {signal, onProgress} = {}) {
  signal?.throwIfAborted();
  if (!canvas?.width || !canvas.height || ![point?.x, point?.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
    throw new Error('Select a point on the photo.');
  }
  const keypoint = {x: point.x, y: point.y};
  if (!loading) onProgress?.('Loading object selection on this device…');
  const model = await getModel();
  signal?.throwIfAborted();
  onProgress?.('Finding the product edges…');
  const result = model.segment(canvas, {keypoint});
  try {
    signal?.throwIfAborted();
    return copySubjectMask(result, keypoint);
  } finally {
    result.close();
  }
}
