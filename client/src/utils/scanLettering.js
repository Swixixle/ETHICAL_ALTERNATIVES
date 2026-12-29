// Group high-contrast letters along the line that passes through a tap.
// Use only pixels in that line. Avoid promoting a neighboring storefront.
export function letterLine(p,w,h,x,y,scene=false) {
  if(!w||!h||w*h>1800000||p.length!==w*h*4)return null;
  const n=w*h, ink=new Uint8Array(n), marks=new Int32Array(n), q=new Int32Array(n);
  let charcoal=0, brightRed=0;
  for(let i=0;i<n;i++){
    const r=p[4*i],g=p[4*i+1],b=p[4*i+2],a=Math.min(r,g,b),z=Math.max(r,g,b);
    if(a>=187&&z-a<59)ink[i]=1;
    else if(r>122&&g<r*.53&&b<r*.62){
      ink[i]=2;
      if(r>175)brightRed++;
    }
    else if(r>175&&g>r*.56&&b<g*.56)ink[i]=3;
    else if(scene&&b>65&&r<b*.68&&g<b*.73)ink[i]=5;
    else if(z<68)ink[i]=4;
    else if(z<116&&z-a<74)charcoal++;
  }
  const first=extractRow(ink,marks,q,w,h,x,y,scene);
  if((scene?first?.length:first)||Math.max(charcoal,brightRed)<n*.003)return first;
  // Try a second palette only if the original pass could not isolate a row.
  // Black lettering under glare can look charcoal. Shadows touching the
  // edges of raised red letters can join a whole name into one component.
  for(let i=0;i<n;i++){
    const r=p[4*i],g=p[4*i+1],b=p[4*i+2],z=Math.max(r,g,b);
    if(ink[i]===2&&(r<=175||g>=r*.51||b>=r*.60))ink[i]=0;
    else if(!ink[i]&&z<116&&z-Math.min(r,g,b)<74)ink[i]=4;
  }
  marks.fill(0);
  return extractRow(ink,marks,q,w,h,x,y,scene);
}

