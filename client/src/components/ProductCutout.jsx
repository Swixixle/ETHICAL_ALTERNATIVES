import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {overlaySubject,renderSubject} from '../utils/subjectRender.js';
import {strokeMask} from '../utils/cutout.js';

export function Outline({mask}){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const overlay=overlaySubject(mask);
    const el=ref.current;
    el.width=overlay.width;el.height=overlay.height;
    el.getContext('2d').drawImage(overlay,0,0);
  },[mask]);
  return <canvas ref={ref} className="lift-outline" aria-hidden="true"/>;
}

function Brush({mask,change,add,size}){
  const drawing=useRef(null),ref=useRef(null);
  const limit=x=>Math.min(1,Math.max(0,x));
  function move(e){
    const el=ref.current, r=el.getBoundingClientRect();
    const path=drawing.current;
    if(path&&path.id!==e.pointerId)return;
    const p={x:limit((e.clientX-r.left)/r.width),y:limit((e.clientY-r.top)/r.height)};
    const ctx=el.getContext('2d');
    if(!path)ctx.clearRect(0,0,el.width,el.height);
    ctx.beginPath();
    ctx.arc(p.x*el.width,p.y*el.height,size*el.width/r.width/2,0,Math.PI*2);
    ctx.lineWidth=2*el.width/r.width;ctx.strokeStyle=add?'#64f5c3':'#ff7c68';
    if(path){
      path.points.push(p);ctx.fillStyle=add?'#43e4ae73':'#ff644e7d';ctx.fill();
    }else ctx.stroke();
  }
  function clear(){
    const el=ref.current;
    drawing.current=null;
    el.getContext('2d').clearRect(0,0,el.width,el.height);
  }
  return <canvas className="lift-brush" ref={ref} width={mask.width} height={mask.height}
    aria-label={add?'Brush to include more of the product':'Brush to remove background'}
    onContextMenu={e=>e.preventDefault()}
    onPointerDown={e=>{
      if(e.button!==0||e.isPrimary===false)return;
      clear();
      e.currentTarget.setPointerCapture(e.pointerId);
      drawing.current={id:e.pointerId,points:[]};
      move(e);
    }}
    onPointerMove={move}
    onPointerUp={e=>{
      if(drawing.current?.id!==e.pointerId)return;
      move(e);
      const path=drawing.current.points;
      const radius=size*mask.width/e.currentTarget.getBoundingClientRect().width/2;
      clear();
      change(strokeMask(mask,path,radius,add));
    }}
    onPointerCancel={clear} onPointerLeave={()=>{if(!drawing.current)clear()}}/>;
}

export function CutoutEditor({mask,source,onCancel,onSave}){
  const [history,setHistory]=useState([mask]);
  const [add,setAdd]=useState(false),[size,setSize]=useState(24);
  const current=history.at(-1);
  const dialog=useRef(null);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className="cut-editor" aria-label="Refine cutout" ref={dialog} onCancel={onCancel}>
    <div className="lens-under"><button type="button" className="lens-link" onClick={onCancel}>Cancel</button>
      <b>Refine cutout</b><button type="button" className="lens-btn gold" onClick={()=>current===mask?onCancel():onSave(current)}>Done</button></div>
    <div className="cut-work" style={{maxWidth:(mask.width/mask.height)*56+'svh'}}>
      <img draggable="false" src={source} alt="Adjust the outline on your original photo"/>
      <Outline mask={current}/>
      <Brush mask={current} size={size} add={add} change={next=>{if(next!==current)setHistory(h=>[...h.slice(-8),next])}}/>
    </div>
    <div className="lens-actions">
      <button type="button" className="lens-btn" aria-pressed={add} onClick={()=>setAdd(true)}>+ Keep</button>
      <button type="button" className="lens-btn" aria-pressed={!add} onClick={()=>setAdd(false)}>− Erase</button>
      <button type="button" className="lens-link" disabled={history.length<2} onClick={()=>setHistory(h=>h.slice(0,-1))}>Undo</button>
    </div>
    <label>Brush size<input type="range" min="5" max="76" value={size} onChange={e=>setSize(Number(e.target.value))}/></label>
  </dialog>;
}

// Prepare the PNG ahead of the user gesture. Mobile share sheets and some
// clipboard implementations require the write to start inside the click.
export function CutoutTools({img,active,refine,close}){
  const [file,setFile]=useState(null),[notice,say]=useState('');
  const preview=useRef(null);
  const mask=active.cutout;
  useEffect(()=>{
    let alive=true,url;
    setFile(null);say('');
    function fail(){if(alive)say('Could not prepare the PNG. Try a smaller image.')}
    try{
      const output=renderSubject(img.current,mask);
      if(!output)throw Error('Empty selection');
      const {canvas}=output;
      canvas.toBlob(blob=>{
        if(!alive)return;
        if(!blob){fail();return}
        url=URL.createObjectURL(blob);
        setFile({blob,url,width:canvas.width,height:canvas.height});
      },'image/png');
    }catch{fail()}
    return ()=>{alive=false;if(url)URL.revokeObjectURL(url)};
  },[img,mask]);
  const name=(active.hints[0]?.name||active.item||'EthicalAlt').replace(/[^a-z0-9_-]+/ig,'-').slice(0,55)+'-cutout.png';
  const shareFile=file&&typeof File==='function'&&navigator.canShare&&new File([file.blob],name,{type:'image/png'});
  const canShare=shareFile&&navigator.canShare({files:[shareFile]});
  async function copy(){
    try{
      await navigator.clipboard.write([new ClipboardItem({'image/png':file.blob})]);
      say('Cutout copied.');
    }catch{say('Copy unavailable. Save the PNG instead.')}
  }
  async function share(){
    try{await navigator.share({files:[shareFile]})}
    catch(e){if(e.name!=='AbortError')say('Sharing unavailable. Save the PNG instead.')}
  }
  return <div className="cut-tools">
    <div className="cut-info">
      <button type="button" className="cut-thumb" aria-label="Preview transparent cutout" onClick={()=>preview.current.showModal()}>
        <img src={active.thumb} alt=""/>
      </button>
      <div><strong>{active.hints[0]?.name||'Product cutout'}{active.item?' · '+active.item:''}</strong>
        <small role="status">{notice||(file?file.width+' × '+file.height+' · Transparent PNG':'Preparing PNG…')}</small></div>
      <button type="button" className="lens-link cut-close" aria-label="Return to whole photo" onClick={close}>×</button>
    </div>
    <div className="lens-actions">
      {file?<a className="lens-btn gold" download={name} href={file.url}>Save PNG</a>:<button type="button" className="lens-btn" disabled>Save PNG</button>}
      {navigator.clipboard?.write&&typeof ClipboardItem!=='undefined'&&<button type="button" className="lens-link" disabled={!file} onClick={copy}>Copy</button>}
      {canShare&&<button type="button" className="lens-link" onClick={share}>Share</button>}
      <button type="button" className="lens-link" onClick={refine}>Refine</button>
    </div>
    <dialog className="cut-editor cut-preview" aria-label="Transparent cutout preview" ref={preview}>
      <div className="lens-under"><strong>Product cutout</strong><button className="lens-link" type="button" onClick={()=>preview.current.close()}>Close</button></div>
      <img alt="Product with the background removed" src={file?.url||active.thumb}/>
    </dialog>
  </div>;
}
