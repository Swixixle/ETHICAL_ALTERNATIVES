// MagicTouch v1 uses the single-image, single-keypoint API in tasks-vision 0.10.22.
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';

const root='https://storage.googleapis.com/mediapipe-models/';
async function install(model,file){
  const source=root+model;
  const response = await fetch(source, {signal: AbortSignal.timeout(90000), redirect: 'error'});
  if (!response.ok) throw new Error(file + ' download failed: ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.toString('ascii', 4, 8) !== 'TFL3' ||
      bytes.length < 1000000 || bytes.length > 64000000 ||
      bytes.readUInt32LE(0) >= bytes.length ||
      (response.headers.has('content-length') && bytes.length !== Number(response.headers.get('content-length')))) {
    throw new Error('Invalid or truncated vision TFLite artifact');
  }
  const md5 = response.headers.get('x-goog-hash')?.match(/md5=([^,\s]+)/)?.[1];
  if (md5 && createHash('md5').update(bytes).digest('base64') !== md5) {
    throw new Error('Vision model storage checksum mismatch');
  }
  await mkdir('client/public/vision', {recursive: true});
  await writeFile('client/public/vision/'+file, bytes);
  console.log(file, bytes.length, 'bytes, SHA256', createHash('sha256').update(bytes).digest('hex'));
}
await install('interactive_segmenter/magic_touch/float32/1/magic_touch.tflite','magic-touch-v1.tflite');
await install('object_detector/efficientdet_lite2/int8/1/efficientdet_lite2.tflite','products-v1.tflite');
