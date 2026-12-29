import React,{useEffect,useRef,useState} from 'react';

import {Outline} from './ProductCutout.jsx';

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
export default function PhotoEye({photo,img,active,rows=[],highlight=-1,onPick,onReady,onPoint,onLift,lifting,fail}){
  const [ratio,setRatio]=useState(0);
  const [aim,setAim]=useState(null);
  const down=useRef(null),keyboard=useRef(false);
  const [holding,setHolding]=useState(false);
  const liftRef=useRef(onLift);
  liftRef.current=onLift;
  useEffect(()=>()=>{
    clearTimeout(down.current?.timer);
    down.current=null;
  },[]);
  function cancel(){
    clearTimeout(down.current?.timer);
    down.current=null;setHolding(false);setAim(null);
  }
  const point=e=>{
    const r=e.currentTarget.getBoundingClientRect();
    return {x:keep((e.clientX-r.left)/r.width),y:keep((e.clientY-r.top)/r.height)};
  };
  const pos=aim||lifting?.point||active.point||origin;
  const open=!aim&&!!(lifting||active.point);
  const outline=lifting?lifting.quick:active.cutout;
  useEffect(()=>{setAim(null)},[active.id]);
  function inspect(p){
    setAim(null);
    onPoint(p);
  }
  function onKey(e){
    if(e.shiftKey&&e.key==='Enter'&&ratio){
      e.preventDefault();
      if(!e.repeat){setAim(null);onLift(pos)}
      return;
    }
    const step=e.shiftKey?.01:.045;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(!delta||!ratio)return;
    e.preventDefault();
    keyboard.current=true;
    setAim({x:keep(pos.x+delta[0]),y:keep(pos.y+delta[1])});
  }
  return <button type="button" className="lens-photo eye-stage" style={{maxWidth:ratio?Math.round(ratio*57)+'svh':undefined}}
    aria-label="Inspect a product. Point and click, or move with arrow keys and press Enter. Hold or press Shift and Enter for a cutout." aria-pressed={open}
    onKeyDown={onKey} onContextMenu={e=>e.preventDefault()}
    onClick={e=>{if(e.detail===0&&ratio)inspect(pos)}}
    onPointerDown={e=>{
      if(!ratio||e.isPrimary===false||e.button!==0)return;
      keyboard.current=false;
      cancel();
      const row=rows[e.target.dataset?.mark];
      const p=row?.point||point(e);
      e.currentTarget.setPointerCapture(e.pointerId);
      setAim(p);setHolding(true);
      const start=down.current={id:e.pointerId,x:e.clientX,y:e.clientY,row};
      start.timer=setTimeout(()=>{
        if(start!==down.current)return;
        start.lifted=true;
        setHolding(false);setAim(null);liftRef.current(p);
      },440);
    }}
    onPointerMove={e=>{
      if(e.isPrimary===false||!ratio)return;
      const start=down.current;
      if(e.pointerType==='touch'&&start?.id!==e.pointerId)return;
      if(start?.lifted)return;
      if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10){
        clearTimeout(start.timer);start.row=null;setHolding(false);
      }
      keyboard.current=false;
      const next=point(e);
      if(open&&down.current===null&&Math.hypot(next.x-pos.x,next.y-pos.y)<.008)return;
      setAim(next);
    }}
    onPointerUp={e=>{
      if(down.current?.id!==e.pointerId)return;
      const {lifted,row}=down.current;
      cancel();
      if(!lifted)row?onPick(row):inspect(point(e));
    }}
    onPointerCancel={cancel} onLostPointerCapture={e=>{if(down.current?.id===e.pointerId)cancel()}}
    onPointerLeave={()=>{if(down.current===null&&!keyboard.current)setAim(null)}}
    onBlur={()=>{keyboard.current=false;cancel()}}>
    <img ref={img} draggable={false} src={photo.url} onLoad={e=>{
      setRatio(e.target.naturalWidth/e.target.naturalHeight);onReady(e.target);
    }} onError={fail} alt={photo.alt||(photo.demo?'A folded sweatshirt, canvas bag and tablet with wordless logos':'Your selected photo')}/>
    {ratio>0&&!lifting&&rows.slice(0,12).map(({hit},i)=>
      <span key={i} aria-hidden="true" data-mark={i} className={'scene-dot'+(highlight===i?' focused':'')}
        style={{left:'clamp(14px,'+hit.box.x*100+'%,100% - 14px)',top:'clamp(14px,'+hit.box.y*100+'%,100% - 14px)'}}>{i+1}</span>)}
    {outline&&<Outline mask={outline}/>}
    {ratio>0&&<span className={'eye-target'+(holding?' is-holding':'')+(lifting?' is-lifting':'')+(active.cutout&&!aim&&!lifting?' over-subject':'')} style={{left:'clamp(21px,'+pos.x*100+'%,100% - 21px)',top:'clamp(21px,'+pos.y*100+'%,100% - 21px)'}}>
      <Eye open={open}/>
      {(holding||lifting)&&<svg className="hold-ring" viewBox="0 0 48 48" aria-hidden="true"><circle pathLength="100" cx="24" cy="24" r="22"/></svg>}
    </span>}
  </button>;
}
