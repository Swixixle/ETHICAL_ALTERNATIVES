import React,{useEffect,useRef,useState} from 'react';
import {Outline} from './ProductCutout.jsx';
import {edgeBrush,fitView,zoomAt} from '../utils/edgeBrush.js';
import './CutoutEditor.css';

const fit={scale:1,x:0,y:0};
const clamp=n=>Math.min(1,Math.max(0,n));
const local=(e,r)=>({x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)});

export default function CutoutEditor({mask,source,onCancel,onSave}){
  const [history,setHistory]=useState({frames:[mask],index:0});
  const [mode,setMode]=useState('Erase'),[size,setSize]=useState(26);
  const [snap,setSnap]=useState(true),[view,setView]=useState(fit);
  const [message,say]=useState('');
  const current=history.frames[history.index];
  const dialog=useRef(null),photo=useRef(null),image=useRef(null);
  const stage=useRef(null),brush=useRef(null),loupe=useRef(null),gesture=useRef(null);
  const keep=mode==='Keep',pan=mode==='Pan';
  const tone=keep?'#59f8ba':'#ff836e';
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  function readImage(){
    const surface=document.createElement('canvas');
    const {width,height}=mask;
    surface.width=width;surface.height=height;
    try{
      const ctx=surface.getContext('2d');
      ctx.drawImage(photo.current,0,0,width,height);
      image.current=ctx.getImageData(0,0,width,height);
    }catch{
      image.current=null;setSnap(false);
      say('Use the manual brush for this photo.');
    }finally{surface.width=surface.height=0}
  }
  function clear(){
    const el=brush.current;
    gesture.current=null;
    el.getContext('2d').clearRect(0,0,el.width,el.height);
    loupe.current.hidden=true;
  }
  function change(next){
    if(next===current){say('No change. Start on the detail or turn off Snap to edges.');return}
    // Store masks only. The original image and the model stay out of history.
    const frames=[...history.frames.slice(0,history.index+1).slice(-12),next];
    setHistory({frames,index:frames.length-1});
  }
  function step(direction){
    clear();say('');
    setHistory(h=>{
      const index=h.index+direction;
      return index<0||index>=h.frames.length?h:{...h,index};
    });
  }
  function zoom(k){
    clear();
    const next=zoomAt(view,k);
    if(next.scale===1&&pan)setMode('Erase');
    setView(next);
  }
  function shortcuts(e){
    if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z')return;
    e.preventDefault();
    step(e.shiftKey?1:-1);
  }
  // Keep a magnified view away from the finger. The center crosshair samples
  // the original photo; color and outline overlays do not affect the brush.
  function magnify(e,p){
    const img=photo.current;
    if(!img.naturalWidth)return;
    const glass=loupe.current,ctx=glass.getContext('2d');
    const bounds=stage.current.getBoundingClientRect();
    glass.hidden=false;
    glass.style.left=e.clientX-bounds.left<bounds.width/2?'auto':'7px';
    glass.style.right=e.clientX-bounds.left<bounds.width/2?'7px':'auto';
    const w=glass.width,c=w/2;
    const scale=2.6*w/(glass.clientWidth||96);
    const r=brush.current.getBoundingClientRect();
    ctx.fillStyle='#151513';ctx.fillRect(0,0,w,w);
    const draw=el=>ctx.drawImage(el,c-p.x*r.width*scale,c-p.y*r.height*scale,r.width*scale,r.height*scale);
    draw(img);
    const outline=brush.current.previousElementSibling;
    if(outline?.width)draw(outline);
    ctx.beginPath();ctx.arc(c,c,size*scale/2,0,Math.PI*2);
    ctx.moveTo(c-11,c);ctx.lineTo(c+11,c);ctx.moveTo(c,c-11);ctx.lineTo(c,c+11);
    ctx.strokeStyle='#16120c';ctx.lineWidth=6;ctx.stroke();
    ctx.strokeStyle=tone;ctx.lineWidth=3;ctx.stroke();
  }
  function move(e){
    const el=brush.current,g=gesture.current;
    if(e.isPrimary===false||g&&g.id!==e.pointerId)return;
    if(pan){
      if(!g)return;
      const r=stage.current.getBoundingClientRect();
      setView(fitView(g.scale,g.x+(e.clientX-g.startX)/r.width,g.y+(e.clientY-g.startY)/r.height));
      return;
    }
    const r=el.getBoundingClientRect(),ctx=el.getContext('2d');
    const p=local(e,r),x=p.x*el.width,y=p.y*el.height;
    const unit=el.width/r.width,radius=size*unit/2;
    if(!g)ctx.clearRect(0,0,el.width,el.height);
    if(g){
      const last=g.points.at(-1);
      if(last&&Math.hypot((p.x-last.x)*el.width,(p.y-last.y)*el.height)<.5)return;
      ctx.beginPath();ctx.moveTo(last?last.x*el.width:x,last?last.y*el.height:y);
      ctx.lineTo(x+.01,y);ctx.lineCap='round';ctx.lineWidth=2*radius;
      ctx.strokeStyle=keep?'#43e4ae5c':'#ff644e5c';ctx.stroke();
      g.points.push(p);
    }else{
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
      ctx.strokeStyle='#171414';ctx.lineWidth=3*unit;ctx.stroke();
      ctx.strokeStyle=tone;ctx.lineWidth=1.7*unit;ctx.stroke();
    }
    magnify(e,p);
  }
  function begin(e){
    if(e.button!==0||e.isPrimary===false)return;
    clear();say('');
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,points:[],...view};
    move(e);
  }
  function finish(e){
    if(gesture.current?.id!==e.pointerId)return;
    if(pan){clear();return}
    move(e);
    const points=gesture.current.points;
    const radius=size*mask.width/e.currentTarget.getBoundingClientRect().width/2;
    clear();
    change(edgeBrush(current,snap?image.current:null,points,radius,keep));
  }
  function cancelStroke(e){
    if(gesture.current?.id===e.pointerId)clear();
  }
  return <dialog className="cut-editor detail-editor" aria-label="Refine cutout" ref={dialog} onCancel={onCancel} onKeyDown={shortcuts}>
    <div className="lens-under detail-head"><button type="button" className="lens-link" onClick={onCancel}>Cancel</button>
      <strong>Refine cutout</strong>
      <button type="button" className="lens-btn gold" onClick={()=>current===mask?onCancel():onSave(current)}>Done</button>
    </div>
    <div className="detail-controls">
      <button type="button" className="lens-link" disabled={!history.index} onClick={()=>step(-1)}>Undo</button>
      <button type="button" className="lens-link" disabled={history.index===history.frames.length-1} onClick={()=>step(1)}>Redo</button>
      <div className="detail-zoom">
        <button type="button" aria-label="Zoom out" disabled={view.scale===1} onClick={()=>zoom(view.scale/2)}>−</button>
        <button type="button" aria-label="Fit photo" title="Fit photo" onClick={()=>zoom(1)}>{Math.round(view.scale*100)}%</button>
        <button type="button" aria-label="Zoom in" disabled={view.scale===8} onClick={()=>zoom(view.scale*2)}>+</button>
      </div>
    </div>
    <div className="cut-work detail-work" ref={stage} style={{'--ratio':mask.width/mask.height}}>
      <div className="detail-plane" style={{transform:'translate('+view.x*100+'%, '+view.y*100+'%) scale('+view.scale+')'}}>
        <img ref={photo} onLoad={readImage} draggable="false" src={source} alt="Adjust the outline on your original photo"/>
        <Outline mask={current}/>
        <canvas ref={brush} className="lift-brush" width={mask.width} height={mask.height}
          aria-label={pan?'Drag to move the photo':keep?'Brush to include more of the product':'Brush to remove background'}
          data-pan={pan} onContextMenu={e=>e.preventDefault()}
          onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
          onPointerCancel={cancelStroke} onLostPointerCapture={cancelStroke}
          onPointerLeave={()=>{if(!gesture.current)clear()}}/>
      </div>
      <canvas className="detail-loupe" width="232" height="232" aria-hidden="true" ref={loupe} hidden/>
    </div>
    <div className="detail-modes" role="group" aria-label="Editing tool">
      {['Keep','Erase','Pan'].map(name=><button key={name} type="button" className="lens-btn"
        disabled={name==='Pan'&&view.scale===1} aria-pressed={mode===name}
        onClick={()=>{clear();say('');setMode(name)}}>{name}</button>)}
    </div>
    <div className="detail-adjust">
      <label>Size<input type="range" aria-label="Brush size" min="4" max="76" disabled={pan} value={size} onChange={e=>setSize(Number(e.target.value))}/></label>
      <button type="button" className="detail-snap" disabled={pan} aria-pressed={snap} onClick={()=>{setSnap(!snap);say('')}}>
        <span aria-hidden="true">{snap?'✓':''}</span>Snap to edges
      </button>
    </div>
    <p role="status">{message||(pan?'Drag the photo, then choose Keep or Erase.':snap?
      'Start on the '+(keep?'detail to keep.':'area to erase.')+' Follow its color with a stroke.':
      'Manual brush · Every pixel under the brush changes.')}</p>
  </dialog>;
}
