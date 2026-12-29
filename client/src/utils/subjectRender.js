// The mask is in full-photo coordinates, even when the model ran at lower
// resolution. Always sample the original pixels for the exported subject.
function validMask(mask){
  return Number.isSafeInteger(mask?.width)&&mask.width>0&&
    Number.isSafeInteger(mask.height)&&mask.height>0&&
    mask.data?.length===mask.width*mask.height;
}

export function maskContains(mask,point){
  if(!validMask(mask)||!Number.isFinite(point?.x)||!Number.isFinite(point.y)||
     point.x<0||point.x>1||point.y<0||point.y>1)return false;
  const x=Math.min(mask.width-1,Math.floor(point.x*mask.width));
  const y=Math.min(mask.height-1,Math.floor(point.y*mask.height));
  return mask.data[y*mask.width+x]>=128;
}

function surface(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Unable to create the image. Try a smaller photo.');
  return ctx;
}

function sourceBounds({data,width,height},iw,ih,padding){
  let left=width,right=0,top=height,bottom=0;
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
    if(!data[i])continue;
    if(x<left)left=x;
    if(x>=right)right=x+1;
    if(y<top)top=y;
    bottom=y+1;
  }
  if(!bottom)return null;
  // Round out to whole source pixels only after computing the margin. This
  // keeps the same margin on every side of a non-square product or photo.
  const pad=padding*Math.max((right-left)*iw/width,(bottom-top)*ih/height);
  const x=Math.max(0,Math.floor(left*iw/width-pad));
  const y=Math.max(0,Math.floor(top*ih/height-pad));
  const w=Math.min(iw,Math.ceil(right*iw/width+pad))-x;
  const h=Math.min(ih,Math.ceil(bottom*ih/height+pad))-y;
  return {x,y,w,h};
}

export function renderSubject(source,mask,{maxSize=2560,background=null,padding=0}={}){
  const iw=source?.naturalWidth??source?.width,ih=source?.naturalHeight??source?.height;
  if(!validMask(mask)||!iw||!ih)return null;
  const bounds=sourceBounds(mask,iw,ih,Number.isFinite(padding)?Math.max(0,padding):0);
  if(!bounds)return null;
  const {x,y,w,h}=bounds,box={x:x/iw,y:y/ih,w:w/iw,h:h/ih};
  const cap=Number.isFinite(maxSize)?Math.max(1,Math.floor(maxSize)):2560;
  const scale=Math.min(1,cap/Math.max(w,h));
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  const g=surface(width,height);
  g.imageSmoothingQuality='high';
  g.drawImage(source,x,y,w,h,0,0,width,height);
  // Composite the full alpha range, including feathered edges and holes.
  // No image readback or re-encoding of the source photo is needed.
  const matte=surface(mask.width,mask.height);
  try{
    const pixels=matte.createImageData(mask.width,mask.height);
    for(let i=0;i<mask.data.length;i++)pixels.data[4*i+3]=mask.data[i];
    matte.putImageData(pixels,0,0);
    g.globalCompositeOperation='destination-in';
    g.imageSmoothingQuality='low';
    g.drawImage(matte.canvas,box.x*mask.width,box.y*mask.height,
      box.w*mask.width,box.h*mask.height,0,0,width,height);
    if(background!=null){
      g.globalCompositeOperation='destination-over';
      g.fillStyle=background;
      g.fillRect(0,0,width,height);
    }
  }finally{
    g.globalCompositeOperation='source-over';
    // Release the intermediate canvas promptly on memory-limited phones.
    matte.canvas.width=matte.canvas.height=0;
  }
  return {canvas:g.canvas,box};
}

// A two-pass distance transform gives the outline an even width at any
// angle. Integer steps cost 3 across and 4 diagonally. No canvas filters
// or shadow blur support is required, including in mobile Safari.
function edgeDistance({width:w,height:h,data}){
  const dist=new Uint8Array(data.length);
  let found=false;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    if(data[i]>=128){found=true;continue}
    let d=x?Math.min(255,dist[i-1]+3):255;
    if(y){
      d=Math.min(d,dist[i-w]+3);
      if(x)d=Math.min(d,dist[i-w-1]+4);
      if(x+1<w)d=Math.min(d,dist[i-w+1]+4);
    }
    dist[i]=d;
  }
  if(!found)return null;
  for(let y=h-1,i=data.length-1;y>=0;y--)for(let x=w-1;x>=0;x--,i--){
    let d=dist[i];
    if(!d)continue;
    if(x+1<w)d=Math.min(d,dist[i+1]+3);
    if(y+1<h){
      d=Math.min(d,dist[i+w]+3);
      if(x)d=Math.min(d,dist[i+w-1]+4);
      if(x+1<w)d=Math.min(d,dist[i+w+1]+4);
    }
    dist[i]=d;
  }
  return dist;
}

export function overlaySubject(mask){
  if(!validMask(mask))return null;
  const {width,height,data}=mask,g=surface(width,height),dist=edgeDistance(mask);
  if(!dist)return g.canvas;
  const pixels=g.createImageData(width,height),out=pixels.data;
  const radius=Math.max(1,Math.min(6,Math.max(width,height)/570));
  // Warm-white rim, amber falloff, then a translucent midnight veil. Keep
  // this overlay independent of the PNG so decoration never reaches OCR.
  const palette=new Uint8ClampedArray(256*4);
  for(let d=1;d<256;d++){
    const rim=Math.max(0,Math.min(1,radius+1-d/3))*.97;
    const glow=(1-rim)*.4*Math.max(0,1-d/(18*radius))**2;
    const shade=(1-rim-glow)*.36,a=rim+glow+shade;
    palette[4*d]=(255*(rim+glow)+10*shade)/a;
    palette[4*d+1]=(250*rim+190*glow+13*shade)/a;
    palette[4*d+2]=(232*rim+95*glow+22*shade)/a;
    palette[4*d+3]=255*a;
  }
  for(let i=0;i<data.length;i++){
    const k=dist[i]*4;
    if(!k)continue;
    out[4*i]=palette[k];out[4*i+1]=palette[k+1];out[4*i+2]=palette[k+2];
    out[4*i+3]=palette[k+3]*(1-data[i]/255);
  }
  g.putImageData(pixels,0,0);
  return g.canvas;
}
