// Spatial evidence stays separate from the archive. Never substitute a parent
// or an alias for the mark a person actually selected.
export const fullFrame={x:0,y:0,w:1,h:1};
const key=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const centerOf=b=>({x:b.x+b.w/2,y:b.y+b.h/2});
export function productArea(b,ratio,padding=.32){
  const side=Math.max(b.w*ratio,b.h)*(1+padding*2);
  const w=Math.min(1,side/ratio),h=Math.min(1,side);
  const p=centerOf(b);
  return {x:Math.max(0,Math.min(p.x-w/2,1-w)),y:Math.max(0,Math.min(p.y-h/2,1-h)),w,h};
}
export function locateMark(hit,frame=fullFrame){
  const b=hit.box;
  return {...hit,box:{x:frame.x+b.x*frame.w,y:frame.y+b.y*frame.h,w:b.w*frame.w,h:b.h*frame.h}};
}
export function candidate(input,profiles,method='logo'){
  const name=input.name||input.brand;
  if(!name)return null;
  const direct=profiles.find(p=>p.slug && (p.slug===input.slug||key(p.slug)===key(name)||key(p.name)===key(name)));
  const brandKey=direct?.slug||key(name);
  return {name,slug:direct?.slug,recordName:direct?.name,brandKey,method,box:input.box,
    reason:input.reason||input.evidence||'Possible visual match',level:input.level||'possible',text:input.text||''};
}
export function atPoint(list,p,ratio){
  if(!p)return;
  let best,score=Infinity;
  for(const hit of list){
    const b=hit.box;
    if(!b||!(b.w>0&&b.h>0))continue;
    const c=centerOf(b),dx=Math.abs(p.x-c.x)*ratio,dy=Math.abs(p.y-c.y);
    const distance=Math.hypot(Math.max(0,dx-b.w*ratio/2),Math.max(0,dy-b.h/2));
    const size=Math.max(b.w*ratio,b.h);
    // Room for fingers on a product, little tolerance in a dense logo sheet.
    if(distance>Math.min(.14*Math.min(1,ratio),size*.58))continue;
    const rank=distance*4+Math.hypot(dx,dy)/Math.max(.012,size)*.02+(hit.method==='print'?.006:0);
    if(rank<score){best=hit;score=rank}
  }
  return best;
}
export function groupScene(marks,labels){
  const groups=new Map();
  for(const hit of [...marks,...labels]){
    if(!hit?.box||!hit.brandKey)continue;
    const group=groups.get(hit.brandKey)||{...hit,spots:[]};
    if(!group.spots.some(s=>{
      const a=centerOf(s.box),b=centerOf(hit.box);
      return Math.abs(a.x-b.x)<.35*Math.max(s.box.w,hit.box.w)&&Math.abs(a.y-b.y)<.35*Math.max(s.box.h,hit.box.h);
    }))group.spots.push(hit);
    groups.set(hit.brandKey,group);
  }
  return [...groups.values()];
}

// Keep repeated marks individually selectable. Do not treat a name in a
// different part of the photo as a second vote for this product.
export function sceneRows(groups,others=[],profiles=[]){
  const rows=groups.flatMap(g=>g.spots.map(hit=>({hit,point:centerOf(hit.box)})));
  for(const spot of others||[]){
    const {x,y}=spot;
    if(!spot.brand||![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))continue;
    const side=.12;
    const corner=n=>Math.min(1-side,Math.max(0,n-side/2));
    const hit=candidate({...spot,box:{x:corner(x),y:corner(y),w:side,h:side}},profiles,'ai');
    if(!hit?.brandKey)continue;
    const distance=r=>Math.hypot(x-r.point.x,y-r.point.y);
    const nearest=rows.filter(r=>!r.ai&&r.hit.brandKey===hit.brandKey)
      .sort((a,b)=>distance(a)-distance(b))[0];
    if(nearest&&distance(nearest)<=.18)nearest.ai=spot;
    else rows.push({hit,point:{x,y},ai:spot});
  }
  return rows.sort((a,b)=>a.point.x-b.point.x||a.point.y-b.point.y);
}
