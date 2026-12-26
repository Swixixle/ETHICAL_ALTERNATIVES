// Inspect concentric boundaries along many rays, including in angled views.
// A store color alone never qualifies. The caller still requires confirmation.
export function ringHints(p,w,h,point){
  if(w*h>480*480||Math.min(w,h)<24||p.length!==4*w*h)return [];
  const n=w*h,tone=new Uint8Array(n),seen=new Uint8Array(n),q=new Int32Array(n);
  for(let i=0;i<n;i++){
    const r=p[i*4],g=p[i*4+1],b=p[i*4+2];
    if(Math.min(r,g,b)>164&&Math.max(r,g,b)-Math.min(r,g,b)<72)tone[i]=1;
    else if(g>44&&g>r*1.23&&g>b*1.10&&g-r>17)tone[i]=2;
  }
  const hits=new Map();
  for(let j=0;j<n;j++){
    const t=tone[j];if(!t||seen[j])continue;
    let L=j%w,R=L,T=Math.floor(j/w),B=T,head=0,count=1;
    q[0]=j;seen[j]=1;
    while(head<count){
      const k=q[head++],x=k%w,y=Math.floor(k/w);
      L=Math.min(L,x);R=Math.max(R,x);T=Math.min(T,y);B=Math.max(B,y);
      for(let m=0;m<4;m++){
        if((m===0&&!x)||(m===1&&x===w-1))continue;
        const a=k+(m===0?-1:m===1?1:m===2?-w:w);
        if(!seen[a]&&tone[a]===t){seen[a]=1;q[count++]=a}
      }
    }
    const W=R-L+1,H=B-T+1,ratio=W/H,X=(R+L)/2,Y=(T+B)/2,fill=count/(W*H);
    if(Math.min(W,H)<22||ratio<.38||ratio>1.55||fill<.13||fill>.6)continue;
    if(point?Math.hypot((point.x*w-X)/W,(point.y*h-Y)/H)>.49:
      Math.hypot((X-w/2)/w,(Y-h/2)/h)>.24)continue;
    const pos=(dx,dy)=>{
      const x=Math.round(X+dx*W/2),y=Math.round(Y+dy*H/2);
      return x<0||x>=w||y<0||y>=h?-1:y*w+x;
    };
    if(t===1&&tone[pos(0,0)]===1){
      let good=0,red=0;
      for(let k=0;k<32;k++){
        const dx=Math.cos(k*Math.PI/16),dy=Math.sin(k*Math.PI/16);
        const isWhite=r=>tone[pos(dx*r,dy*r)]===1;
        if(!isWhite(.15)||isWhite(.47)||isWhite(.54)||!isWhite(.79)||!isWhite(.86)||isWhite(1.26))continue;
        good++;
        const m=pos(dx*1.3,dy*1.3)*4;
        if(m>=0&&p[m]>60&&p[m]>p[m+1]*1.4&&p[m]>p[m+2]*1.15)red++;
      }
      if(good>=22&&red>=7)hits.set('target','Light bullseye on red · check the mark');
    }
    if(t===2&&Math.min(W,H)>54&&ratio>.55&&ratio<1.28&&tone[pos(0,0)]!==2){
      let greenRays=0,empty=0,pattern=0,light=0,dark=0;
      for(let k=0;k<48;k++){
        const a=k*Math.PI/24,dx=Math.cos(a),dy=Math.sin(a);
        let ring=0;
        for(let i=0;i<7;i++)if(tone[pos((.67+.045*i)*dx,(.67+.045*i)*dy)]===2)ring++;
        if(ring>=2)greenRays++;
        if(tone[pos(.43*dx,.43*dy)]===2)empty++;
      }
      if(greenRays<34||empty>6)continue;
      // Inside a green lettered band, expect dense, alternating light and
      // near-black curved strokes on either side of a lighter central figure.
      let left=0,right=0;
      for(let row=0;row<13;row++){
        const y=-.33+row*.055;
        let prior=-1,changes=0;
        for(let step=-25;step<=25;step++){
          const i=pos(step*.02,y)*4;
          const l=(p[i]+2*p[i+1]+p[i+2])*.25;
          const v=l>142?1:l<76?0:-1;
          if(v===1)light++;if(v===0)dark++;
          if(v<0)continue;
          if(prior!==-1&&v!==prior){changes++;if(step<0)left++;else right++}
          prior=v;
        }
        if(changes>=6)pattern++;
      }
      if(pattern>=7&&left>=34&&right>=34&&light>155&&dark>135)
        hits.set('starbucks','Green circular band and striped center · verify the logo');
    }
  }
  return [...hits].map(([slug,reason])=>({slug,reason}));
}
