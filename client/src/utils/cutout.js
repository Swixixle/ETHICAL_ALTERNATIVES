import {maskContains} from './subjectRender.js';
import {locateMark,centerOf,candidate} from './sceneResults.js';

// Sample across the mark. A nearby logo can fall inside an object's bounding
// rectangle (especially between bag handles) without landing on the object.
export function belongsToSubject(mask,box){
  if(!box)return false;
  let count=0;
  for(let j=0;j<5;j++)for(let i=0;i<5;i++){
    if(maskContains(mask,{x:box.x+(i+.5)*box.w/5,y:box.y+(j+.5)*box.h/5}))count++;
  }
  return count>=15;
}

export function subjectHits(mask,point,known,local,box,profiles,method='logo'){
  const inside=known.filter(hit=>belongsToSubject(mask,hit.box));
  for(const hit of local){
    if(!hit.box)continue;
    const mapped=locateMark(hit,box);
    if(!belongsToSubject(mask,mapped.box))continue;
    const match=candidate(mapped,profiles,method);
    if(match)inside.push(match);
  }
  function distance(hit){
    const q=centerOf(hit.box);
    return Math.hypot((q.x-point.x)*mask.width,(q.y-point.y)*mask.height);
  }
  inside.sort((a,b)=>(a.method==='print')-(b.method==='print')||distance(a)-distance(b));
  return inside.filter((hit,i)=>inside.findIndex(h=>h.brandKey===hit.brandKey)===i);
}

// Brush in photo coordinates for consistent strokes across display sizes.
// Only the new matte changes. The original photo and undo frames stay intact.
export function strokeMask(mask,points,radius,add){
  if(!points.length)return mask;
  const {width:w,height:h}=mask;
  const data=mask.data.slice();
  const r=Math.max(1,Math.min(radius,Math.max(w,h)/3));
  let previous;
  for(const point of points){
    const x=point.x*w,y=point.y*h;
    const dx=previous?x-previous.x:0,dy=previous?y-previous.y:0;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,r*.32)));
    for(let j=0;j<steps;j++){
      const cx=x-dx*j/steps,cy=y-dy*j/steps;
      const right=Math.min(w-1,Math.ceil(cx+r)),bottom=Math.min(h-1,Math.ceil(cy+r));
      for(let v=Math.max(0,Math.floor(cy-r));v<=bottom;v++){
        for(let u=Math.max(0,Math.floor(cx-r));u<=right;u++){
          const d2=(u+.5-cx)**2+(v+.5-cy)**2;
          if(d2>=r*r)continue;
          const alpha=Math.min(255,Math.round(255*(r-Math.sqrt(d2))));
          const i=v*w+u;
          data[i]=add?Math.max(data[i],alpha):Math.min(data[i],255-alpha);
        }
      }
    }
    previous={x,y};
  }
  return data.some(a=>a>=128)?{data,width:w,height:h}:mask;
}
