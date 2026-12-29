import {subjectMask} from './subjectMask.js';
import {segmentSubject} from './subjectModel.js';
import {getCrop} from './scanVision.js';
import {fullFrame} from './sceneResults.js';
import {maskContains} from './subjectRender.js';

export function liftFrame(source){
  const view=getCrop(source,fullFrame,1024);
  const {width,height}=view;
  return {view,width,height,pixels:view.getContext('2d').getImageData(0,0,width,height)};
}

export function focusArea(box){
  const x=Math.max(0,box.x-.24*box.w),y=Math.max(0,box.y-.24*box.h);
  return {x,y,w:Math.min(1,box.x+1.24*box.w)-x,h:Math.min(1,box.y+1.24*box.h)-y};
}

export function bounds(mask){
  let x0=mask.width,y0=mask.height,x1=-1,y1=-1,n=0;
  for(let i=0;i<mask.data.length;i++){
    if(mask.data[i]<128)continue;
    const x=i%mask.width,y=(i/mask.width)|0;
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);n++;
  }
  return n?{x:x0/mask.width,y:y0/mask.height,w:(x1-x0+1)/mask.width,h:(y1-y0+1)/mask.height,
    area:n/mask.data.length}:null;
}

// Evaluate a small product at a larger input scale, then project its alpha
// values back to the same coordinate space as the original image and brush.
export function projectMask(small,area,width,height){
  const {width:w,height:h,data}=small;
  const result=new Uint8ClampedArray(width*height);
  const x0=Math.max(0,Math.floor(area.x*width)),x1=Math.min(width,Math.ceil((area.x+area.w)*width));
  const y0=Math.max(0,Math.floor(area.y*height)),y1=Math.min(height,Math.ceil((area.y+area.h)*height));
  for(let y=y0;y<y1;y++){
    const v=Math.max(0,Math.min(h-1,((y+.5)/height-area.y)/area.h*h-.5));
    const iy=Math.floor(v),dy=v-iy,j=iy*w,k=Math.min(h-1,iy+1)*w;
    for(let x=x0;x<x1;x++){
      const u=Math.max(0,Math.min(w-1,((x+.5)/width-area.x)/area.w*w-.5));
      const a=Math.floor(u),b=Math.min(w-1,a+1),dx=u-a;
      result[y*width+x]=(data[j+a]*(1-dx)+data[j+b]*dx)*(1-dy)+(data[k+a]*(1-dx)+data[k+b]*dx)*dy;
    }
  }
  return {width,height,data:result};
}

export function fitsPrompt(mask,point,box){
  const b=bounds(mask);
  if(!b||!maskContains(mask,point)||b.area>.96)return false;
  if(!box)return true;
  const shared=Math.max(0,Math.min(box.x+box.w,b.x+b.w)-Math.max(box.x,b.x))*
    Math.max(0,Math.min(box.y+box.h,b.y+b.h)-Math.max(box.y,b.y));
  return shared>.4*box.w*box.h&&shared>.56*b.w*b.h;
}

export async function isolate(source,frame,point,{signal,box,onProgress,onQuick}={}){
  const {width,height,pixels,view}=frame;
  const draft=subjectMask(pixels,point);
  const quick=draft?{width,height,data:draft}:null;
  if(quick)onQuick?.(quick);
  signal?.throwIfAborted();
  const predict=async(canvas,p)=>{
    const result=await segmentSubject(canvas,p,{signal,onProgress});
    signal?.throwIfAborted();
    return result;
  };
  let mask;
  try{
    if(box&&box.w*box.h<.34){
      const region=focusArea(box);
      const zoom=getCrop(source,region,832);
      const p={x:(point.x-region.x)/region.w,y:(point.y-region.y)/region.h};
      const prediction=await predict(zoom,p);
      const image=zoom.getContext('2d').getImageData(0,0,zoom.width,zoom.height);
      const data=subjectMask(image,p,prediction);
      if(data){
        const small={width:zoom.width,height:zoom.height,data};
        const b=bounds(small);
        const clipped=b&&((region.x>0&&b.x<.005)||(region.y>0&&b.y<.005)||
          (region.x+region.w<.999&&b.x+b.w>.995)||(region.y+region.h<.999&&b.y+b.h>.995));
        const projected=projectMask(small,region,width,height);
        if(!clipped&&fitsPrompt(projected,point,box))mask=projected;
      }
    }
    if(!mask){
      const prediction=await predict(view,point);
      const data=subjectMask(pixels,point,prediction);
      if(data)mask={width,height,data};
    }
  }catch{signal?.throwIfAborted()}
  if(mask&&(!box||fitsPrompt(mask,point,box)))return {mask,basic:false};
  if(quick&&(!box||fitsPrompt(quick,point,box)))return {mask:quick,basic:true};
  // A small item can disappear on the full-frame edge map. Retry once at
  // twice the scale, and discard any silhouette cut off by the new frame.
  if(!box){
    signal?.throwIfAborted();
    const start=v=>Math.max(0,Math.min(.5,v-.25));
    const region={x:start(point.x),y:start(point.y),w:.5,h:.5};
    const zoom=getCrop(source,region,512);
    const pixelData=zoom.getContext('2d').getImageData(0,0,zoom.width,zoom.height);
    const data=subjectMask(pixelData,{x:(point.x-region.x)*2,y:(point.y-region.y)*2});
    if(data){
      const small={width:zoom.width,height:zoom.height,data};
      const b=bounds(small);
      if(b&&b.x>.005&&b.y>.005&&b.x+b.w<.995&&b.y+b.h<.995){
        const projected=projectMask(small,region,width,height);
        if(fitsPrompt(projected,point))return {mask:projected,basic:true};
      }
    }
  }
  return null;
}
