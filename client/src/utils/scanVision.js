import {labelBrand} from './shopping.js';
import {signCanvas} from './scanLettering.js';
import {findBrands,suggestedItem} from './scanMatch.js';

let loading;
function ocrLibrary() {
  if (window.Tesseract?.createWorker) return Promise.resolve(window.Tesseract);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = '/ocr/tesseract.min.js';
      const fail = () => { tag.remove(); loading = null; reject(new Error('Reader unavailable')); };
      tag.onerror = fail;
      tag.onload = () => window.Tesseract?.createWorker ? resolve(window.Tesseract) : fail();
      document.head.appendChild(tag);
    });
  }
  return loading;
}


const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export function tapBox({x,y},ratio){
  const w=clamp(.47/ratio,.28,.62), h=clamp(.27*ratio,.19,.34);
  return {x:clamp(x-w/2,0,1-w),y:clamp(y-h/2,0,1-h),w,h};
}
export function getCrop(img,b,maxSize=1350){
  const iw=img.videoWidth??img.naturalWidth,ih=img.videoHeight??img.naturalHeight;
  const w=iw*b.w,h=ih*b.h,scale=Math.min(3,maxSize/Math.max(w,h));
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,b.x*iw,b.y*ih,w,h,0,0,c.width,c.height);
  return c;
}
function contrastCopy(c,height=c.height){
  const t=document.createElement('canvas');
  t.width=c.width;t.height=height;
  const g=t.getContext('2d');
  g.drawImage(c,0,Math.floor((t.height-c.height)/2));
  const pixels=g.getImageData(0,0,t.width,t.height);
  let n=0;
  for(let i=0;i<pixels.data.length;i+=4)n+=pixels.data[i+1];
  const invert=n*4/pixels.data.length<126;
  for(let i=0;i<pixels.data.length;i+=4){
    const v=.3*pixels.data[i]+.59*pixels.data[i+1]+.11*pixels.data[i+2];
    const p=128+((invert?255-v:v)-128)*1.8;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=p;
  }
  g.putImageData(pixels,0,0);return t;
}
// Subtract a soft estimate of illumination before boosting the print. A
// curved bottle can have a bright stripe and deep shadows in the same frame.
// Used on the fallback only. Never paint on the original camera snapshot.
export function enhancePrint(pixels,background){
 let dark=0,light=0;
 const luma=(p,i)=>(p[i]*77+p[i+1]*150+p[i+2]*29)/256;
 for(let i=0;i<pixels.length;i+=16){
  const delta=luma(pixels,i)-luma(background,i);
  if(delta< -8)dark+=delta*delta;
  if(delta>8)light+=delta*delta;
 }
 const gain=light>dark*1.2?-5:5;
 for(let i=0;i<pixels.length;i+=4){
  const v=222+gain*(luma(pixels,i)-luma(background,i));
  pixels[i]=pixels[i+1]=pixels[i+2]=v;
 }
}
function evenLighting(frame){
 const small=document.createElement('canvas'),copy=document.createElement('canvas');
 const {width:w,height:h}=frame;
 const scale=Math.max(12,Math.max(w,h)/40);
 small.width=Math.max(1,Math.round(w/scale));small.height=Math.max(1,Math.round(h/scale));
 const avg=small.getContext('2d');
 avg.imageSmoothingQuality='high';
 avg.drawImage(frame,0,0,small.width,small.height);
 copy.width=w;copy.height=h;
 const g=copy.getContext('2d',{willReadFrequently:true});
 g.drawImage(small,0,0,w,h);
 const shade=g.getImageData(0,0,w,h);
 g.drawImage(frame,0,0);
 const print=g.getImageData(0,0,w,h);
 enhancePrint(print.data,shade.data);
 g.putImageData(print,0,0);
 return copy;
}
// All readers share one local English worker. Clearing a photo drops its queue.
let generation=0, queue=Promise.resolve(),worker=null, workerVersion=0, active=null, idleTimer;
let pendingFrames=new WeakMap();
function dispose(){
  clearTimeout(idleTimer);
  workerVersion++;
  if(worker)worker.terminate();
  worker=null;
}
export function cancelRead({keepIdle=false}={}){
  generation++;queue=Promise.resolve();pendingFrames=new WeakMap();
  // Dropping an old panel must invalidate queued frames, even before their
  // first tick. Only a finished worker may run out its existing idle timer.
  if(keepIdle&&!active)return;
  active?.fail(); active=null; dispose();
}
// When a tap splits a long word, try a wider band. Inspect only a word
// that crosses the tap, never the closest brand hiding in a different aisle.
export function widerBox(point,ratio){
  const w=clamp(.98/Math.min(ratio,1.2),.75,.98);
  const h=clamp(ratio*.36,.29,.85);
  return {x:clamp(point.x-w/2,0,1-w),y:clamp(point.y-h/2,0,1-h),w,h};
}
export function wordAtTap(blocks,x,y,profiles){
  for(const block of blocks||[])for(const p of block.paragraphs||[])
    for(const line of p.lines||[])for(const word of line.words||[]){
      const b=word.bbox;
      if(!b||x<b.x0||x>b.x1||y<b.y0||y>b.y1||word.confidence<62)continue;
      const text=word.text?.trim();
      if(text&&findBrands(profiles,text).some(m=>m.level!=='possible'))return text;
    }
  return '';
}
function withReader(notify,operation){
  const ticket=generation;
  const result=queue.then(async()=>{
    if(ticket!==generation)throw Error('Photo changed');
    clearTimeout(idleTimer);
    let rejectNow,failed=false;
    const interrupted=new Promise((_,reject)=>{rejectNow=reject});
    const job={fail(){failed=true;rejectNow(new Error('Read interrupted'))}};
    active=job;
    const limit=setTimeout(job.fail,35000);
    const current=()=>ticket===generation&&active===job&&!failed;
    async function recognize(){
      if(!worker){
        notify?.('Loading the reader on this device…');
        const library=await ocrLibrary();
        if(!current())return;
        const base=window.location.origin+'/ocr';
        // A worker can outlive several panel queues for the same item.
        const version=workerVersion;
        const opened=await library.createWorker('eng',1,{
          workerPath:base+'/worker.min.js',corePath:base,langPath:base,
          workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{if(version===workerVersion)active?.fail()}
        });
        if(!current()){opened.terminate();return}
        worker=opened;
      }
      const engine=worker;
      async function read(canvas,mode,options={text:true}){
        if(!current())throw Error('Photo changed');
        await engine.setParameters({tessedit_pageseg_mode:mode});
        if(!current())throw Error('Photo changed');
        const {data}=await engine.recognize(canvas,{},options);
        if(!current())throw Error('Photo changed');
        return data;
      }
      return operation(read);
    }
    try{return await Promise.race([recognize(),interrupted])}
    catch(e){if(active===job)dispose();throw e}
    finally{
      clearTimeout(limit);
      if(active===job){active=null;idleTimer=setTimeout(dispose,25000)}
    }
  });
  queue=result.catch(()=>{});
  return result;
}

