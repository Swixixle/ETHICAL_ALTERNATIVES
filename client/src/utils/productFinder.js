// An object box is a private prompt for the segmenter, never the user-facing
// cutout. Labels from the object detector describe an item, never a company.
import {centerOf} from './sceneResults.js';
import {maskContains} from './subjectRender.js';

const everyday=new Set(('backpack|umbrella|handbag|tie|suitcase|frisbee|skis|snowboard|sports ball|kite|baseball bat|baseball glove|skateboard|surfboard|tennis racket|bottle|wine glass|cup|fork|knife|spoon|bowl|banana|apple|sandwich|orange|broccoli|carrot|hot dog|pizza|donut|cake|chair|couch|potted plant|bed|dining table|toilet|tv|laptop|mouse|remote|keyboard|cell phone|microwave|oven|toaster|sink|refrigerator|book|clock|vase|scissors|teddy bear|hair drier|toothbrush|bicycle|car|motorcycle').split('|'));
const names={tv:'television',remote:'remote control','cell phone':'mobile phone',mouse:'computer mouse','hair drier':'hair dryer'};
const cap=x=>Math.max(0,Math.min(1,x));
const area=b=>b.w*b.h;
const contains=(b,p)=>p.x>=b.x&&p.y>=b.y&&p.x<b.x+b.w&&p.y<b.y+b.h;
const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
  Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
export function objectCandidates(detections,width,height){
  const hits=[];
  for(const detection of detections||[]){
    const b=detection.boundingBox, label=detection.categories?.[0];
    const kind=label?.categoryName?.toLowerCase().trim();
    if(!b||!everyday.has(kind)||!(label.score>=.42))continue;
    const x=cap(b.originX/width), y=cap(b.originY/height);
    const box={x,y,w:cap((b.originX+b.width)/width)-x,h:cap((b.originY+b.height)/height)-y};
    if(!(box.w>.026&&box.h>.026&&area(box)>.003))continue;
    hits.push({box,point:centerOf(box),item:names[kind]||kind,score:label.score});
  }
  return hits.sort((a,b)=>b.score-a.score).filter(({box},i,all)=>!all.slice(0,i).some(other=>{
    const common=overlap(box,other.box);
    return common/(area(box)+area(other.box)-common)>.66;
  }));
}

let loading,idle;
async function createDetector(){
  const url='/vision/vision_bundle.mjs';
  const {FilesetResolver,ObjectDetector}=await import(/* @vite-ignore */ url);
  const files=await FilesetResolver.forVisionTasks('/vision/wasm');
  return ObjectDetector.createFromOptions(files,{
    baseOptions:{modelAssetPath:'/vision/products-v1.tflite',delegate:'CPU'},
    runningMode:'IMAGE',scoreThreshold:.42,maxResults:24
  });
}

export async function findObjects(canvas,signal){
  signal?.throwIfAborted();
  clearTimeout(idle);
  const task=loading??=createDetector().catch(e=>{loading=null;throw e});
  const detector=await task;
  clearTimeout(idle);
  idle=setTimeout(()=>{
    if(loading===task){loading=null;detector.close()}
  },45000);
  signal?.throwIfAborted();
  return objectCandidates(detector.detect(canvas).detections,canvas.width,canvas.height);
}

// Keep each instance, even two products from the same company. Prefer a tap
// on the body over a tiny printed brand when a detector found the full item.
export function productSeeds(objects,marks){
  // Detection confidence measures how clear a class is, not what the user
  // wants. Favor a prominent, central object over a tiny peripheral one.
  // Leave the detector's duplicate suppression and manual taps unchanged.
  const prominence=({box,point,score})=>{
    const distance=Math.floor(10*Math.hypot(point.x-.5,point.y-.5))/10;
    return Math.sqrt(Math.min(.55,area(box)))*(.5+.5*score)*(1-.75*distance);
  };
  const hits=objects.map(o=>({...o})).sort((a,b)=>prominence(b)-prominence(a));
  const extras=[];
  for(const mark of marks){
    if(!mark?.box||area(mark.box)<.00032)continue;
    const point=centerOf(mark.box);
    const owner=hits.filter(h=>contains(h.box,point)&&area(h.box)>=area(mark.box)*1.5)
      .sort((a,b)=>area(a.box)-area(b.box))[0];
    if(owner&&!owner.mark){
      owner.mark=mark;
      continue;
    }
    extras.push({point,mark});
  }
  extras.sort((a,b)=>(a.mark.method==='print')-(b.mark.method==='print')||area(b.mark.box)-area(a.mark.box));
  const seeds=[];
  while((hits.length||extras.length)&&seeds.length<12){
    if(hits.length)seeds.push(hits.shift());
    if(extras.length)seeds.push(extras.shift());
  }
  return seeds;
}

export function sameProduct(a,b){
  if(!a||!b)return false;
  let common=0,first=0,second=0;
  const step=Math.max(1,Math.floor(Math.max(a.width,a.height)/180));
  for(let y=0;y<a.height;y+=step)for(let x=0;x<a.width;x+=step){
    const p=a.data[y*a.width+x]>=128;
    const q=a.width===b.width&&a.height===b.height?b.data[y*b.width+x]>=128:
      maskContains(b,{x:(x+.5)/a.width,y:(y+.5)/a.height});
    if(p)first++;
    if(q)second++;
    if(p&&q)common++;
  }
  return common>0&&common/(first+second-common)>.72;
}

export function itemForMask(objects,mask){
  // Only label the cutout when most of its silhouette belongs to one box
  // and the silhouette is large enough to plausibly represent that object.
  let total=0;
  const counts=objects.map(()=>0);
  const step=Math.max(1,Math.floor(Math.max(mask.width,mask.height)/160));
  for(let y=0;y<mask.height;y+=step)for(let x=0;x<mask.width;x+=step){
    if(mask.data[y*mask.width+x]<128)continue;
    total++;
    const p={x:(x+.5)/mask.width,y:(y+.5)/mask.height};
    for(let i=0;i<objects.length;i++)if(contains(objects[i].box,p))counts[i]++;
  }
  let best,rank=0;
  for(let i=0;i<objects.length;i++){
    const o=objects[i],share=counts[i]/total;
    const filled=counts[i]*step*step/(mask.width*mask.height*area(o.box));
    if(!(share>=.77&&filled>=.24&&o.score>=.55))continue;
    const score=share*filled*o.score;
    if(score>rank){best=o;rank=score}
  }
  return best?.item||'';
}
