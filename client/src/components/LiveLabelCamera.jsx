import React,{useEffect,useRef,useState} from 'react';
import {cancelRead,classifyItem,getCrop,readVeganText,sampleColor} from '../utils/scanVision.js';
import {scanSceneMarks} from '../utils/sceneMarks.js';
import {scanSymbols} from '../utils/scanSymbols.js';
import {garmentLogo} from '../utils/garmentLogo.js';
import {sameSide} from '../utils/scanPanels.js';
import {liveLens,modes} from '../utils/labelLens.js';
import {priceCue} from '../utils/foodIdentity.js';

const whole={x:0,y:0,w:1,h:1};
let barcodeReader;
async function barcode(frame){
 if(!window.BarcodeDetector)return '';
 try{
  barcodeReader??=window.BarcodeDetector.getSupportedFormats().then(supported=>{
   const formats=['upc_a','ean_13'].filter(f=>supported.includes(f));
   return formats.length?new window.BarcodeDetector({formats}):null;
  });
  const reader=await barcodeReader;
  if(!reader)return '';
  const codes=await reader.detect(frame);
  return codes.length===1?codes[0].rawValue:'';
 }catch{return ''}
}

export async function readFrame(frame,profiles,notify,lookForMark){
 let limit;
 const detected=Promise.race([barcode(frame),new Promise(resolve=>{limit=setTimeout(()=>resolve(''),650)})]);
 try{
  const marks=lookForMark?[...new Set(scanSceneMarks(frame).map(m=>m.name))]:[];
  let mark=marks.length===1?marks[0]:'';
  if(lookForMark&&!marks.length){
   const slug=scanSymbols(frame)[0]?.slug;
   mark=profiles.find(p=>p.slug===slug)?.name||garmentLogo(frame)||'';
  }
  let text='';
  try{text=await readVeganText(frame,notify)}
  catch(error){if(!mark&&!await detected)throw error}
  return {text,code:await detected,mark};
 }finally{clearTimeout(limit)}
}

export function Camera({update,finish,mode,profiles,onStill,addingTo,scanTest,requestedAt,retake}){
 const player=useRef(null),current=useRef(mode),capture=useRef(null),halt=useRef(null),timing=useRef(null);
 const [ready,enable]=useState(false);
 current.current=mode;
 const [status,say]=useState('Opening camera…');
 useEffect(()=>{timing.current?.mode(mode)},[mode]);
 useEffect(()=>{
  const attempt=timing.current=scanTest?.begin({mode,side:addingTo?(addingTo.sides?.length||1)+1:1,
   add:!!addingTo,retry:retake,requestedAt});
  const video=player.current,next=liveLens(profiles,!!addingTo,addingTo);
  let closed=false,stream,timer,limit,view='',looking=false,reads=0;
  async function identify(){
   if(looking||!video.videoWidth||!video.videoHeight)return;
   looking=true;
   try{
    const frame=getCrop(video,{x:0,y:0,w:1,h:1},512);
    const item=await classifyItem(frame);
    if(!closed&&item&&item!=='coffee')view=[sampleColor(frame),item].filter(Boolean).join(' ');
   }catch{/* Visual hints are optional. Label reading works without them. */}
   finally{looking=false}
  }
  function release(){stream?.getTracks().forEach(track=>track.stop())}
  function stop(message,{reading,frame,outcome='cancelled'}={}){
   if(closed)return;
   closed=true;
   clearTimeout(timer);clearTimeout(limit);
   release();video.srcObject=null;
   cancelRead({keepIdle:!!(reading||frame)});
   if(frame)onStill(frame,null,attempt);
   else{
    if(!reading)attempt?.finish(outcome);
    if(message!==undefined)finish(message,reading,attempt);
   }
  }
  halt.current=()=>stop('Camera stopped.',{outcome:'stopped'});
  capture.current=()=>{
   if(closed||video.readyState<2)return;
   // Freeze the actual frame at tap time, before stopping the tracks or
   // cancelling the lower-resolution read that might still be running.
   attempt?.snap();
   try{stop('',{frame:getCrop(video,whole,2560)})}
   catch{stop('Couldn’t capture that frame. Please try again.',{outcome:'error'})}
  };
  const leave=()=>stop('Camera paused. Start again when you’re ready.',{outcome:'paused'});
  const hide=()=>{if(document.hidden)leave()};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',leave);
  async function scan(){
   if(closed)return;
   try{
    if(video.readyState<2){timer=setTimeout(scan,220);return}
    const frame=getCrop(video,whole,1440);
    const {text,code,mark}=await readFrame(frame,profiles,line=>{if(!closed)say(line)},['company','food'].includes(current.current));
    if(closed)return;
    const price=current.current==='food'&&priceCue(text);
    if(price)attempt?.priceTag(false);
    const {result,done,retry}=next(text,current.current,view,code,mark);
    view='';
    const duplicate=sameSide(addingTo,result);
    attempt?.frame(duplicate||retry);
    if(duplicate){
     say('Already read this side. Turn the item and hold the next panel steady.');
     timer=setTimeout(scan,720);return;
    }
    if(result)update(result);
    if(done){
     stop('',{reading:result});
     return;
    }
    if(!result?.item&&!result?.panel&&['vegan','materials'].includes(current.current))void identify();
    reads++;
    say(price&&retry?'Tilt away from glare. Show one tag with the full price and matching size, or tap Snap still.':
      reads%4===0?'Glare or curved label? Tilt it slightly and tap Snap still.':
      price?'Hold steady to confirm the price…':
      result?.visual&&!result.panel?'Possible '+result.item+'. Show the material tag.':
      !text&&!mark&&!code?'Move closer and hold the label steady.':result?.panel||mark||code?
      'Hold still for a second reading…':modes[current.current].guide);
    timer=setTimeout(scan,720);
   }catch{stop('Couldn’t read this view. Retry in brighter light, choose a photo or paste the label.',{outcome:'error'})}
  }
  async function open(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
    if(closed){release();return}
    stream.getVideoTracks()[0].onended=leave;
    video.srcObject=stream;
    await video.play();
    if(!closed){
     attempt?.ready();enable(true);
     limit=setTimeout(()=>stop('Camera stopped after a minute. Try a closer photo of the label.',{outcome:'timeout'}),60000);
     scan();
    }
   }catch(e){
    stop(e.name==='NotAllowedError'?'Camera access is off. Allow camera access or choose a photo.':'Camera unavailable. Choose a photo or paste a label below.',{outcome:e.name==='NotAllowedError'?'denied':'error'});
   }
  }
  if(video.getBoundingClientRect().top<0)video.scrollIntoView({block:'center'});
  open();
  return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);stop()};
 },[]);
 return <div className="vg-camera">
  <div className="vg-view"><video ref={player} autoPlay playsInline muted aria-label="Live label camera"/>
   <div aria-hidden="true" className="vg-guide"><i/><i/><i/><i/></div>
  </div>
  <div className="vg-shutter">
   <button type="button" className="lens-btn vg-start" disabled={!ready} onClick={()=>capture.current?.()}><span aria-hidden="true"/>Snap still</button>
   <button type="button" className="lens-link" onClick={()=>halt.current?.()}>Stop camera</button>
  </div>
  <p role="status">{status}</p>
 </div>;
}
