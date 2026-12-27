import shapes from './shapes.json';
// 24px coverage grids derived from 200px Simple Icons 16.41.0 silhouettes.
// Match only isolated marks. Trim both polarities and reject ambiguous results.
export function garmentLogo(canvas){
 const t=document.createElement('canvas'),s=200/Math.max(canvas.width,canvas.height);
 const w=t.width=Math.round(canvas.width*s),h=t.height=Math.round(canvas.height*s);
 if(Math.min(w,h)<24)return '';
 const ctx=t.getContext('2d');
 ctx.drawImage(canvas,0,0,w,h);
 const data=ctx.getImageData(0,0,w,h).data;
 const values=Array.from({length:w*h},(_,i)=>.3*data[i*4]+.59*data[i*4+1]+.11*data[i*4+2]);
 const sorted=values.slice().sort((a,b)=>a-b);
 const low=sorted[Math.floor(values.length*.03)],high=sorted[Math.floor(values.length*.97)];
 if(high-low<35)return '';
 const scores={};
 for(const light of [true,false])for(const fraction of [.35,.55,.7]){
  const pixels=[],xs=Array(w).fill(0),ys=Array(h).fill(0);
  values.forEach((v,i)=>{
   if((v>low+fraction*(high-low))===light){
    const x=i%w,y=Math.floor(i/w);
    pixels.push([x,y]);xs[x]++;ys[y]++;
   }
  });
  const edge=n=>n>=2;
  const x0=xs.findIndex(edge),y0=ys.findIndex(edge);
  const width=xs.findLastIndex(edge)-x0+1,height=ys.findLastIndex(edge)-y0+1;
  if(width<30||height<12)continue;
  const grid=Array(576).fill(0);
  for(const [x,y] of pixels){
   const u=Math.floor((x-x0)*24/width),v=Math.floor((y-y0)*24/height);
   if(u>=0&&u<24&&v>=0&&v<24)grid[v*24+u]+=576/(width*height);
  }
  for(const [name,[left,top,mask]] of Object.entries(shapes)){
   const aspect=Math.abs(Math.log(width/height*(200+2*top)/(200+2*left)));
   if(aspect>.32)continue;
   let intersection=0,union=0;
   grid.forEach((n,i)=>{
    const a=Math.min(1,n),b=parseInt(mask[i],16)/15;
    intersection+=Math.min(a,b);union+=Math.max(a,b);
   });
   scores[name]=Math.max(scores[name]||0,intersection/union-aspect*.3);
  }
 }
 const [a,b]=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
 return a&&a[1]>.62&&a[1]-(b?.[1]||0)>.09?a[0]:'';
}
