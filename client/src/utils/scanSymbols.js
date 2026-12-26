import {ringHints} from './scanRings.js';
import {angleHints} from './scanAngle.js';
import {markHints} from './scanMarks.js';
// Small set of shape hints on the selected crop. Never a verified brand.
// No color-only assignments. Multiple distinct matches cause abstention.
export function scanSymbols(canvas,point=null) {
  try {
    if (!canvas || Math.min(canvas.width,canvas.height) < 24) return [];
    const scale = Math.min(1, 280/Math.max(canvas.width,canvas.height));
    const w = Math.round(canvas.width*scale), h = Math.round(canvas.height*scale);
    if (Math.min(w,h)<20) return [];
    const small = document.createElement('canvas');
    small.width=w; small.height=h;
    const ctx=small.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(canvas,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    if(!point)return scanPixels(data,w,h);
    const W=canvas.width,H=canvas.height;
    if(Math.max(W,H)>480)return [];
    const px=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;
    const all=[...markHints(data,w,h,point),...ringHints(px,W,H,point),...angleHints(px,W,H,point)];
    return new Set(all.map(m=>m.slug)).size===1?[all[0]]:[];
  } catch { return []; }
}

// Exported for deterministic tests independent of camera access.
export function scanPixels(pixels,w,h) {
  if (!w || !h || pixels.length!==w*h*4 || w*h>280*280) return [];
  const n=w*h, colors=new Uint8Array(n), contrast=new Uint8Array(n);
  const hints=new Map();
  for(let i=0;i<n;i++){
    const r=pixels[4*i],g=pixels[4*i+1],b=pixels[4*i+2];
    const min=Math.min(r,g,b),max=Math.max(r,g,b);
    if(r>117 && g<r*.54 && b<r*.61) colors[i]=1;
    else if(g>118 && r>g*.29 && r<g*.91 && b<g*.47) colors[i]=2;
    else if(b>125 && r<b*.47 && g>b*.40 && g<b*.89) colors[i]=3;
    else if(r>150 && g>r*.57 && g<r*.92 && b<g*.45) colors[i]=4;
    if(min>172 && max-min<60) contrast[i]=1;
    if(max<86 && max-min<56) contrast[i]=2;
  }
  function nearCenter(cx,cy){return Math.abs(cx-w/2)<w*.31&&Math.abs(cy-h/2)<h*.31}
  const queue=new Int32Array(n);
  function components(mask,accept) {
    const seen=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const color=mask[i];
      if(!color||seen[i])continue;
      let a=i%w,b=a,c=Math.floor(i/w),d=c,start=0,end=1;
      seen[i]=1;queue[0]=i;
      while(start<end){
        const k=queue[start++],x=k%w,y=Math.floor(k/w);
        if(x<a)a=x;if(x>b)b=x;if(y<c)c=y;if(y>d)d=y;
        for(let j=0;j<4;j++){
          if((j===0&&x===0)||(j===1&&x===w-1))continue;
          const q=k+(j===0?-1:j===1?1:j===2?-w:w);
          if(mask[q]===color&&!seen[q]){seen[q]=1;queue[end++]=q}
        }
      }
      if(end<45||a===0||b===w-1||c===0||d===h-1)continue;
      const width=b-a+1,height=d-c+1;
      accept({a,c,width,height,x:(a+b)/2,y:(c+d)/2,color,fill:end/(width*height)});
    }
  }
  function at(mask,x,y){
    x=Math.round(x);y=Math.round(y);
    return x<0||x>=w||y<0||y>=h?0:mask[y*w+x];
  }
  // Look for a circular red ring separated from the red center by a light band.
  const squares=[[],[],[],[],[]],gold=[];
  components(colors,p=>{
    const {width,height,x,y,color,fill}=p;
    if(color===4&&width>4&&height>4&&fill>.26&&fill<.95&&Math.max(width,height)>10)gold.push(p);
    if(width>=9 && width>Math.min(w,h)*.08 && width/height>.88 && width/height<1.14 && fill>.91)
      squares[color].push(p);
    if(color!==1 || !nearCenter(x,y) || width/height<.84 || width/height>1.18 ||
       width<Math.max(28,Math.min(w,h)*.20)||fill<.34||fill>.56)return;
    let hits=0,ring=0;
    for(let j=0;j<36;j++){
      const a=2*Math.PI*j/36,dx=Math.cos(a)*width/2,dy=Math.sin(a)*height/2;
      const red=r=>at(colors,x+r*dx,y+r*dy)===1;
      const white=r=>at(contrast,x+r*dx,y+r*dy)===1;
      // Raised lettering casts a shadow in the white gap. Require a closed
      // ring, separate center and separate outer background even in shade.
      if(red(.13)&&red(.22)&&!red(.48)&&!red(.56)&&red(.78)&&red(.9)&&!red(1.13))ring++;
      if(red(.15)&&red(.25)&&white(.43)&&white(.55)&&red(.75)&&red(.9)&&white(1.08))hits++;
    }
    if(hits>=32||ring>=27)hints.set('target','Red bullseye pattern · check the mark');
  });
  // Six separate yellow rays, with a clear hub and equal spacing.
  // Opposite vertical arms give a center and scale for the other four.
  if(gold.length>=6&&gold.length<60)for(const top of gold)for(const bottom of gold){
    const r=(bottom.y-top.y)/2,cx=(top.x+bottom.x)/2,cy=top.y+r;
    if(r<Math.max(13,.09*Math.min(w,h))||!nearCenter(cx,cy)||Math.abs(top.x-bottom.x)>.3*r)continue;
    let found=0;
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,dx=Math.sin(angle)*r,dy=-Math.cos(angle)*r;
      if(!gold.some(g=>Math.hypot(g.x-cx-dx,g.y-cy-dy)<r*.21&&
        Math.abs(g.width-(.25*r+Math.abs(dx)*.57))<r*.28&&
        Math.abs(g.height-(.25*r+Math.abs(dy)*.57))<r*.28))break;
      if(at(colors,cx+.36*dx,cy+.36*dy)===4||at(colors,cx+dx,cy+dy)!==4||
         at(colors,cx+1.25*dx,cy+1.25*dy)!==4)break;
      found++;
    }
    if(found===6&&at(colors,cx,cy)!==4)hints.set('walmart','Six yellow rays · check the mark');
  }
  // The four panes must have the correct color order, area, position and gaps.
  for(const r of squares[1]){
    const side=(r.width+r.height)/2;
    function pane(color,col,row){
      return squares[color].find(p=>Math.abs(p.width-side)<.12*side&&Math.abs(p.height-side)<.12*side&&
        Math.abs(p.x-r.x-col*1.08*side)<.095*side&&Math.abs(p.y-r.y-row*1.08*side)<.095*side);
    }
    const g=pane(2,1,0),b=pane(3,0,1),y=pane(4,1,1);
    if(!g||!b||!y||!nearCenter((r.x+y.x)/2,(r.y+y.y)/2))continue;
    if(g.a<=r.a+r.width||b.c<=r.c+r.height||y.a<=b.a+b.width||y.c<=g.c+g.height)continue;
    hints.set('microsoft','Four colored squares · check the mark');
  }
  // Restrict the swoosh suggestion to an isolated, horizontal, high-contrast silhouette.
  components(contrast,p=>{
    const {a,c,width,height,x,y,color,fill}=p;
    if(!nearCenter(x,y)||width<Math.max(50,w*.3)||height<16||width/height<2.5||width/height>3.08||
       fill<.26||fill>.42)return;
    const opposite=color===1?2:1;
    let surround=0;
    for(let i=0;i<20;i++){
      const dx=a+(width-1)*i/19;
      if(at(contrast,dx,c-1)===opposite)surround++;
      if(at(contrast,dx,c+height)===opposite)surround++;
    }
    if(surround<34)return;
    // Test the rounded heel, rising upper edge, straight taper and narrow tip.
    const slices=[[.03,.32,.60,.72,.96],[.09,.11,.4,.86,1],[.16,0,.55,.90,1],
      [.27,.38,.68,.80,1],[.44,.27,.55,.55,.79],[.62,.18,.36,.36,.55],
      [.78,.06,.25,.18,.35],[.87,0,.17,.09,.23]];
    for(const [u,t0,t1,d0,d1] of slices){
      let top=1,bottom=-1;
      for(let j=0;j<height;j++){
        if(at(contrast,a+u*(width-1),c+j)===color){
          top=Math.min(top,j/(height-1));bottom=j/(height-1);
        }
      }
      if(top<t0||top>t1||bottom<d0||bottom>d1)return;
    }
    hints.set('nike','Curved check shape · check the mark');
  });
  for(const other of markHints(pixels,w,h))hints.set(other.slug,other.reason);
  if(hints.size!==1)return [];
  return Array.from(hints,([slug,reason])=>({slug,reason}));
}


