import React,{useEffect,useRef,useState} from 'react';

// No camera permission is requested until the user chooses Take photo.
export default function PhotoCamera({close,captured,native}){
  const dialog=useRef(null),video=useRef(null);
  const [ready,setReady]=useState(false),[status,setStatus]=useState('Opening camera…');
  useEffect(()=>{
    const popup=dialog.current,player=video.current;
    let closed=false,stream;
    const stop=()=>{closed=true;stream?.getTracks().forEach(t=>t.stop());player.srcObject=null};
    const leave=()=>{if(document.hidden){stop();close()}};
    popup.showModal();
    document.addEventListener('visibilitychange',leave);
    async function start(){
      try{
        stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1920}}});
        if(closed){stop();return}
        player.srcObject=stream;await player.play();
        if(closed)return;
        setReady(true);setStatus('Keep the product in focus.');
      }catch{
        if(!closed)setStatus('Camera unavailable. Allow camera access or choose a photo.');
        stop();
      }
    }
    start();
    return ()=>{document.removeEventListener('visibilitychange',leave);stop();popup.close()};
  },[]);
  function snap(){
    const player=video.current;
    if(!player?.videoWidth||!player.videoHeight)return;
    setReady(false);
    const frame=document.createElement('canvas');
    frame.width=player.videoWidth;frame.height=player.videoHeight;
    frame.getContext('2d').drawImage(player,0,0);
    frame.toBlob(blob=>{
      if(!dialog.current?.open)return;
      if(blob)captured(blob);
      else{setStatus('Try the shutter again.');setReady(true)}
    },'image/jpeg',.96);
  }
  return <dialog className="photo-camera" aria-label="Take a product photo" ref={dialog} onCancel={close}>
    <div className="lens-under"><span>Take a photo</span><button className="lens-link" onClick={close}>Cancel</button></div>
    <video muted autoPlay playsInline ref={video} aria-label="Camera preview"/>
    <p role="status" className="lens-note">{status}</p>
    <div className="lens-under"><button className="lens-btn gold" disabled={!ready} onClick={snap}>Capture photo</button>
      <button className="lens-link" onClick={native}>Use device picker</button></div>
  </dialog>;
}
