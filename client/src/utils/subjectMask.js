import {productParts} from './subjectParts.js';
import {refineSubject} from './subjectEdges.js';
// A foreground matte is local to a single photo. Work on a small edge map,
// then lift just the boundary back onto the original pixels.
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const square=x=>x*x;

function workingImage(image){
  const {data,width,height}=image;
  const scale=Math.min(1,288/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  const n=w*h,r=new Uint8Array(n),g=new Uint8Array(n),b=new Uint8Array(n);
  // Area averages avoid treating grain and fine cloth texture as boundaries.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const x0=Math.floor(x*width/w),x1=Math.floor((x+1)*width/w);
    const y0=Math.floor(y*height/h),y1=Math.floor((y+1)*height/h);
    let red=0,green=0,blue=0;
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const k=(j*width+i)*4;
      red+=data[k];green+=data[k+1];blue+=data[k+2];
    }
    const count=(x1-x0)*(y1-y0),p=y*w+x;
    r[p]=red/count;g[p]=green/count;b[p]=blue/count;
  }
  return {w,h,n,r,g,b,queue:new Int32Array(n)};
}

function boundaries({w,h,n,r,g,b}){
  const dx=new Uint8Array(n),dy=new Uint8Array(n);
  const delta=(a,z)=>Math.max(Math.abs(r[a]-r[z]),Math.abs(g[a]-g[z]),Math.abs(b[a]-b[z]));
  for(let i=0;i<n;i++){
    const x=i%w;
    if(x+1<w)dx[i]=Math.max(delta(i,i+1),
      x>0&&x+2<w ? .58*delta(i-1,i+2):0);
    if(i+w<n)dy[i]=Math.max(delta(i,i+w),
      i>=w&&i+w+w<n ? .58*delta(i-w,i+w+w):0);
  }
  return {dx,dy};
}

// Label smooth regions. In the model path only the thresholded foreground
// participates, so separate subjects cannot join across a background gap.
function regions({w,h,n,queue},labels,tap,limit,edges,prob){
  labels.fill(0);
  let id=0;
  const parts=[];
  for(let i=0;i<n;i++){
    if(labels[i]||prob&&prob[i]<limit)continue;
    ++id;
    let x=i%w,y=(i/w)|0,right=x,bottom=y,count=1,border=0;
    queue[0]=i;labels[i]=id;
    for(let j=0;j<count;j++){
      const p=queue[j],u=p%w,v=(p/w)|0;
      if(u<x)x=u;if(v<y)y=v;if(u>right)right=u;if(v>bottom)bottom=v;
      if(!u||!v||u===w-1||v===h-1)border++;
      if(u&&!labels[p-1]&&(prob?prob[p-1]>=limit:edges.dx[p-1]<limit)){
        labels[p-1]=id;queue[count++]=p-1;
      }
      if(u<w-1&&!labels[p+1]&&(prob?prob[p+1]>=limit:edges.dx[p]<limit)){
        labels[p+1]=id;queue[count++]=p+1;
      }
      if(v&&!labels[p-w]&&(prob?prob[p-w]>=limit:edges.dy[p-w]<limit)){
        labels[p-w]=id;queue[count++]=p-w;
      }
      if(v<h-1&&!labels[p+w]&&(prob?prob[p+w]>=limit:edges.dy[p]<limit)){
        labels[p+w]=id;queue[count++]=p+w;
      }
    }
    if(count<Math.max(12,n*(prob ? .0004 : .002))||right-x<3||bottom-y<3||
       count>n*.985||border>1.35*(w+h))continue;
    parts.push({id,x,y,right,bottom,count,border,inside:labels[tap]===id});
  }
  return parts;
}

