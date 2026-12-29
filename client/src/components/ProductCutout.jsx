import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {overlaySubject,renderSubject} from '../utils/subjectRender.js';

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
