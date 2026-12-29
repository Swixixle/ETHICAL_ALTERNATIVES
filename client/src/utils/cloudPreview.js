import {renderSubject} from './subjectRender.js';
import {getCrop} from './scanVision.js';
import {centerOf,fullFrame} from './sceneResults.js';

const size=1440;
// Encode the pixels shown in the preview, without the source file, filename,
// EXIF, OCR text, company reports or other selections.
function encode(canvas){
  if(!canvas?.width||!canvas.height)throw Error('Empty selection');
  for(const quality of [.89,.75,.58]){
    const url=canvas.toDataURL('image/jpeg',quality);
    if(url.startsWith('data:image/jpeg;base64,')&&url.length<1_400_000)return url;
  }
  throw Error('Image too large');
}

export function selectionPreview(source,pin){
  if(!source?.naturalWidth||!pin?.box)throw Error('No product');
  const {box,cutout,tag}=pin;
  const whole=!cutout&&box.w===1&&box.h===1;
  const canvas=cutout?renderSubject(source,cutout,{background:'#fff',maxSize:size,padding:.03})?.canvas:
    getCrop(source,box,size);
  return {url:encode(canvas),whole,point:pin.point||centerOf(box),
    label:whole?'Full photo':cutout?'Product cutout':tag?'Tag close-up':'Selected area'};
}

export function photoPreview(source){
  return encode(getCrop(source,fullFrame,size));
}

function jpeg(url){
  if(!url?.startsWith('data:image/jpeg;base64,'))throw Error('Invalid preview');
  return url.slice(url.indexOf(',')+1);
}
export function previewPayload(selection,scene){
  const image=jpeg(selection.url);
  if(selection.whole)return {consent:'full-photo',image};
  if(!scene)return {consent:'selection',image};
  const {x,y}=selection.point;
  return {consent:'selection+scene',image,scene:jpeg(scene),point:{x,y}};
}