// A tap often lands on lettering or an inlaid logo. A much larger region
// enclosing the tap from all directions is a better object than the glyph.
function bestRegion(frame,tap,thresholds,edges,prob){
  const {w,h,n}=frame;
  const tx=tap%w,ty=(tap/w)|0;
  const labels=new Int32Array(n),mask=new Uint8Array(n);
  let best=-Infinity,selected=null;
  for(const limit of thresholds){
    for(const part of regions(frame,labels,tap,limit,edges,prob)){
      const {id,x,y,right,bottom,count,border,inside}=part;
      const W=right-x+1,H=bottom-y+1;
      const d=Math.hypot(Math.max(x-tx,0,tx-right),Math.max(y-ty,0,ty-bottom));
      if(d>0)continue;
      const radius=Math.min(Math.sqrt(count)*.69,Math.min(w,h)*.34);
      let support=0,wrap=0;
      for(let i=0;i<16;i++){
        const dx=Math.cos(i*Math.PI/8),dy=Math.sin(i*Math.PI/8);
        let hit=false;
        for(let j=1;j<=6;j++){
          const u=tx+Math.round(dx*radius*j/6),v=ty+Math.round(dy*radius*j/6);
          if(u<0||u>=w||v<0||v>=h)break;
          if(labels[u+w*v]===id){hit=true;support++}
        }
        if(hit)wrap++;
      }
      if(!inside&&wrap<11)continue;
      if(prob&&!inside&&support<24)continue;
      const fill=count/(W*H);
      if(!prob&&fill<.20)continue;
      const enclosed=!border&&wrap>=14;
      const score=(inside ? .32 : enclosed ? .18 : 0)+.86*support/96+.24*wrap/16+
        Math.min(1.05,Math.sqrt(count/n)*3.1)+fill*.35-
        border/(W+H)*.87-(prob?Math.abs(limit-.5):limit*.007);
      if(score<=best)continue;
      best=score;selected=part;
      for(let i=0;i<n;i++)mask[i]=labels[i]===id?1:0;
    }
  }
  if(!selected||(!prob&&best<1.1))return null;
  return {mask,part:selected};
}


// Adjacent fabric panels and inlaid details can be separated by a seam or
// a bevel. Rejoin patches close in both color and position. Regions connected
// to the outside of the photograph are never grown into the subject.
function joinPanels(frame,region,edges,tap){
  const {mask,part}=region;
  const {w,h,n,r,g,b}=frame;
  const labels=new Int32Array(n),parts=regions(frame,labels,tap,9,edges,null);
  const sumR=new Int32Array(n+1),sumG=new Int32Array(n+1),sumB=new Int32Array(n+1);
  let R=0,G=0,B=0;
  for(let i=0;i<n;i++){
    sumR[labels[i]]+=r[i];sumG[labels[i]]+=g[i];sumB[labels[i]]+=b[i];
    if(mask[i]){R+=r[i];G+=g[i];B+=b[i]}
  }
  R/=part.count;G/=part.count;B/=part.count;
  const eligible=new Uint8Array(n+1);
  for(const p of parts){
    const {id,count}=p;
    if(p.border||count>part.count*10)continue;
    const dr=sumR[id]/count-R,dg=sumG[id]/count-G,db=sumB[id]/count-B;
    const luma=Math.abs((dr+dg+db)/3);
    const tint=Math.max(dr,dg,db)-Math.min(dr,dg,db);
    // A shaded handle may be darker than the body but retains its hue.
    const W=p.right-p.x+1,H=p.bottom-p.y+1;
    const thin=count<part.count*.22&&(count<W*H*.4||H>W*3);
    if((luma<31&&tint<24)||(thin&&luma<79&&tint<34))eligible[id]=1;
  }
  const reach=7;
  const grow=new Uint8Array(n+1);
  for(let pass=0;pass<2;pass++){
    for(let p=0;p<n;p++){
      const id=labels[p];
      if(mask[p]||!eligible[id]||grow[id]>=6)continue;
      const x=p%w;
      for(let k=1;k<=reach;k++){
        if((x>=k&&mask[p-k])||(x+k<w&&mask[p+k])||mask[p-k*w]||mask[p+k*w]){
          grow[id]++;break;
        }
      }
    }
    for(let p=0;p<n;p++)if(grow[labels[p]]>=6)mask[p]=1;
  }
  // Close thin cracks without rounding the ends of sleeves or clipping corners.
  const fill=new Uint8Array(n);
  for(let i=0;i<n;i++)if(!mask[i]){
    const x=i%w;
    let left=0,top=0,right=0,bottom=0;
    for(let j=1;j<=reach;j++){
      if(!left&&x>=j&&mask[i-j])left=j;
      if(!top&&mask[i-j*w])top=j;
      if(!right&&x+j<w&&mask[i+j])right=j;
      if(!bottom&&mask[i+j*w])bottom=j;
      if((left&&right&&left+right<=reach)||(top&&bottom&&top+bottom<=reach)){
        fill[i]=1;break;
      }
    }
  }
  part.count=0;
  for(let i=0;i<n;i++){
    if(fill[i])mask[i]=1;
    if(!mask[i])continue;
    part.count++;
    part.y=Math.min(part.y,(i/w)|0);
    part.bottom=Math.max(part.bottom,(i/w)|0);
  }
}

