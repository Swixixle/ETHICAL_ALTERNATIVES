// Full-resolution refinement runs after the tap has picked a single object.
// Keep it local: no model weights, no colors or locations specific to a product.
const min=Math.min,max=Math.max,abs=Math.abs;

function distance(alpha,w){
  const d=new Uint8Array(alpha.length);
  for(let i=0;i<d.length;i++){
    const a=alpha[i]>=128;
    let value=254;
    if(i%w)value=a===(alpha[i-1]>=128)?d[i-1]:0;
    if(i>=w)value=min(value,a===(alpha[i-w]>=128)?d[i-w]:0);
    d[i]=min(254,value+1);
  }
  for(let i=d.length-1;i>=0;i--){
    const a=alpha[i]>=128;
    let value=d[i];
    if(i%w<w-1)value=min(value,a===(alpha[i+1]>=128)?d[i+1]+1:1);
    if(i+w<d.length)value=min(value,a===(alpha[i+w]>=128)?d[i+w]+1:1);
    d[i]=value;
  }
  return d;
}

// Find thin continuations of the item's material beyond the coarse outline.
// Test connected components outside a narrow buffer so scattered shadows,
// objects in the distance and a second full-size product cannot join the mask.
function attachments({width:w,height:h,data},alpha,d,radius){
  const n=w*h;
  let R=0,G=0,B=0,count=0;
  for(let i=0;i<n;i+=3)if(alpha[i]>=128&&d[i]>radius){
    R+=data[i*4];G+=data[i*4+1];B+=data[i*4+2];count++;
  }
  if(count<130)return;
  R/=count;G/=count;B/=count;
  const span=Math.sqrt(count*3);
  const tint=min(35,18+(max(R,G,B)-min(R,G,B))*.28);
  const buffer=max(1,Math.floor(radius*.5));
  const reach=max(radius+1,Math.round(span*.045));
  const eligible=new Uint8Array(n);
  const limit=Math.ceil(count*3*.08);
  const queue=new Int32Array(n);
  for(let i=0;i<n;i++){
    if(alpha[i]>=128||d[i]<=buffer||data[4*i+3]<128)continue;
    const a=data[4*i]-R,b=data[4*i+1]-G,c=data[4*i+2]-B;
    if(a+b+c<170&&a+b+c>-95&&max(a,b,c)-min(a,b,c)<tint)eligible[i]=1;
  }
  let budget=count*.26;
  const close=(x,y)=>max(abs(data[4*x]-data[4*y]),abs(data[4*x+1]-data[4*y+1]),abs(data[4*x+2]-data[4*y+2]))<15;
  for(let seed=0;seed<n;seed++){
    if(!eligible[seed]||d[seed]>reach)continue;
    queue[0]=seed;eligible[seed]=0;
    let left=w,top=h,right=0,bottom=0,size=1,far=0,contacts=0;
    for(let k=0;k<size;k++){
      const i=queue[k],x=i%w,y=(i/w)|0;
      left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y);
      if(d[i]<=reach)contacts++;
      far=max(far,d[i]);
      if(x&&eligible[i-1]&&close(i,i-1)){queue[size++]=i-1;eligible[i-1]=0}
      if(x<w-1&&eligible[i+1]&&close(i,i+1)){queue[size++]=i+1;eligible[i+1]=0}
      if(y&&eligible[i-w]&&close(i,i-w)){queue[size++]=i-w;eligible[i-w]=0}
      if(y<h-1&&eligible[i+w]&&close(i,i+w)){queue[size++]=i+w;eligible[i+w]=0}
    }
    const W=right-left+1,H=bottom-top+1,len=max(W,H);
    if(size>limit||size>budget||size<max(15,len*.85)||contacts<2||far<2*radius||
       len<span*.075||len>span*.82||len<min(W,H)*2&&size>W*H*.45||
       size>len*span*.11||contacts>size*.62)continue;
    // At least one pair of opposite sides must have similar surroundings.
    // This stops a matching stripe on a neighboring product from joining.
    const step=Math.ceil(.055*span);
    let exposed=0,samples=0;
    for(let k=0;k<size;k+=4){
      const i=queue[k],x=i%w;
      samples++;
      for(const offset of [step,step*w]){
        if(i<offset||i+offset>=n||(offset===step&&(x<step||x+step>=w)))continue;
        if(alpha[i-offset]>=128||alpha[i+offset]>=128)continue;
        if(close(i-offset,i+offset)&&!close(i,i-offset)&&!close(i,i+offset)){exposed++;break}
      }
    }
    // A strap may meet a much larger surface of similar color. In that
    // case follow the material touching the object, not the entire patch.
    if(exposed<samples*.25){
      if(exposed<samples*.06||contacts<radius*2||contacts>size*.18)continue;
      let r0=0,g0=0,b0=0;
      for(let k=0;k<size;k++){
        const p=queue[k];if(d[p]>reach)continue;
        r0+=data[4*p];g0+=data[4*p+1];b0+=data[4*p+2];
      }
      r0/=contacts;g0/=contacts;b0/=contacts;
      let out=0,far=0;
      for(let k=0;k<size;k++){
        const p=queue[k],a=data[4*p]-r0,b=data[4*p+1]-g0,c=data[4*p+2]-b0;
        if(abs(a+b+c)>115||max(a,b,c)-min(a,b,c)>18)continue;
        queue[out++]=p;far=max(far,d[p]);
      }
      if(out<size*.155||out>size*.62||far<reach*2)continue;
      // Flood only from contact points after the stricter color test.
      for(let k=0;k<out;k++)eligible[queue[k]]=2;
      let kept=0;
      for(let k=0;k<out;k++){
        const i=queue[k];
        if(d[i]<=reach){queue[kept++]=i;eligible[i]=0}
      }
      for(let k=0;k<kept;k++){
        const i=queue[k];
        for(const p of [i-1,i+1,i-w,i+w]){
          if(eligible[p]===2&&abs(p%w-i%w)<2){eligible[p]=0;queue[kept++]=p}
        }
      }
      // Discard detached fragments left in the scratch buffer.
      for(let i=top;i<=bottom;i++)for(let j=left;j<=right;j++)if(eligible[i*w+j]===2)eligible[i*w+j]=0;
      if(kept<size*.15)continue;
      size=kept;
    }
    let solid=0;
    const core=max(2,Math.floor(radius*.28));
    for(let k=0;k<size;k+=3){
      const i=queue[k];
      if(i<core*w||i>=n-core*w||i%w<core||i%w>=w-core)continue;
      if(close(i,i-core)&&close(i,i+core)&&close(i,i-core*w)&&close(i,i+core*w))solid++;
    }
    if(solid<size*.047)continue;
    // Keep short seams and fasteners between a strap and its anchor.
    // Only bridge a path of material-colored pixels, never an open gap.
    const chroma=max(R,G,B)-min(R,G,B);
    for(let k=0;k<size;k++){
      const p=queue[k];
      if(d[p]>reach)continue;
      for(const stride of [1,-1,w,-w,w+1,w-1,1-w,-1-w]){
        let i=p;
        for(let j=1;j<=reach;j++){
          if((stride%w===1||stride===1-w)&&i%w===w-1)break;
          if((stride%w===-1||stride===w-1)&&i%w===0)break;
          i+=stride;
          if(i<0||i>=n)break;
          if(alpha[i]>=128){
            for(let q=p+stride;q!==i;q+=stride){alpha[q]=data[4*q+3];d[q]=255}
            break;
          }
          if(d[i]>d[p]||data[4*i+3]<128)break;
          const a=data[4*i],b=data[4*i+1],c=data[4*i+2];
          if(max(a,b,c)-min(a,b,c)<chroma*.38||abs(a+b+c-R-G-B)>290)break;
        }
      }
    }
    budget-=size;
    for(let k=0;k<size;k++){
      const p=queue[k];
      alpha[p]=data[4*p+3];d[p]=255;
    }
  }
}

