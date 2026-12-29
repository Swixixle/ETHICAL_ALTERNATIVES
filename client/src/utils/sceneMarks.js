// Offline scene analysis. Work with pixels only. Return tentative marks, never
// evidence of ownership or a product's manufacturer. All boxes are image-relative.
import apparel from './shapes.json' with {type:'json'};

// The new 24px coverage signatures in sceneShapes.json were derived from
// Simple Icons 16.41.0 (CC0) and the Bootstrap Icons Twitter mark (MIT).
import extra from './sceneShapes.json' with {type:'json'};

const maxSide = 896;
const finitePoint=p=>p&&[p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1);

export function scanSceneMarks(canvas,point=null){
  if(!canvas||Math.min(canvas.width,canvas.height)<24)return [];
  try{
    const scale=Math.min(1,maxSide/Math.max(canvas.width,canvas.height));
    const view=document.createElement('canvas');
    const w=view.width=Math.max(1,Math.round(canvas.width*scale));
    const h=view.height=Math.max(1,Math.round(canvas.height*scale));
    const ctx=view.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(canvas,0,0,w,h);
    return detectSceneMarks(ctx.getImageData(0,0,w,h).data,w,h,point);
  }catch{return []}
}

// Connected regions provide locations even when a mark is small or off-center.
// Limit expensive candidate work on photos of foliage, tags and printed patterns.
function components(mask,w,h,queue,seen){
  seen.fill(0);
  const parts=[];
  for(let i=0;i<mask.length;i++){
    const ink=mask[i];
    if(!ink||seen[i])continue;
    let x=i%w,y=(i/w)|0,r=x,b=y,n=1;
    seen[i]=1;queue[0]=i;
    for(let j=0;j<n;j++){
      const p=queue[j],u=p%w,v=(p/w)|0;
      if(u<x)x=u;if(u>r)r=u;if(v<y)y=v;if(v>b)b=v;
      for(let row=Math.max(v-1,0);row<=Math.min(v+1,h-1);row++){
        const last=row*w+Math.min(w-1,u+1);
        for(let q=row*w+Math.max(0,u-1);q<=last;q++){
          if(!seen[q]&&mask[q]===ink){seen[q]=1;queue[n++]=q}
        }
      }
    }
    if(n<22||r-x<3||b-y<3||n>w*h*.7)continue;
    parts.push({x,y,w:r+1-x,h:b+1-y,n,ink});
  }
  return parts.sort((a,b)=>b.n-a.n).slice(0,160);
}

function union(a,b){
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
  return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y,ink:a.ink,n:a.n+b.n};
}

function overlap(a,b){
  const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
  const h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  return w>0&&h>0?w*h/Math.min(a.w*a.h,b.w*b.h):0;
}

// Count alternating radial bands, including an inverted white-on-red mark.
// A disc, a ring, or a red patch by itself is insufficient.
function bullseye(box,labels,w,h){
  const {x,y,w:W,h:H,ink,n}=box;
  if(![1,5].includes(ink)||Math.min(W,H)<21||W/H<.54||W/H>1.65||
     n/(W*H)<.26||n/(W*H)>.6)return false;
  let matching=0;
  const inverse=ink===1?5:1;
  for(let i=0;i<32;i++){
    const angle=i*Math.PI/16,dx=Math.cos(angle),dy=Math.sin(angle);
    const at=r=>{
      const u=Math.floor(x+W*(1+dx*r)*.5),v=Math.floor(y+H*(1+dy*r)*.5);
      return u>=0&&u<w&&v>=0&&v<h?labels[v*w+u]:0;
    };
    if(at(.12)===ink&&at(.24)===ink&&at(.49)===inverse&&at(.55)===inverse&&
       at(.78)===ink&&at(.87)===ink&&at(1.11)!==ink)matching++;
  }
  return matching>=25;
}