function extractRow(ink,marks,q,w,h,x,y,scene) {
  const n=ink.length;
  const glyphs=[];
  let id=0;
  for(let i=0;i<n;i++){
    const tone=ink[i];
    if(!tone||marks[i])continue;
    let left=i%w,right=left,top=Math.floor(i/w),bottom=top,read=0,end=1;
    q[0]=i;marks[i]=++id;
    while(read<end){
      const k=q[read++],u=k%w,v=Math.floor(k/w);
      left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
      for(let m=0;m<4;m++){
        if((m===0&&u===0)||(m===1&&u===w-1))continue;
        const j=k+(m===0?-1:m===1?1:m===2?-w:w);
        if(ink[j]===tone&&!marks[j]){q[end++]=j;marks[j]=id}
      }
    }
    const a=right-left+1,b=bottom-top+1;
    if(end<24||b<Math.max(8,h*.035)||a/b<.07||a/b>2.4||b>h*.91||end/(a*b)<.12||
        left===0||top===0||right===w-1||bottom===h-1)continue;
    glyphs.push({id,left,right,top,bottom,w:a,h:b,x:(left+right)/2,y:(top+bottom)/2,tone});
  }
  if(glyphs.length>320)return null;
  const rows=[];
  for(const a of glyphs){
    if(scene){x=a.x;y=a.y}
    else if(Math.abs(x-a.x)>a.w/2+.45*a.h || Math.abs(y-a.y)>.68*a.h)continue;
    const row=[a];
    for(const side of [-1,1]){
      let last=a;
      for(let count=0;count<22;count++){
        let next=null,score=Infinity;
        for(const b of glyphs){
          if(b.tone!==a.tone||b.h<a.h*.51||b.h>a.h*1.82||side*(b.x-last.x)<.09*a.h)continue;
          const gap=side===1?b.left-last.right:last.left-b.right;
          const dy=Math.abs(b.y-last.y);
          if(gap<-.45*a.h||gap>.56*a.h||dy>Math.max(b.h,last.h)*.54)continue;
          const dist=side*(b.x-last.x)+dy*.25;
          if(dist<score){score=dist;next=b}
        }
        if(!next)break;
        if(side===1)row.push(next);else row.unshift(next);
        last=next;
      }
    }
    if(row.length<3)continue;
    // A circular store icon can sit just before the name. If a ring
    // encloses a separate dot, leave the icon to the shape matcher.
    const ring=row[0],mid=Math.round(ring.y)*w+Math.round(ring.x);
    if(row.length>3&&ring.w/ring.h>.8&&ring.w/ring.h<1.2&&ink[mid]===a.tone&&
       marks[mid]!==ring.id&&ink[mid-Math.round(.27*ring.w)]!==a.tone&&
       ink[mid+Math.round(.27*ring.w)]!==a.tone)row.shift();
    const mean=key=>row.reduce((s,b)=>s+b[key],0)/row.length;
    const cx=mean('x'),cy=mean('y'),mh=mean('h');
    const slope=row.reduce((s,b)=>s+(b.x-cx)*(b.y-cy),0)/row.reduce((s,b)=>s+(b.x-cx)**2,0);
    if(Math.abs(slope)>.48||Math.abs(y-(cy+slope*(x-cx)))>.64*mh)continue;
    const L=row[0].left,R=row.at(-1).right;
    if(x<L||x>R||R-L<mh*1.3||row.some(b=>Math.abs(b.y-(cy+slope*(b.x-cx)))>.36*mh))continue;
    if(scene&&(mh>h*.38||R-L<2*mh))continue;
    const score=scene?row.length*Math.sqrt(mh):row.length-Math.abs(cy+slope*(x-cx)-y)/mh;
    rows.push({L,R,cx,cy,mh,slope,row,score});
  }
  rows.sort((a,b)=>b.score-a.score);
  if(!scene)return rows.length?renderRow(rows[0],marks,w):null;
  // Neighboring letters generate the same line. Recognize it only once.
  const used=new Set(),lines=[];
  for(const candidate of rows){
    if(candidate.row.some(g=>used.has(g.id)))continue;
    for(const g of candidate.row)used.add(g.id);
    const top=Math.min(...candidate.row.map(g=>g.top)),bottom=Math.max(...candidate.row.map(g=>g.bottom));
    const box={x:candidate.L/w,y:top/h,w:(candidate.R-candidate.L+1)/w,h:(bottom-top+1)/h};
    lines.push({box,...renderRow(candidate,marks,w)});
    if(lines.length===5)break;
  }
  return lines;
}
function renderRow(best,marks,w){
  const {L,R,cx,cy,mh,row}=best,slope=Math.abs(best.slope)<.055?0:best.slope;
  const W=R-L+1,H=Math.ceil(mh*2.4),out=new Uint8Array(W*H);
  const ids=new Set(row.map(e=>e.id));
  for(let i=0;i<W;i++){
    const u=L+i,base=Math.round(cy+(u-cx)*slope-H/2);
    for(let j=0;j<H;j++)if(ids.has(marks[(base+j)*w+u]))out[j*W+i]=1;
  }
  return {mask:out,width:W,height:H,tilt:slope,count:row.length,tone:row[0].tone};
}

export function signCanvas(area){
  const {canvas,x,y}=area,w=canvas.width,h=canvas.height;
  const raw=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
  const row=letterLine(raw,w,h,x,y);
  return row?rowCanvas(row):null;
}
export function signRows(canvas){
  const scale=Math.min(1,800/Math.max(canvas.width,canvas.height));
  const small=document.createElement('canvas');
  const w=small.width=Math.round(canvas.width*scale),h=small.height=Math.round(canvas.height*scale);
  if(w<30||h<20)return [];
  const g=small.getContext('2d',{willReadFrequently:true});
  g.drawImage(canvas,0,0,w,h);
  const raw=g.getImageData(0,0,w,h).data;
  return (letterLine(raw,w,h,0,0,true)||[]).map(r=>({box:r.box,canvas:rowCanvas(r)}));
}
function rowCanvas(row){
  const line=document.createElement('canvas');line.width=row.width+36;line.height=row.height;
  const ctx=line.getContext('2d'),pixels=ctx.createImageData(row.width,row.height);
  for(let i=0;i<row.mask.length;i++){
    const v=row.mask[i]?0:255;
    pixels.data[4*i]=pixels.data[4*i+1]=pixels.data[4*i+2]=v;pixels.data[4*i+3]=255;
  }
  ctx.fillStyle='white';ctx.fillRect(0,0,line.width,line.height);ctx.putImageData(pixels,18,0);
  return line;
}