// Competing geodesic fronts inside the uncertain band. Crossing an actual
// image edge costs much more than moving through pixels of similar color.
// A finite prior on both sides keeps thin strokes and openings from eroding.
export function refineSubject(image,alpha){
  const {width:w,height:h,data}=image;
  const n=w*h;
  if(!alpha||max(w,h)<320)return alpha;
  const radius=max(3,Math.round(max(w,h)/86));
  const d=distance(alpha,w);
  attachments(image,alpha,d,radius);
  const revised=distance(alpha,w);
  const fg=new Uint16Array(n),bg=new Uint16Array(n);
  const band=new Int32Array(n);
  let end=0;
  const prior=14*radius;
  for(let i=0;i<n;i++){
    const near=d[i]!==255&&revised[i]<=radius;
    if(near)band[end++]=i;
    const v=revised[i];
    // Keep medial ridges inside small handle loops and narrow straps.
    const ridge=v>=4&&((v-2>=revised[i-3]&&v-2>=revised[i+3])||
                         (v-2>=revised[i-3*w]&&v-2>=revised[i+3*w]));
    const cost=near&&!ridge?prior+v*2:0;
    fg[i]=alpha[i]>=128?cost:65535;
    bg[i]=alpha[i]<128?cost:65535;
  }
  function relax(i,j){
    const a=i*4,b=j*4;
    const delta=max(abs(data[a]-data[b]),abs(data[a+1]-data[b+1]),abs(data[a+2]-data[b+2]));
    const c=3+min(200,Math.floor(delta*delta/65));
    fg[i]=min(fg[i],fg[j]+c);
    bg[i]=min(bg[i],bg[j]+c);
  }
  for(let pass=0;pass<2;pass++){
    for(let k=0;k<end;k++){
      const i=band[k];if(i%w)relax(i,i-1);if(i>=w)relax(i,i-w);
    }
    for(let k=end-1;k>=0;k--){
      const i=band[k];if(i%w<w-1)relax(i,i+1);if(i+w<n)relax(i,i+w);
    }
  }
  for(let k=0;k<end;k++){
    const i=band[k];
    const diff=bg[i]-fg[i];
    alpha[i]=data[4*i+3]*min(1,max(0,.5+diff/10));
  }
  return alpha;
}

