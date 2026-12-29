import {labelBrand} from './shopping.js';
import {signCanvas,signRows} from './scanLettering.js';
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

// A scene label must literally name its own profile. Search aliases can refer
// to a parent, a franchise, or even a former owner and aren't visual evidence.
const sceneKey=value=>String(value??'').normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f'’]/g,'').replace(/[&+]/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const sceneNames=new WeakMap();
function sceneIndex(profiles){
  const lookup=new Map();
  if(!Array.isArray(profiles))return lookup;
  if(sceneNames.has(profiles))return sceneNames.get(profiles);
  for(const p of profiles){
    if(!p?.slug||!p.name)continue;
    for(const raw of [p.name,p.slug]){
      const full=sceneKey(raw);
      const plain=full.replace(/^the /,'').replace(/ (?:incorporated|inc|corp|corporation|co|company|llc|ltd|plc)$/,'');
      for(const key of [full,plain]){
        if(key.length<2||!/[a-z]/.test(key))continue;
        // Never pick arbitrarily between two archive records with one name.
        if(lookup.has(key)&&lookup.get(key)?.slug!==p.slug)lookup.set(key,null);
        else lookup.set(key,p);
      }
    }
  }
  sceneNames.set(profiles,lookup);
  return lookup;
}

function validWord(word,width,height){
  const b=word?.bbox;
  return typeof word?.text==='string'&&word.text.length<=100&&word.text.trim()&&
    Number.isFinite(word.confidence)&&word.confidence>=62&&b&&
    [b.x0,b.x1,b.y0,b.y1].every(Number.isFinite)&&
    b.x0>=0&&b.y0>=0&&b.x0<b.x1&&b.y0<b.y1&&b.x1<=width&&b.y1<=height;
}
function adjacent(a,b){
  const h=Math.min(a.y1-a.y0,b.y1-b.y0);
  return b.x0>=a.x0&&b.x0-a.x1<=1.6*h&&Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)>=.42*h;
}
// Keep two occurrences of a logo on different products independently tappable.
function mergeReadings(hits,extra){
  for(const hit of extra){
    const {x,y,w,h}=hit.box;
    const same=hits.findIndex(({box:b})=>{
      const overlapX=Math.max(0,Math.min(x+w,b.x+b.w)-Math.max(x,b.x));
      const overlapY=Math.max(0,Math.min(y+h,b.y+b.h)-Math.max(y,b.y));
      return overlapX*overlapY>=.62*Math.min(w*h,b.w*b.h);
    });
    if(same===-1)hits.push(hit);
    else if(hits[same].slug===hit.slug&&hit.level==='exact')hits[same]=hit;
  }
  return hits;
}
function sceneWords(data,canvas,profiles){
  const {width,height}=canvas,index=sceneIndex(profiles),hits=[];
  let budget=1000;
  for(const block of data.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[]){
    const words=line.words||[];
    for(let start=0;start<words.length;start++){
      if(--budget<0||hits.length>=64)return hits;
      const run=[];
      for(let j=start;j<Math.min(start+6,words.length);j++){
        const w=words[j];
        if(!validWord(w,width,height)||(run.length&&!adjacent(run.at(-1).bbox,w.bbox)))break;
        run.push(w);
      }
      // Longest contiguous phrase first, never combine rows or separate signs.
      for(;run.length;run.pop()){
        const text=run.map(w=>w.text.trim()).join(' ');
        const profile=index.get(sceneKey(text));
        if(!profile)continue;
        const match=findBrands(profiles,text).find(hit=>hit.slug===profile.slug);
        if(!match)continue;
        const confidence=Math.min(...run.map(w=>w.confidence));
        if(match.level==='possible'&&(confidence<80||run.length!==words.length))continue;
        const x=Math.min(...run.map(w=>w.bbox.x0)), y=Math.min(...run.map(w=>w.bbox.y0));
        const w=Math.max(...run.map(w=>w.bbox.x1))-x,h=Math.max(...run.map(w=>w.bbox.y1))-y;
        const box={x:x/width,y:y/height,w:w/width,h:h/height};
        const level=match.level==='possible'||confidence<80?'possible':'exact';
        hits.push({slug:profile.slug,name:profile.name,level,reason:level==='exact'?'Printed name in the photo':'Possible printed name · check the label',box,text});
        start+=run.length-1;
        break;
      }
    }
  }
  return hits;
}
// A deskewed line may be split in the middle of one name. Only accept a
// literal spelling across the entire isolated line, never a fuzzy prefix.
function signName(text,profiles){
  const key=sceneKey(text),index=sceneIndex(profiles);
  return index.get(key)||(key.length>=6&&index.get(key.replaceAll(' ','')));
}
const detailed={text:true,blocks:true};
export function readSceneText(canvas,profiles,notify){
  if(!canvas?.width||!canvas.height)return Promise.resolve({text:'',hits:[]});
  return withReader(notify,async read=>{
    notify?.('Checking printed names across the photo…');
    const first=await read(canvas,'11',detailed);
    const hits=mergeReadings([],sceneWords(first,canvas,profiles));
    let best=first;
    // Reuse the tap reader's deskewed glyph masks for signs on cluttered
    // backgrounds. Only the cropped lines are re-read, never full-size tiles.
    const lines=signRows(canvas);
    if(lines.length)notify?.('Checking individual signs and wordmarks…');
    for(const line of lines){
      if(hits.some(hit=>nearPoint(hit,{x:line.box.x+line.box.w/2,y:line.box.y+line.box.h/2})))continue;
      const result=await read(line.canvas,'7');
      const text=result.text?.trim(),profile=signName(text,profiles);
      if(!profile||!(result.confidence>=60))continue;
      const match=findBrands(profiles,text).find(h=>h.slug===profile.slug);
      if(!match)continue;
      mergeReadings(hits,[{...match,level:'possible',reason:'Isolated lettering · confirm the brand',box:line.box,text}]);
    }
    if(!hits.length||(!lines.length&&first.confidence<85)){
      notify?.('Checking low-contrast print…');
      const retry=await read(evenLighting(canvas),'11',detailed);
      mergeReadings(hits,sceneWords(retry,canvas,profiles));
      if(!first.text?.trim()||(retry.text?.trim()&&retry.confidence>first.confidence))best=retry;
    }
    return {text:(best.text||'').trim().slice(0,4000),hits};
  });
}

