// MagicTouch v1 uses the single-image, single-keypoint API in tasks-vision 0.10.22.
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';

const source = 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite';
const response = await fetch(source, {signal: AbortSignal.timeout(90000), redirect: 'error'});
if (!response.ok) throw new Error('MagicTouch download failed: ' + response.status);
const bytes = Buffer.from(await response.arrayBuffer());
if (bytes.toString('ascii', 4, 8) !== 'TFL3' ||
    bytes.length < 1000000 || bytes.length > 64000000 ||
    bytes.readUInt32LE(0) >= bytes.length ||
    (response.headers.has('content-length') && bytes.length !== Number(response.headers.get('content-length')))) {
  throw new Error('Invalid or truncated MagicTouch TFLite artifact');
}
const md5 = response.headers.get('x-goog-hash')?.match(/md5=([^,\s]+)/)?.[1];
if (md5 && createHash('md5').update(bytes).digest('base64') !== md5) {
  throw new Error('MagicTouch storage checksum mismatch');
}
await mkdir('client/public/vision', {recursive: true});
await writeFile('client/public/vision/magic-touch-v1.tflite', bytes);
console.log('MagicTouch v1', bytes.length, 'bytes, SHA256', createHash('sha256').update(bytes).digest('hex'));