// Pane colors must occur in the right order with matching sizes, two
// nearly perpendicular axes and a fourth corner at their vector sum.
function windows(parts){
  const panes=parts.filter(p=>p.ink<=4&&Math.min(p.w,p.h)>=7&&
    p.n>p.w*p.h*.65&&p.w/p.h>.65&&p.w/p.h<1.55);
  const result=[];
  for(const a of panes){
    if(a.ink!==1)continue;
    const neighbors=panes.filter(b=>b.ink!==1&&b.n/a.n>.64&&b.n/a.n<1.55&&
      Math.abs(a.x-b.x)<1.7*a.w&&Math.abs(a.y-b.y)<1.7*a.h);
    for(const g of neighbors.filter(b=>b.ink===2)){
      if(g.x-a.x<a.w*.73||g.x-a.x>a.w*1.32||Math.abs(g.y-a.y)>.43*a.h)continue;
      for(const b of neighbors.filter(b=>b.ink===3)){
        if(b.y-a.y<a.h*.73||b.y-a.y>a.h*1.32||Math.abs(b.x-a.x)>.43*a.w)continue;
        const y=neighbors.find(p=>p.ink===4&&Math.abs(p.x-g.x-b.x+a.x)<.2*a.w&&
          Math.abs(p.y-g.y-b.y+a.y)<.2*a.h);
        if(y)result.push(union(union(a,g),union(b,y)));
      }
    }
  }
  return result;
}

// Coverage masks use the same 24x24 format as garmentLogo. Normalize both
// directions of contrast, including negative-space marks. Correlation against
// the *centered* template penalizes a solid circle enclosing an intricate logo.
const templates=Object.entries({...apparel,...extra}).map(([name,[x,y,hex]])=>{
  const mask=Float32Array.from(hex,n=>parseInt(n,16)/15);
  const mean=mask.reduce((s,n)=>s+n,0)/576;
  const centered=mask.map(v=>v-mean);
  const norm=Math.sqrt(centered.reduce((s,n)=>s+n*n,0));
  return {name,ratio:(200+x*2)/(200+y*2),mean,weights:centered.map(v=>v/norm)};
});

const strictScores={'Beats by Dre':.89,Motorola:.85,Spotify:.84,Shell:.84,
  Mitsubishi:.86,Tesla:.78,Instagram:.79};
function compare(mask,stride,box,isColor){
  const {x,y,w,h,ink}=box,ratio=w/h;
  if(w<19||h<10||ratio<.55||ratio>7.6||box.n/(w*h)>.94)return;
  const plausible=templates.filter(t=>Math.abs(Math.log(ratio/t.ratio))<.33);
  if(!plausible.length)return;
  // Four samples/cell retain small internal features when the image is scaled.
  const grid=new Float32Array(576);
  let sum=0,squares=0;
  for(let v=0;v<24;v++){
    const top=(y+Math.floor((v+.25)*h/24))*stride+x;
    const bottom=(y+Math.floor((v+.75)*h/24))*stride+x;
    for(let u=0;u<24;u++){
      const a=Math.floor((u+.25)*w/24),b=Math.floor((u+.75)*w/24);
      const value=((mask[top+a]===ink)+(mask[top+b]===ink)+(mask[bottom+a]===ink)+(mask[bottom+b]===ink))*.25;
      grid[v*24+u]=value;
      sum+=value;squares+=value*value;
    }
  }
  const norm=Math.sqrt(squares-sum*sum/576);
  if(norm<4)return;
  let best=0,next=0,winner;
  for(const t of plausible){
    const densityError=Math.abs(sum/576-t.mean);
    if(densityError>.17)continue;
    let score=0;
    for(let i=0;i<576;i++)score+=grid[i]*t.weights[i];
    score=score/norm-.32*Math.abs(Math.log(ratio/t.ratio))-.3*densityError;
    if(score>best){next=best;best=score;winner=t}
    else if(score>next)next=score;
  }
  if(!winner||best-next<=.09)return;
  // An embroidered or foreshortened taper can have a flatter tip. Require
  // a tall, low heel, a narrowing waist and a thin raised end before accepting.
  if(winner.name==='Nike'&&best>.54&&ratio>2.25&&ratio<3.65){
    const edges=u=>{
      let top=24,bottom=-1;
      for(let v=0;v<24;v++)if(grid[v*24+u]>.35){
        top=Math.min(top,v);bottom=v;
      }
      return {top,bottom,length:bottom-top+1};
    };
    const heel=edges(2),middle=edges(10),tip=edges(19);
    if(heel.top<=9&&heel.bottom>=20&&middle.bottom>=12&&middle.bottom<=20&&
       middle.length>0&&middle.length<=9&&tip.length>0&&tip.length<=5&&
       tip.bottom+4<middle.bottom&&middle.top>=tip.top+3)
      return {name:winner.name,score:best};
  }
  const goldArches=winner.name==='McDonalds'&&isColor&&ink===4;
  // Circular badges share an outer silhouette across unrelated brands.
  // Require a much closer match of their interior details.
  const threshold=goldArches ? .61 : strictScores[winner.name]||.71;
  if(best>=threshold)return {name:winner.name,score:best};
}

