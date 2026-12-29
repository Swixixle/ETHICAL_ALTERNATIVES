import React,{useEffect,useRef,useState} from 'react';

const keep=n=>Math.min(1,Math.max(0,n));
const origin={x:.5,y:.5};

export function Eye({open}){
  return <svg className={'ea-eye'+(open?' is-open':'')} viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="24" cy="24" r="21.8" className="eye-rim"/>
    <g className="eye-lid"><path d="M10 21Q24 37 38 21M12 29l3-3m5 7 1-4m7 4-1-4m9 0-3-3"/></g>
    <g className="eye-iris"><path d="M9 24Q24 5 39 24Q24 43 9 24Z"/><circle cx="24" cy="24" r="5.7" fill="currentColor"/><circle cx="26" cy="22" r="2.2" stroke="none" className="eye-glint"/></g>
  </svg>;
}

// The pointer position always refers to original photo pixels. The badge is
// inset at the edges only for display. A drag repositions the eye, never crops.
export default function PhotoEye({photo,img,active,onReady,onPoint,fail}){
  const [ratio,setRatio]=useState(0);
  const [aim,setAim]=useState(null);
  const down=useRef(null),keyboard=useRef(false);
  const point=e=>{
    const r=e.currentTarget.getBoundingClientRect();
    return {x:keep((e.clientX-r.left)/r.width),y:keep((e.clientY-r.top)/r.height)};
  };
  const pos=aim||active.point||origin;
  const open=!aim&&!!active.point;
  useEffect(()=>{setAim(null)},[active.id]);
  function inspect(p){
    setAim(null);
    onPoint(p);
  }
  function onKey(e){
    const step=e.shiftKey?.01:.045;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(!delta||!ratio)return;
    e.preventDefault();
    keyboard.current=true;
    setAim({x:keep(pos.x+delta[0]),y:keep(pos.y+delta[1])});
  }
  return <button type="button" className="lens-photo eye-stage" style={{maxWidth:ratio?Math.round(ratio*57)+'svh':undefined}}
    aria-label="Inspect a product. Point and click, or move with arrow keys and press Enter." aria-pressed={open}
    onKeyDown={onKey}
    onClick={e=>{if(e.detail===0&&ratio)inspect(pos)}}
    onPointerDown={e=>{
      if(!ratio||e.isPrimary===false||e.button!==0)return;
      keyboard.current=false;
      down.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);setAim(point(e));
    }}
    onPointerMove={e=>{
      if(e.isPrimary===false||!ratio)return;
      if(e.pointerType==='touch'&&down.current!==e.pointerId)return;
      keyboard.current=false;
      const next=point(e);
      if(open&&down.current===null&&Math.hypot(next.x-pos.x,next.y-pos.y)<.008)return;
      setAim(next);
    }}
    onPointerUp={e=>{
      if(down.current!==e.pointerId)return;
      down.current=null;inspect(point(e));
    }}
    onPointerCancel={()=>{down.current=null;setAim(null)}}
    onPointerLeave={()=>{if(down.current===null&&!keyboard.current)setAim(null)}}
    onBlur={()=>{keyboard.current=false;setAim(null)}}>
    <img ref={img} draggable={false} src={photo.url} onLoad={e=>{
      setRatio(e.target.naturalWidth/e.target.naturalHeight);onReady(e.target);
    }} onError={fail} alt={photo.demo?'A folded sweatshirt, canvas bag and tablet with wordless logos':'Your selected photo'}/>
    {ratio>0&&<span className="eye-target" style={{left:'clamp(21px,'+pos.x*100+'%,100% - 21px)',top:'clamp(21px,'+pos.y*100+'%,100% - 21px)'}}>
      <Eye open={open}/>
    </span>}
  </button>;
}