// Preserve one intact tag reading. Combining OCR passes can move percentages
// between fibers or attach a warning to the wrong list of ingredients.
function tagQuality(data){
  const text=data.text?.trim()||'';
  if(!text)return -1;
  const terms=text.match(/[a-z]{3,}/gi)?.length||0;
  const facts=text.match(/\b(?:cotton|wool|polyester|elastane|nylon|linen|spandex|rayon|ingredients|contains|wash|made in)\b|\b\d{1,3}\s*%/gi)?.length||0;
  return (data.confidence||0)+Math.min(terms,6)*2+Math.min(facts,4)*8;
}
function sideways(canvas,direction){
  const copy=document.createElement('canvas');
  copy.width=canvas.height;copy.height=canvas.width;
  const g=copy.getContext('2d');
  g.translate(copy.width/2,copy.height/2);
  g.rotate(direction*Math.PI/2);
  g.drawImage(canvas,-canvas.width/2,-canvas.height/2);
  return copy;
}
async function readTag(canvas,first,read,notify){
  let best=first;
  const strong=()=>best.confidence>=86&&tagQuality(best)>=96;
  const consider=data=>{if(tagQuality(data)>tagQuality(best))best=data};
  if(!strong()&&canvas.width&&canvas.height){
    notify?.('Checking faint and reversed print…');
    consider(await read(evenLighting(canvas),'11'));
    if(!best.text?.trim()||tagQuality(best)<62){
      notify?.('Checking sideways print…');
      for(const direction of [1,-1]){
        consider(await read(sideways(canvas,direction),'6'));
        if(strong())break;
      }
    }
  }
  return {text:(best.text||'').trim().slice(0,4000)};
}
function nearPoint({box:b},point){
  return point.x>=b.x-.035&&point.x<=b.x+b.w+.035&&point.y>=b.y-.035&&point.y<=b.y+b.h+.035;
}
export function readNames(c,profiles,expand,notify,hasHint=false,tag=false,point=null){
  return withReader(notify,async read=>{
    notify?.('Reading selected area…');
    const first=await read(c,tag?'6':'11',point&&!tag?detailed:undefined);
    if(tag)return readTag(c,first,read,notify);
    let text=(first.text||'').trim().slice(0,400);
    if(point&&first.blocks?.length){
      const hits=sceneWords(first,c,profiles);
      const selected=hits.filter(h=>nearPoint(h,point));
      if(selected.length===1)return {text:selected[0].text};
      if(hits.length||findBrands(profiles,text).length){
        // A brand printed elsewhere in the crop cannot stand in for this tap.
        if(expand&&!hasHint){
          const area=expand(),line=signCanvas(area);
          if(line){
            const name=(await read(line,'7')).text?.trim();
            if(signName(name,profiles))return {text:name,wide:true};
          }
          const data=await read(area.canvas,'11',detailed);
          const word=wordAtTap(data.blocks,area.x,area.y,profiles);
          if(word)return {text:word,wide:true};
        }
        return {text:''};
      }
    }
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
  'laptop':'laptop','headphone':'headphones','cellular telephone':'mobile phone','watch':'watch',
  'shopping bag':'shopping bag','plastic bag':'plastic bag','mailbag':'bag','paper towel':'paper towels',
  'desktop computer':'desktop computer',monitor:'monitor',notebook:'laptop',mouse:'computer mouse',
  'computer keyboard':'keyboard','television':'television','remote control':'remote control',
  'ipod':'music player','reflex camera':'camera',printer:'printer',loudspeaker:'speaker',
  'beer glass':'glass','wine bottle':'wine bottle','pop bottle':'soda bottle','water jug':'jug',
  'milk can':'milk can','carton':'carton','packet':'packet','pill bottle':'bottle','soap dispenser':'soap dispenser',
  'hair spray':'hair spray','perfume':'perfume',lipstick:'lipstick','sunscreen':'sunscreen',
  'bath towel':'towel',pillow:'pillow',vase:'vase',candle:'candle','table lamp':'lamp',
  'flowerpot':'plant pot',bookcase:'bookcase','rocking chair':'chair','folding chair':'chair',
  'frying pan':'frying pan','coffee maker':'coffee maker',toaster:'toaster',microwave:'microwave',
  'electric fan':'fan','vacuum':'vacuum cleaner','electric guitar':'guitar','acoustic guitar':'guitar',
  'teddy':'stuffed toy','soccer ball':'soccer ball','basketball':'basketball','tennis ball':'tennis ball',
  'mountain bike':'bicycle','crash helmet':'helmet',screwdriver:'screwdriver',hammer:'hammer',
  'ballpoint':'pen','book jacket':'book','digital watch':'watch','analog clock':'clock',
  'digital clock':'clock'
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