export function readNames(c,profiles,expand,notify,hasHint=false,tag=false){
  return withReader(notify,async read=>{
    notify?.('Reading selected area…');
    const first=await read(c,tag?'6':'11');
    if(tag)return {text:(first.text||'').trim().slice(0,1500)};
    let text=(first.text||'').trim().slice(0,400);
    if(hasHint||labelBrand(text)||findBrands(profiles,text).length)return {text};
    let area=null;
    if(expand){
      notify?.('Checking the line under your tap…');
      area=expand();
      const line=signCanvas(area);
      if(line){
        const cleaned=await read(line,'7');
        const value=(cleaned.text||'').trim().slice(0,200);
        if(labelBrand(value)||findBrands(profiles,value).length)return {text:value,wide:true};
      }
    }
    // Centered strip for small names on busy packaging.
    const second=await read(contrastCopy(c,Math.max(1,Math.round(c.height*.37))),'7');
    const short=(second.text||'').trim().slice(0,400);
    if(short&&(labelBrand(short)||findBrands(profiles,short).length||suggestedItem(short)||!text))text=short;
    if(area&&!findBrands(profiles,text).length){
      const data=await read(area.canvas,'11',{text:true,blocks:true});
      const word=wordAtTap(data.blocks,area.x,area.y,profiles);
      if(word)return {text:word,wide:true};
    }
    return {text};
  });
}

// Keep even the edges of the label. Ingredients and percentages can span
// several lines, and a statement below the list may qualify the whole list.
export async function readVeganText(source,onStatus){
  if(!source)return '';
  const live=source.videoWidth!=null;
  const still=!live&&typeof source.getContext==='function'&&source.width&&source.height;
  if(live ? source.readyState<2||!source.videoWidth||!source.videoHeight
          : !still&&(!source.naturalWidth||!source.naturalHeight))return '';
  // Freeze the frame before the first await. Overlapping ticks on a slow
  // phone share the in-flight read rather than queueing stale pictures.
  if(live&&pendingFrames.has(source))return pendingFrames.get(source);
  const frame=still?source:getCrop(source,{x:0,y:0,w:1,h:1},live?1440:2048);
  const result=withReader(onStatus,async read=>{
    onStatus?.('Reading the label on this device…');
    const block=await read(frame,'6');
    const text=(block.text||'').trim();
    const broken=/\b[a-z]{2,4} [b-hj-z][.,](?:\s|$)/i.test(text);
    if(text&&!broken&&(block.confidence==null||block.confidence>=88))return text;
    // Retry unclear frames as scattered text. Never join two OCR passes:
    // that could move an ingredient across a “may contain” boundary.
    onStatus?.('Checking faint or scattered text…');
    const sparse=await read(evenLighting(frame),'11');
    const retry=(sparse.text||'').trim();
    const fuller=broken&&sparse.confidence>=80&&retry.length>text.length;
    return retry&&(!text||fuller||sparse.confidence>block.confidence&&retry.length>=text.length*.75)?retry:text;
  });
  if(!live)return result;
  pendingFrames.set(source,result);
  try{return await result}
  finally{if(pendingFrames.get(source)===result)pendingFrames.delete(source)}
}

