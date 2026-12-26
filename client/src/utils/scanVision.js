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
  const iw=img.naturalWidth,ih=img.naturalHeight;
  const w=iw*b.w,h=ih*b.h,scale=Math.min(3,maxSize/Math.max(w,h));
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,b.x*iw,b.y*ih,w,h,0,0,c.width,c.height);
  return c;
}
function strip(c){
  // A second, centered pass for small, high-contrast names on busy packaging.
  const t=document.createElement('canvas');
  t.width=c.width;t.height=Math.max(1,Math.round(c.height*.37));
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
let active=null;
export function cancelRead(){
  if(active){active.stop();active=null}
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
export function readNames(c,profiles,expand){
  cancelRead();
  let worker,fail,timer,stopped=false;
  const aborted=new Promise((_,reject)=>{fail=()=>reject(new Error('Reader interrupted'))});
  const job={stop(){stopped=true;fail();clearTimeout(timer);worker?.terminate()}};
  active=job;
  timer=setTimeout(job.stop,45000);
  async function run(){
    const library=await ocrLibrary();
    if(stopped)return;
    const base=window.location.origin+'/ocr';
    worker=await library.createWorker('eng',1,{
      workerPath:base+'/worker.min.js',corePath:base,langPath:base,
      workerBlobURL:false,cacheMethod:'none',errorHandler:fail
    });
    if(stopped){worker.terminate();return}
    let text='';
    for(const mode of ['11','7']){
      await worker.setParameters({tessedit_pageseg_mode:mode});
      if(stopped)return;
      const {data}=await worker.recognize(mode==='11'?c:strip(c));
      if(stopped)return;
      const value=(data.text||'').trim().slice(0,400);
      if(value && (mode==='11'||findBrands(profiles,value).length||suggestedItem(value)||!text))text=value;
      if(findBrands(profiles,text).length)break;
    }
    if(expand&&!findBrands(profiles,text).length&&!stopped){
      const area=expand();
      await worker.setParameters({tessedit_pageseg_mode:'11'});
      if(stopped)return;
      const {data}=await worker.recognize(area.canvas,{},{text:true,blocks:true});
      if(stopped)return;
      const word=wordAtTap(data.blocks,area.x,area.y,profiles);
      if(word)return {text:word,wide:true};
    }
    return {text};
  }
  return Promise.race([run(),aborted]).finally(()=>{
    clearTimeout(timer);
    if(!stopped)worker?.terminate();
    if(active===job)active=null;
  });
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