// Grow groups from the closest ink islands first. Retain individual
// bounds and each union to handle separated stripes and small details.
function candidates(parts){
  const boxes=parts.slice(),groups=parts.slice(),edges=[];
  const parent=parts.map((_,i)=>i);
  const root=i=>{while(i!==parent[i])i=parent[i];return i};
  for(let i=0;i<parts.length;i++){
    const a=parts[i];
    for(let j=i+1;j<parts.length;j++){
      const b=parts[j];
      if(a.ink!==b.ink||b.n<a.n*.01||overlap(a,b)>.95)continue;
      const gapX=Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w);
      const gapY=Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h);
      const gap=Math.hypot(gapX,gapY);
      if(gap<=Math.max(5,.19*Math.max(a.w,a.h,b.w,b.h)))edges.push({i,j,gap});
    }
  }
  for(const {i,j} of edges.sort((a,b)=>a.gap-b.gap)){
    const u=root(i),v=root(j);
    if(u===v)continue;
    parent[v]=u;
    groups[u]=union(groups[u],groups[v]);
    boxes.push(groups[u]);
  }
  return boxes;
}

export function detectSceneMarks(pixels,w,h,point=null){
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<24||
     Math.max(w,h)>maxSide||pixels?.length!==w*h*4)return [];
  const n=w*h,colors=new Uint8Array(n),gray=new Uint8Array(n);
  const queue=new Int32Array(n),seen=new Uint8Array(n),mask=new Uint8Array(n);
  const hits=[];
  function add(name,box,score,reason){
    hits.push({name,box:{x:box.x/w,y:box.y/h,w:box.w/w,h:box.h/h},score,reason});
  }
  for(let i=0;i<n;i++){
    const j=i*4;
    const r=pixels[j],g=pixels[j+1],b=pixels[j+2];
    if(pixels[j+3]<128){gray[i]=255;colors[i]=5;continue}
    gray[i]=(r*3+g*6+b)/10;
    if(r>106&&r>g*1.4&&r>b*1.3)colors[i]=1;
    else if(g>66&&g>r*1.14&&g>b*1.08&&g-r>16)colors[i]=2;
    else if(b>103&&b>r*1.34&&b>g*1.1&&g>b*.31)colors[i]=3;
    else if(r>139&&g>106&&g>r*.57&&g<r*1.09&&b<g*.66)colors[i]=4;
    else if(gray[i]>151&&Math.max(r,g,b)-Math.min(r,g,b)<68)colors[i]=5;
  }
  function pass(channel){
    const parts=components(channel,w,h,queue,seen);
    if(channel===colors){
      for(const box of parts){
        if(bullseye(box,channel,w,h))add('Target',box,.99,'Contrasting bullseye and center');
      }
      for(const box of windows(parts))add('Microsoft',box,.99,'Four colored panes');
    }
    for(const box of candidates(parts)){
      const hit=compare(channel,w,box,channel===colors);
      if(hit)add(hit.name,box,hit.score,'Shape of the visible mark');
    }
  }
  pass(colors);
  for(const threshold of [126,73,181]){
    for(let i=0;i<n;i++)mask[i]=gray[i]>threshold?1:2;
    pass(mask);
  }
  const distance=({box:b})=>Math.hypot(Math.max(0,b.x-point.x,point.x-b.x-b.w),
    Math.max(0,b.y-point.y,point.y-b.y-b.h));
  const clean=[];
  for(const candidate of hits.sort((a,b)=>b.score-a.score)){
    if(clean.some(h=>overlap(h.box,candidate.box)>.61))continue;
    clean.push(candidate);
  }
  if(finitePoint(point))clean.sort((a,b)=>distance(a)-distance(b));
  return clean.slice(0,48).map(({name,box,reason})=>({
    slug:name==='Twitter'?'twitter-x':name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),
    name:name==='McDonalds'?"McDonald's":name,box,reason,level:'possible'
  }));
}