// Limit the classifier to concrete product descriptors. No brand from appearance alone.
const labels={
  sweatshirt:'sweatshirt',jersey:'jersey',cardigan:'cardigan',jean:'jeans',jeans:'jeans',
  'running shoe':'running shoes','loafer':'loafers','sandal':'sandals','cowboy boot':'cowboy boots',
  'trench coat':'trench coat','fur coat':'coat','suit':'suit','miniskirt':'mini skirt',
  'hoopskirt':'skirt','gown':'gown','kimono':'kimono','poncho':'poncho','bow tie':'bow tie',
  'bowtie':'bow tie','bikini':'swimsuit','maillot':'swimsuit','sock':'socks','purse':'purse',
  'backpack':'backpack','shopping basket':'basket','wallet':'wallet','sunglasses':'sunglasses',
  'sunglass':'sunglasses','cowboy hat':'cowboy hat','sombrero':'hat','umbrella':'umbrella',
  'coffee mug':'coffee mug','cup':'cup','espresso':'coffee','water bottle':'water bottle',
  'beer bottle':'bottle','sweatband':'sweatband','sneaker':'sneakers','t-shirt':'t-shirt',
  'laptop':'laptop','headphone':'headphones','cellular telephone':'mobile phone','watch':'watch'
};
let classifier;
async function loadClassifier(){
  const src='/vision/vision_bundle.mjs';
  const {FilesetResolver,ImageClassifier}=await import(/* @vite-ignore */ src);
  const files=await FilesetResolver.forVisionTasks('/vision/wasm');
  return ImageClassifier.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/model.tflite',delegate:'CPU'},runningMode:'IMAGE',maxResults:3});
}
export async function classifyItem(canvas){
  if(!classifier)classifier=loadClassifier().catch(err=>{classifier=null;throw err});
  const model=await classifier;
  const [best,runnerUp]=model.classify(canvas).classifications[0].categories;
  if(!best||best.score<.35||best.score-(runnerUp?.score||0)<.13)return '';
  const label=best.categoryName?.split(',')[0].trim().toLowerCase();
  return Object.hasOwn(labels,label)?labels[label]:'';
}

export function sampleColor(canvas){
  const c=document.createElement('canvas');c.width=c.height=20;
  const g=c.getContext('2d');
  g.drawImage(canvas,0,0,20,20);
  const {data}=g.getImageData(0,0,20,20),counts={};
  for(let i=0;i<data.length;i+=4){
    const r=data[i],v=data[i+1],b=data[i+2],hi=Math.max(r,v,b),lo=Math.min(r,v,b);
    const d=hi-lo;
    const h=((hi===r?(v-b)/d:hi===v?2+(b-r)/d:4+(r-v)/d)*60+360)%360;
    const name=hi<43?'black':d<22?(hi>213?'white':'gray'):
      hi>195&&d<67&&h<70?'cream':h<15||h>=348?(hi>219&&v>110?'pink':'red'):
      h<45?(hi<180?'brown':'orange'):h<70?'yellow':h<170?'green':h<255?(hi<125?'navy':'blue'):
      h<302?'purple':'pink';
    counts[name]=(counts[name]||0)+1;
  }
  const [name,n]=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  return n>=190?name:'';
}



// Same normalized MobileNet features as the catalog index. No photo uploads.
let garmentModel;
async function loadGarmentModel(){
 const src='/vision/vision_bundle.mjs';
 const {FilesetResolver,ImageEmbedder}=await import(/* @vite-ignore */ src);
 return ImageEmbedder.createFromOptions(await FilesetResolver.forVisionTasks('/vision/wasm'),{
  baseOptions:{modelAssetPath:'/vision/garment.tflite'},l2Normalize:true,quantize:true
 });
}
export async function garmentFeatures(canvas){
 garmentModel??=loadGarmentModel().catch(e=>{garmentModel=null;throw e});
 const vector=(await garmentModel).embed(canvas).embeddings[0].quantizedEmbedding;
 return new Int8Array(vector.buffer,vector.byteOffset,vector.byteLength).slice();
}
