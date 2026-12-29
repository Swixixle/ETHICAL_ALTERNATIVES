import {labelBrand} from '../utils/shopping.js';
import React,{useEffect,useRef,useState} from 'react';
import {readNames,cancelRead,garmentFeatures,sampleColor,classifyItem} from '../utils/scanVision.js';
import {visualMatches,readBlend} from '../utils/garments.js';
import {garmentLogo} from '../utils/garmentLogo.js';
import {scanSceneMarks} from '../utils/sceneMarks.js';
import {scanSymbols} from '../utils/scanSymbols.js';
import {findBrands} from '../utils/scanMatch.js';
import {liveEvidence} from '../utils/liveGarment.js';

function snapshot(source,scale=1,limit=1350){
 const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
 const c=document.createElement('canvas');
 const size=Math.min(limit/Math.max(w,h),scale);
 c.width=Math.round(w*size);c.height=Math.round(h*size);
 c.getContext('2d').drawImage(source,w*(1-scale)/2,h*(1-scale)/2,w*scale,h*scale,0,0,c.width,c.height);
 return c;
}
function readBrand(profiles,text,logo){
 const entry=labelBrand(logo||text);
 if(entry)return entry.brand;
 const known=logo||text.match(/\b(adidas|nike|puma|reebok|under armour|new balance|known supply|goex|faherty|fila|the north face|jordan)\b/i)?.[0];
 const match=findBrands(profiles,known||text)[0];
 return match&&(known||match.level!=='possible')?match.name:known?.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())||'';
}
export default function LiveGarment({profiles,initial,onRead,onStop,scanTest,requestedAt}){
 const video=useRef(null),stopCamera=useRef(null),[status,say]=useState('Opening camera…');
 useEffect(()=>{
  const attempt=scanTest?.begin({mode:'clothing',side:1,requestedAt});
  const player=video.current,merge=liveEvidence(initial);
  player.scrollIntoView({block:'center'});
  let closed=false,stream,timer,ocrActive=false,changed=false,complete=false;
  const found={kind:initial.kind,brand:initial.brand,tag:readBlend(initial.tag).blend};
  const release=()=>stream?.getTracks().forEach(t=>t.stop());
  function stop(message,outcome='cancelled'){
   if(closed)return;
   closed=true;clearTimeout(timer);release();player.srcObject=null;
   if(ocrActive)cancelRead();
   if(!complete)attempt?.finish(outcome);
   if(message)onStop(message);
  }
  stopCamera.current=()=>stop('Camera stopped. Your matches are saved in this tab.',changed?'partial':'stopped');
  const hide=()=>{if(document.hidden)stop('Camera paused. Your results are still here.','paused')};
  const leave=()=>stop('Camera stopped.','paused');
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',leave);
  async function tick(){
   if(closed)return;
   if(player.readyState<2){timer=setTimeout(tick,250);return}
   try{
    const c=snapshot(player);
    const marks=[...new Set(scanSceneMarks(snapshot(c,1,640)).map(m=>m.name))];
    const logo=marks.length>1?'':marks[0]||garmentLogo(c)||garmentLogo(snapshot(c,.57))||scanSymbols(c)[0]?.slug.replaceAll('-',' ');
    let text='',visual=[],color='',kind='',issue='';
    if(!logo){
     ocrActive=true;
     try{({text}=await readNames(c,profiles,null,null,false,true))}
     catch{issue='Text reader unavailable. Try another frame.'}
     finally{ocrActive=false}
    }
    if(closed)return;
    const brand=readBrand(profiles,text,logo);
    if(!logo&&!/\d\s*%/.test(text)){
     color=sampleColor(snapshot(c,.4,160))||sampleColor(c);
     visual=await garmentFeatures(c).then(visualMatches).catch(()=>[]);
     if(closed)return;
     if(visual[0]?.similarity>(brand ? .64 : .48))kind=visual[0].kind;
     else if(visual.length){
      const label=await classifyItem(c).catch(()=>'');
      kind=({'t-shirt':'T-shirt',sweatshirt:'Sweatshirt',hoodie:'Hoodie'})[label]||'';
     }else issue='Photo comparison unavailable. Try restarting the camera.';
    }
    if(closed)return;
    const {patch,conflict}=merge({brand,text,visual,color,kind});
    if(Object.keys(patch).length){changed=true;Object.assign(found,patch);onRead(patch)}
    // A clear first sighting needs confirmation before it produces a patch.
    if(!complete)attempt?.frame(!!issue||!!conflict||!(brand||kind||readBlend(text).blend));
    if(found.kind&&found.brand&&found.tag){
     // Stop timing the first complete reading, but keep the continuous camera.
     if(changed&&!complete){complete=true;attempt?.finish('saved')}
     say(conflict||'Garment, brand and fabric found. Matches are below.');
     timer=setTimeout(tick,1400);return;
    }
    const next=!found.kind?'Show the whole garment.':!found.tag?'Move closer to the fabric label.':'Show the logo or brand name.';
    say(conflict||issue||(Object.keys(patch).length?'Got it. '+next:'Hold steady. '+next));
   }catch{
    if(!closed){
     if(!complete)attempt?.frame(true);
     say('Couldn’t read that view. Hold steady in good light.');
    }
   }
   if(!closed)timer=setTimeout(tick,500);
  }
  async function start(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false});
    if(closed){release();return}
    stream.getVideoTracks()[0].onended=()=>stop('Camera stopped.',changed?'partial':'stopped');
    player.srcObject=stream;await player.play();
    if(!closed){attempt?.ready();say('Scanning on this device…');tick()}
   }catch(e){
    const denied=e.name==='NotAllowedError';
    stop(denied?'Camera access is off. Allow it in your browser or upload a photo below.':'Camera unavailable. Close other camera apps or upload a photo below.',denied?'denied':'error');
   }
  }
  start();
  return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);stop()};
 },[]);
 return <div className="live-frame">
  <video ref={video} muted playsInline autoPlay aria-label="Live garment camera"/>
  <button className="lens-btn" onClick={()=>stopCamera.current?.()}>Stop camera</button>
  <p role="status">{status}</p>
 </div>;
}