function patchHoles({w,h,n,queue},mask,part,tap,prob){
  const visited=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if(visited[i]||mask[i])continue;
    let count=1,tapped=false,outside=false;
    let y=(i/w)|0,b=y;
    queue[0]=i;visited[i]=1;
    for(let j=0;j<count;j++){
      const p=queue[j],u=p%w,v=(p/w)|0;
      if(p===tap)tapped=true;
      y=Math.min(y,v);b=Math.max(b,v);
      if(!u||!v||u===w-1||v===h-1)outside=true;
      if(u&&!visited[p-1]&&!mask[p-1]){visited[p-1]=1;queue[count++]=p-1}
      if(u<w-1&&!visited[p+1]&&!mask[p+1]){visited[p+1]=1;queue[count++]=p+1}
      if(v&&!visited[p-w]&&!mask[p-w]){visited[p-w]=1;queue[count++]=p-w}
      if(v<h-1&&!visited[p+w]&&!mask[p+w]){visited[p+w]=1;queue[count++]=p+w}
    }
    if(outside)continue;
    // Retain open handles and other intentional windows in the silhouette.
    const nearTop=(b+y)*.5<part.y+.29*(part.bottom-part.y);
    if(count<=Math.max(5,part.count*(prob ? .001 : .007))||tapped||
      (!prob&&!nearTop&&count<=part.count*.23))
      for(let j=0;j<count;j++)mask[queue[j]]=1;
  }
}

function confidence(prediction,{w,h,n}){
  if(!prediction)return null;
  const {data,width:W,height:H}=prediction;
  if(!Number.isInteger(W)||!Number.isInteger(H)||W<2||H<2||W*H>4194304||data?.length!==W*H)return null;
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<data.length;i++){
    lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i]);
  }
  if(!Number.isFinite(lo+hi)||hi-lo<.02)return null;
  const scaled=lo>=0&&hi>1&&hi<=255,logits=lo<0;
  const scores=new Float32Array(n);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=clamp((x+.5)*W/w-.5,0,W-1),v=clamp((y+.5)*H/h-.5,0,H-1);
    const a=Math.floor(u),b=Math.floor(v),i=b*W+a,j=b*W+Math.min(W-1,a+1);
    const dy=b+1<H?W:0,fx=u-a,fy=v-b;
    const f=(data[i]*(1-fx)+data[j]*fx)*(1-fy)+(data[i+dy]*(1-fx)+data[j+dy]*fx)*fy;
    scores[y*w+x]=logits?1/(1+Math.exp(-f)):scaled?f/255:f;
  }
  return scores;
}

