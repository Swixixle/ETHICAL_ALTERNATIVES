// Recover product panels separated by contrasting bands and fine curved
// handles. Called only for the quick outline when there is no model result.
export function productParts(frame,tap,local,edges,regions){
  const {w,h,n,r,g,b}=frame, labels=new Int32Array(n);
  const parts=regions(frame,labels,tap,5,edges,null).filter(p=>!p.border);
  if(!parts.length)return local;
  const tx=tap%w,ty=Math.floor(tap/w);
  const lookup=new Map();
  for(const p of parts){
    p.width=p.right-p.x+1;p.height=p.bottom-p.y+1;
    p.fill=p.count/(p.width*p.height);
    p.rgb=[0,0,0];lookup.set(p.id,p);
  }
  for(let i=0;i<n;i++){
    const p=lookup.get(labels[i]);
    if(p){p.rgb[0]+=r[i];p.rgb[1]+=g[i];p.rgb[2]+=b[i]}
  }
  for(const p of parts)p.rgb=p.rgb.map(c=>c/p.count);
  const delta=(a,b)=>Math.max(...a.rgb.map((v,i)=>Math.abs(v-b.rgb[i])));
  const inside=(p,x,y)=>x>=p.x&&x<=p.right&&y>=p.y&&y<=p.bottom;
  const clicked=lookup.get(labels[tap]);
  const peers=parts.filter(p=>p.fill>.46&&p.count>n*.009);
  // A wraparound band has aligned edges, similarly colored opposing
  // panels and a visible, contrasting strip joining the pair.
  for(const top of peers){
    for(const bottom of peers){
      const gap=bottom.y-top.bottom-1;
      if(gap<5||gap>top.width||delta(top,bottom)>16||
        Math.abs(top.x-bottom.x)+Math.abs(top.right-bottom.right)>top.width*.14)continue;
      const band=parts.find(p=>p.y>top.bottom&&p.bottom<bottom.y&&p.height>gap*.55&&
        p.fill>.46&&Math.abs(top.x-p.x)+Math.abs(top.right-p.right)<top.width*.14);
      if(!band)continue;
      const group=[top,band,bottom];
      const cap=parts.find(p=>p.bottom<top.y&&top.y-p.bottom<=5&&p.width<top.width*.82&&
        p.width>top.width*.2&&p.height<p.width&&p.x>top.x&&p.right<top.right&&p.fill>.62);
      if(cap)group.push(cap);
      if(!group.includes(clicked)&&!inside(band,tx,ty))continue;
      const mask=assemble(group);
      // Fill the entire band including the printed mark, without growing
      // out into objects that touch either side.
      for(let y=top.bottom;y<=bottom.y;y++){
        mask.fill(1,y*w+Math.max(top.x,bottom.x),y*w+Math.min(top.right,bottom.right)+1);
      }
      return {mask,part:top};
    }
  }
  // A narrow curved region can meet a larger body at two ends. The
  // bounding rectangle may contain mostly air, which should stay clear.
  const handle=p=>p.fill<.38&&p.width>5&&p.height>5;
  function touches(loop,body){
    if(!handle(loop)||body.count<loop.count*3||body.fill<.4||delta(loop,body)>32)return false;
    const vertical=loop.y>=body.y-3&&loop.bottom<=body.bottom+3&&
      Math.min(Math.abs(loop.x-body.right),Math.abs(loop.right-body.x))<=9;
    const horizontal=loop.x>=body.x-3&&loop.right<=body.right+3&&
      Math.min(Math.abs(loop.y-body.bottom),Math.abs(loop.bottom-body.y))<=9;
    return vertical||horizontal;
  }
  if(clicked){
    const body=handle(clicked)?peers.find(p=>touches(clicked,p)):clicked;
    if(body){
      const group=parts.filter(p=>touches(p,body));
      if(group.length){
        const mask=assemble([body,...group]);
        if(local&&local.part.count<=body.count*1.18){
          for(let i=0;i<n;i++)if(local.mask[i])mask[i]=1;
        }
        // A top loop needs its full panel restored to preserve printed
        // marks. Side loops remain open and isolated from adjacent faces.
        const topLoop=group.some(p=>p.bottom<=body.y+9);
        return {mask,part:{...body,count:mask.reduce((sum,pixel)=>sum+pixel,0)},needsSeams:topLoop};
      }
    }
    // Do not combine two sharply separated neighboring faces merely
    // because they blend together at a coarser edge threshold.
    if(clicked.fill>.82&&clicked.count>n*.04&&local&&local.part.count>clicked.count*1.4){
      const other=peers.some(p=>p!==clicked&&p.fill>.8&&p.count>clicked.count*.4&&
        delta(p,clicked)>12&&Math.min(Math.abs(clicked.right-p.x),Math.abs(p.right-clicked.x))<=4&&
        Math.min(p.bottom,clicked.bottom)-Math.max(p.y,clicked.y)>Math.min(p.height,clicked.height)*.7&&
        local.mask[Math.floor((p.bottom+p.y)/2)*w+Math.floor((p.right+p.x)/2)]);
      if(other)return {mask:assemble([clicked]),part:clicked};
    }
    if(!local&&clicked.count>n*.025&&clicked.fill>.48)
      return {mask:assemble([clicked]),part:clicked};
  }
  // A tap on a narrow contrasting seam may miss the larger material
  // running along both of its sides. Require opposing votes so a tap on
  // the nearby background cannot pull in an arbitrary neighbor.
  if(!local&&tx>=3&&ty>=3&&tx<w-3&&ty<h-3){
    const candidates=regions(frame,labels,tap,9,edges,null);
    for(const step of [1,w,w-1,w+1]){
      const id=labels[tap-2*step];
      if(labels[tap+2*step]!==id||labels[tap-3*step]!==id||labels[tap+3*step]!==id)continue;
      const part=candidates.find(p=>p.id===id&&!p.border&&p.count>=n*.018);
      if(part)return {mask:assemble([part]),part,needsSeams:true};
    }
  }
  return local;

  function assemble(group){
    const keep=new Uint8Array(n+1),mask=new Uint8Array(n);
    for(const p of group)keep[p.id]=1;
    for(let i=0;i<n;i++)mask[i]=keep[labels[i]];
    // Bridge short seams between selected pieces, leaving true holes open.
    for(const step of [1,w]){
      const len=step===1?w:h;
      for(let l=0;l<n/len;l++){
        const start=step===1?l*w:l;
        let prev=-1;
        for(let k=0;k<len;k++)if(mask[start+k*step]){
          if(prev>=0&&k-prev<=9)for(let j=prev+1;j<k;j++)mask[start+j*step]=1;
          prev=k;
        }
      }
    }
    return mask;
  }
}

