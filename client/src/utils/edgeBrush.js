// Brush points are in original photo coordinates, independent of the viewport.
import {strokeMask} from './cutout.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

export function fitView(scale,x,y){
  const k=clamp(scale,1,8);
  return {scale:k,x:clamp(x,1-k,0),y:clamp(y,1-k,0)};
}

export function zoomAt(view,scale,focus={x:.5,y:.5}){
  const k=clamp(scale,1,8);
  return fitView(k,focus.x-(focus.x-view.x)*k/view.scale,focus.y-(focus.y-view.y)*k/view.scale);
}

// Do one connected fill, restricted to the painted path. A broad finger stroke
// can follow a thin strap while a contrasting gap keeps its surroundings clear.
// The start color is held for the whole stroke, including widely spaced events.
export function edgeBrush(mask,image,points,radius,keep){
  if(!points.length||!Number.isFinite(radius)||radius<=0)return mask;
  const {width:w,height:h,data}=mask;
  if(!image||image.width!==w||image.height!==h||image.data?.length!==w*h*4){
    return strokeMask(mask,points,radius,keep);
  }
  const rgba=image.data;
  const start=points[0];
  const index=clamp(Math.floor(start.y*h),0,h-1)*w+clamp(Math.floor(start.x*w),0,w-1);
  const path=strokeMask({width:w,height:h,data:new Uint8ClampedArray(w*h)},points,radius,true).data;
  if(path[index]===0)return mask;
  const result=data.slice();
  const queue=new Uint32Array(w*h);
  let total=0,changed=false;
  function visit(i,previous){
    const strength=path[i];
    if(!strength)return;
    const k=i*4;
    const dr=rgba[k]-rgba[index*4],dg=rgba[k+1]-rgba[index*4+1],db=rgba[k+2]-rgba[index*4+2];
    // More tolerance for shading than a change in material or an abrupt edge.
    const hi=Math.max(dr,dg,db),lo=Math.min(dr,dg,db);
    if(hi>72||lo< -72||hi-lo>38||rgba[k+3]<8){path[i]=0;return}
    if(Math.abs(rgba[k]-rgba[previous*4])>31||
       Math.abs(rgba[k+1]-rgba[previous*4+1])>31||
       Math.abs(rgba[k+2]-rgba[previous*4+2])>31)return;
    path[i]=0;
    queue[total++]=i;
    const alpha=keep?Math.max(data[i],Math.min(strength,rgba[k+3])):Math.min(data[i],255-strength);
    if(alpha!==data[i]){changed=true;result[i]=alpha}
  }
  visit(index,index);
  for(let j=0;j<total;j++){
    const i=queue[j],x=i%w;
    if(x)visit(i-1,i);
    if(x<w-1)visit(i+1,i);
    if(i>=w)visit(i-w,i);
    if(i+w<w*h)visit(i+w,i);
  }
  if(!changed||(!keep&&!result.some(value=>value>=128)))return mask;
  return {width:w,height:h,data:result};
}