// Edge-aware upsampling. Interior pixels are copied outright. Near the
// contour, favor samples on the same side of a color edge as the source pixel.
function matte(image,{w,h,n,r,g,b},mask){
  const {width,height,data}=image;
  const result=new Uint8ClampedArray(width*height);
  const boundary=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if((i%w&&mask[i]!==mask[i-1])||(i%w<w-1&&mask[i]!==mask[i+1])||
       (i>=w&&mask[i]!==mask[i-w])||(i+w<n&&mask[i]!==mask[i+w]))boundary[i]=1;
  }
  for(let y=0;y<height;y++){
    const v=(y+.5)*h/height-.5,j=Math.round(v);
    for(let x=0;x<width;x++){
      const u=(x+.5)*w/width-.5,i=Math.round(u),q=j*w+i,p=y*width+x;
      const alpha=data[4*p+3];
      if(!boundary[q]){result[p]=alpha*mask[q];continue}
      const R=data[4*p],G=data[4*p+1],B=data[4*p+2];
      let total=0,ink=0;
      for(let Y=Math.max(0,j-1);Y<=Math.min(h-1,j+1);Y++){
        for(let X=Math.max(0,i-1);X<=Math.min(w-1,i+1);X++){
          const a=Y*w+X;
          const d=square(R-r[a])+square(G-g[a])+square(B-b[a]);
          const weight=1/((1+d/600)*square(.62+square(X-u)+square(Y-v)));
          total+=weight;ink+=weight*mask[a];
        }
      }
      result[p]=alpha*clamp((ink/total-.13)/.74,0,1);
    }
  }
  return result.some(alpha=>alpha>0)?refineSubject(image,result):null;
}

// A strong label can dominate the point model. Promote a surrounding
// product only if the mark is almost fully contained and the area around
// the mark is supported on every side. Isolated small objects stay intact.
function enclosesMark({n,w,h},local,predicted){
  const {x,y,right,bottom,count}=predicted.part;
  if(local.part.count<4*count||local.part.count>n*.76||local.part.border)return false;
  let common=0;
  for(let i=0;i<n;i++)if(local.mask[i]&&predicted.mask[i])common++;
  if(common<count*.94)return false;
  const dx=(right-x+1)*.71,dy=(bottom-y+1)*.71;
  for(let k=0;k<8;k++){
    const x0=Math.round((x+right)/2+dx*Math.cos(k*Math.PI/4));
    const y0=Math.round((y+bottom)/2+dy*Math.sin(k*Math.PI/4));
    if(x0<0||x0>=w||y0<0||y0>=h||!local.mask[x0+y0*w])return false;
  }
  return true;
}

export function subjectMask(image,point,prediction=null){
  const {width,height,data}=image||{};
  if(!Number.isInteger(width)||!Number.isInteger(height)||
     Math.min(width,height)<8||Math.max(width,height)>1024||
     data?.length!==width*height*4||
     ![point?.x,point?.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null;
  const frame=workingImage(image);
  const {w,h}=frame;
  const tap=Math.min(w-1,Math.floor(point.x*w))+w*Math.min(h-1,Math.floor(point.y*h));
  const prob=confidence(prediction,frame);
  const predicted=prob&&bestRegion(frame,tap,[.5,.68],null,prob);
  if(predicted)patchHoles(frame,predicted.mask,predicted.part,tap,prob);
  const edges=boundaries(frame);
  const local=bestRegion(frame,tap,[9,17,27,44,72],edges,null);
  if(local){
    joinPanels(frame,local,edges,tap);
    patchHoles(frame,local.mask,local.part,tap,null);
  }
  if(!predicted){
    const product=productParts(frame,tap,local,edges,regions);
    if(product?.needsSeams){
      joinPanels(frame,product,edges,tap);
      patchHoles(frame,product.mask,product.part,tap,null);
    }
    return product?matte(image,frame,product.mask):null;
  }
  if(local){
    if(predicted.part.count<=frame.n*.065&&enclosesMark(frame,local,predicted))
      return matte(image,frame,local.mask);
    // When both outlines agree closely, the color boundary can keep thin
    // attached details such as straps which the coarse model missed. Require
    // reciprocal overlap so adjacent products cannot be merged wholesale.
    let common=0,modelSize=0;
    for(let i=0;i<frame.n;i++){
      if(!predicted.mask[i])continue;
      modelSize++;
      if(local.mask[i])common++;
    }
    if(common>=.91*modelSize&&common>=.875*local.part.count)
      return matte(image,frame,local.mask);
  }
  return matte(image,frame,predicted.mask);
}
