// Geometric hints from a single selected crop. No stored images or templates.
// Require a multi-stroke slanted word over a curved taper, or two joined yellow arches.
export function markHints(pixels,w,h,point=null) {
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<24||
    Math.max(w,h)>280||pixels?.length!==4*w*h)return [];
  const n=w*h,mask=new Uint8Array(n),dark=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
    if(pixels[i*4+3]<200)continue;
    if(Math.min(r,g,b)>158&&Math.max(r,g,b)-Math.min(r,g,b)<54)mask[i]=1;
    else if(r>168&&g>145&&b<g*.5&&g>r*.63&&g<r*1.15)mask[i]=2;
    else if(Math.max(r,g,b)<92)dark[i]=1;
  }
  // Group detached strokes, but evaluate the original, unmodified silhouette.
  const seen=new Uint8Array(n),queue=new Int32Array(n),found=new Set();
  for(let i=0;i<n;i++){
    const ink=mask[i];
    if(!ink||seen[i])continue;
    let l=i%w,r=l,t=Math.floor(i/w),b=t,end=1;
    queue[0]=i;seen[i]=1;
    const gap=ink===1?Math.max(2,Math.round(w*.019)):1;
    for(let j=0;j<end;j++){
      const p=queue[j],x=p%w,y=Math.floor(p/w);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
        if(!dx&&!dy)continue;
        for(let step=1;step<=gap;step++){
          const u=x+dx*step,v=y+dy*step;
          if(u<0||u>=w||v<0||v>=h)break;
          const q=u+v*w;
          if(mask[q]!==ink)continue;
          if(!seen[q]){queue[end++]=q;seen[q]=1}
          break;
        }
      }
    }
    if(point&&(point.x*w<l||point.x*w>r||point.y*h<t||point.y*h>b))continue;
    const width=r-l+1,height=b-t+1,ratio=width/height,fill=end/(width*height);
    if(width<Math.max(40,w*.20)||height<25||Math.abs(l+r+1-w)>w*.62||
      Math.abs(t+b+1-h)>h*.62||l<1||r>=w-1||b>=h-1)continue;
    const row=y=>(t+Math.round(y*(height-1)))*w+l;
    const at=(x,y)=>row(y)+Math.round(x*(width-1));
    const strips=y=>{
      const runs=[];let start=-1;
      const base=row(y);
      for(let x=0;x<=width;x++){
        if(x<width&&mask[base+x]===ink){if(start<0)start=x}
        else if(start>=0){
          if(x-start>=Math.max(2,width*.022))runs.push([start/width,x/width]);
          start=-1;
        }
      }
      return runs;
    };
    if(ink===1&&ratio>1.58&&ratio<2.25&&fill>.28&&fill<.5&&t>0){
      // Parallel italic strokes above the hook, with dark margins and counters.
      const upper=strips(.12),lower=strips(.43);
      if(upper.length<3||lower.length<4||upper.length>8||lower.length>8)continue;
      const lean=upper[0][0]-lower.find(s=>s[0]>.09)?.[0];
      if(!(lean>.036&&lean<.17))continue;
      if(![[.04,.25],[.87,.25],[.82,.68],[.60,.88],[.22,.60]].every(([x,y])=>dark[at(x,y)]))continue;
      // Distinct heel, open middle and progressively narrowing tip to the right.
      const middle=strips(.61),heel=strips(.77),base=strips(.91);
      if(middle.length!==2||middle[0][1]>.17||middle[1][0]<.24||middle[1][1]<.51||
        middle[1][1]>.8||heel.length!==1||heel[0][0]>.07||heel[0][1]<.30||
        heel[0][1]>.61||base.length!==1||base[0][0]>.09||base[0][1]>.37||
        heel[0][1]-base[0][1]<.095)continue;
      let tip=0;
      for(let j=0;j<height;j++)if(mask[at(.88,j/(height-1))]===ink)tip++;
      if(tip>=1&&tip<height*.14)found.add('nike');
    }
    if(ink===2&&ratio>.71&&ratio<1.5&&fill>.29&&fill<.65){
      // The connected yellow figure must form two crowns, a central join
      // and three separate, near-vertical legs. Reject block letters and bars.
      const rows=[.43,.53,.64,.71].map(strips);
      if(!rows.every(a=>a.length===3&&a[0][0]<.16&&a[0][1]<.34&&
        a[1][0]>.30&&a[1][1]<.75&&a[2][0]>.68&&a[2][1]>.84&&
        a.every(([x,z])=>z-x>.042&&z-x<.26)))continue;
      const nearTop=x=>{
        for(let y=0;y<height;y++)if(mask[(t+y)*w+l+Math.round(x*(width-1))]===2)return y/height;
        return 1;
      };
      const high=(x0,x1)=>Math.min(...Array.from({length:12},(_,k)=>nearTop(x0+(x1-x0)*k/11)));
      const left=high(.17,.4),right=high(.61,.85);
      const joint=(rows[0][1][0]+rows[0][1][1])/2;
      if(left>.24||right>.24||nearTop(joint)<Math.max(left,right)+.05||
        nearTop(.06)<left+.2||nearTop(.94)<right+.2)continue;
      if(rows[0][0][0]<=rows[3][0][0]||rows[0][2][1]>=rows[3][2][1])continue;
      found.add('mcdonalds');
    }
  }
  if(found.size!==1)return [];
  const [slug]=found;
  return [{slug,reason:slug==='nike'?'Slanted lettering and curved check · verify the mark':'Two yellow arches · verify the mark'}];
}

