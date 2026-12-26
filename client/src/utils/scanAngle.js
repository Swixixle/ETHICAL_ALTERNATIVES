// Slanted signs and reflected light may defeat an axis-aligned outline.
// Use the geometry of neighboring color regions. Never infer from color alone.
export function angleHints(pixels,w,h,point){
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<24||Math.max(w,h)>480||
     pixels?.length!==w*h*4||![point?.x,point?.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return [];
  const px=point.x*w,py=point.y*h,n=w*h;
  const ink=new Uint8Array(n),queue=new Int32Array(n),seen=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if(pixels[4*i+3]<200)continue;
    const r=pixels[4*i],g=pixels[4*i+1],b=pixels[4*i+2];
    if(r>120&&r>g*1.33&&r>b*1.34)ink[i]=1;
    else if(g>92&&g>r*1.16&&g>b*1.15&&g-r>22)ink[i]=2;
    else if(b>112&&b>r*1.36&&b>g*1.12&&g>b*.32)ink[i]=3;
    else if(r>142&&g>123&&g>r*.65&&g<r*1.1&&b<g*.70)ink[i]=4;
  }
  const panes=[[],[],[],[],[]],hits=new Set();
  for(let i=0;i<n;i++){
    const color=ink[i];
    if(!color||seen[i])continue;
    let a=i%w,b=a,t=Math.floor(i/w),d=t,sx=0,sy=0,count=1;
    queue[0]=i;seen[i]=1;
    for(let j=0;j<count;j++){
      const k=queue[j],x=k%w,y=Math.floor(k/w);
      a=Math.min(a,x);b=Math.max(b,x);t=Math.min(t,y);d=Math.max(d,y);sx+=x;sy+=y;
      for(const step of [-1,1,-w,w]){
        if((x===0&&step===-1)||(x===w-1&&step===1))continue;
        const q=k+step;
        if(ink[q]===color&&!seen[q]){seen[q]=1;queue[count++]=q}
      }
    }
    const W=b-a+1,H=d-t+1,ratio=W/H,fill=count/(W*H);
    if(W<9||H<9||ratio<.42||ratio>1.95)continue;
    if(color===4&&W>=25&&H>=21&&ratio>.61&&ratio<1.45&&fill>.23&&fill<.69&&
      px>=a&&px<=b&&py>=t&&py<=d&&arches(queue,count,w,a,t,W,H))hits.add('mcdonalds');
    if(fill>=.49&&count>=85&&Math.abs(px-sx/count)<W*2.25&&Math.abs(py-sy/count)<H*2.25)
      panes[color].push({x:sx/count,y:sy/count,count,W,H,color,fill});
  }
  // Limit work even for large multicolored patterns.
  for(const list of panes)list.sort((a,b)=>b.count-a.count).splice(10);
  for(const r of panes[1])for(const g of panes[2])for(const b of panes[3]){
    const ux=g.x-r.x,uy=g.y-r.y,vx=b.x-r.x,vy=b.y-r.y;
    if(ux<r.W*.71||ux>r.W*1.39||vy<r.H*.54||vy>r.H*1.40||
      Math.abs(uy)>ux*.66||Math.abs(vx)>vy*.49)continue;
    const det=ux*vy-uy*vx;
    if(det<110||det>r.count*2||det<r.count*.75)continue;
    const dx=px-r.x,dy=py-r.y,u=(dx*vy-dy*vx)/det,v=(dy*ux-dx*uy)/det;
    if(u<-.48||v<-.48||u>1.48||v>1.48)continue;
    for(const y of panes[4]){
      if(Math.abs(y.x-g.x-vx)>.25*ux||Math.abs(y.y-b.y-uy)>.25*vy)continue;
      const four=[r,g,b,y];
      if(!four.every(c=>c.count>det*.49&&c.count<det*1.46&&c.W>ux*.66&&c.W<ux*1.61))continue;
      // Verify solid interior samples along each of the two perspective axes.
      const inside=four.every(c=>{
        let good=0;
        for(const s of [-.31,0,.31])for(const q of [-.31,0,.31]){
          const i=Math.round(c.x+s*ux+q*vx),j=Math.round(c.y+s*uy+q*vy);
          if(i>=0&&i<w&&j>=0&&j<h&&ink[i+j*w]===c.color)good++;
        }
        return good>=7;
      });
      if(inside)hits.add('microsoft');
    }
  }
  if(hits.size!==1)return [];
  const [slug]=hits;
  return [{slug,reason:slug==='microsoft'?'Four colored panes in a slanted square · verify the mark':'Two joined yellow arches · verify the mark'}];
}

function arches(queue,count,w,a,t,W,H){
  // Estimate the sign's slope from the outer feet. Then compare its two
  // crowns and its three long, separated legs in the corrected coordinates.
  let left=0,right=0;
  for(let j=0;j<count;j++){
    const x=queue[j]%w-a,y=Math.floor(queue[j]/w)-t;
    if(x<W*.27)left=Math.max(left,y);
    if(x>W*.73)right=Math.max(right,y);
  }
  const tilt=(right-left)/(.86*W);
  if(Math.abs(tilt)>.68)return false;
  const top=new Float32Array(W).fill(H*3),bottom=new Float32Array(W).fill(-H*3);
  let lo=H*3,hi=-H*3;
  for(let j=0;j<count;j++){
    const x=queue[j]%w-a,y=Math.floor(queue[j]/w)-t-tilt*x;
    top[x]=Math.min(top[x],y);bottom[x]=Math.max(bottom[x],y);
    lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  const depth=hi-lo;
  if(depth<.55*W||depth>1.31*W)return false;
  const bands=Array.from({length:4},()=>new Uint8Array(W));
  for(let j=0;j<count;j++){
    const x=queue[j]%w-a,y=Math.floor(queue[j]/w)-t-tilt*x;
    for(let k=0;k<bands.length;k++)if(Math.abs(y-lo-depth*(.5+.1*k))<=.85)bands[k][x]=1;
  }
  const rows=bands.map(row=>{
    const runs=[];let start=-1;
    for(let x=0;x<=W;x++){
      if(row[x]){if(start<0)start=x}
      else if(start>=0){if(x-start>=W*.04)runs.push([start/W,x/W]);start=-1}
    }
    return runs;
  });
  const legs=rows.filter(r=>r.length===3&&r[0][0]<.18&&r[0][1]<.34&&r[1][0]>.27&&
    r[1][1]<.74&&r[2][0]>.66&&r[2][1]>.81&&r.every(([x,y])=>y-x<.27));
  if(legs.length<3)return false;
  const highest=(l,r)=>Math.min(...top.slice(Math.floor(l*W),Math.ceil(r*W)));
  const first=highest(.12,.44),second=highest(.53,.87);
  if(Math.abs(first-second)>.23*depth||Math.max(first,second)>lo+.25*depth)return false;
  const middle=Math.max(...top.slice(Math.floor(W*.35),Math.ceil(W*.65)));
  if(middle<Math.max(first,second)+.045*depth||middle>lo+.59*depth)return false;
  if(highest(0,.065)<first+.20*depth||highest(.935,1)<second+.20*depth)return false;
  const feet=Math.max(...bottom.slice(Math.floor(W*.36),Math.ceil(W*.66)));
  return feet>lo+depth*.77;
}
