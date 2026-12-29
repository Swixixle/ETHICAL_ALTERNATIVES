import React,{useEffect,useRef,useState} from 'react';
import {selectionPreview,photoPreview,previewPayload} from '../utils/cloudPreview.js';
import './CloudRecognition.css';

const route='/api/v1/scan/recognize';
const requestOptions={credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};

export default function CloudRecognition({img,pin,save,onSpot,onTag,onBrand,onItem,onLocal}){
  const dialog=useRef(null),job=useRef(null);
  const [selection,setSelection]=useState(null);
  const [extra,setExtra]=useState('');
  const [phase,setPhase]=useState('');
  const [note,setNote]=useState('');
  const result=pin.claude;
  useEffect(()=>()=>{job.current?.abort();job.current=null},[]);
  useEffect(()=>{
    if(selection&&!dialog.current?.open)dialog.current?.showModal();
  },[selection]);
  function close(){
    job.current?.abort();job.current=null;
    dialog.current?.close();
    setSelection(null);setExtra('');setPhase('');setNote('');
  }
  async function review(){
    if(job.current)return;
    setNote('');setExtra('');
    try{setSelection(selectionPreview(img.current,pin))}
    catch{setNote('Couldn’t prepare the preview. Try a smaller photo.');return}
    setPhase('checking');
    const task=job.current=new AbortController();
    const timer=setTimeout(()=>task.abort(),8000);
    try{
      const response=await fetch(route,{...requestOptions,signal:task.signal});
      if(!response.ok)throw Error('Offline');
      const {available}=await response.json();
      if(job.current===task)setPhase(available===true?'ready':'offline');
    }catch{if(job.current===task)setPhase('offline')}
    finally{clearTimeout(timer);if(job.current===task)job.current=null}
  }
  function includePhoto(checked){
    setNote('');
    try{setExtra(checked?photoPreview(img.current):'')}
    catch{setExtra('');setNote('Couldn’t prepare the full photo. You can still send just the selection.')}
  }
  async function send(){
    if(phase!=='ready'||job.current||!selection)return;
    const task=job.current=new AbortController();
    const timer=setTimeout(()=>task.abort(),65000);
    setPhase('pending');setNote('');
    try{
      const response=await fetch(route,{...requestOptions,method:'POST',signal:task.signal,
        headers:{'Content-Type':'application/json','X-EthicalAlt-Scan':'1'},
        body:JSON.stringify(previewPayload(selection,extra))});
      if(job.current!==task)return;
      if(!response.ok){
        if(response.status===503){setPhase('offline');return}
        setNote(response.status===429?'The scan limit is reached. Try again later or use the on-device tools.':
          [413,400,415].includes(response.status)?'This image could not be processed. Try a smaller selection.':
          'Claude couldn’t finish this check. You can try again or use the on-device tools.');
        setPhase(response.status===429?'limited':'ready');return;
      }
      const value=await response.json();
      if(job.current!==task||task.signal.aborted)return;
      save({...value,others:extra?value.others:[],scope:extra?'Selection and full photo':selection.label});
      close();
    }catch{
      if(job.current!==task)return;
      setNote('No result arrived. Your local selection is still here.');setPhase('ready');
    }finally{clearTimeout(timer);if(job.current===task)job.current=null}
  }
  const pending=phase==='pending';
  const unavailable=phase==='offline'||phase==='limited';
  return <div className="cloud-check">
    <button type="button" className="lens-btn cloud-open" onClick={review}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
        <path d="M6 18a4.4 4.4 0 0 1-.6-8.7 6.6 6.6 0 0 1 12.9.4A4.2 4.2 0 0 1 18 18M12 13v8m-3-5 3-3 3 3"/>
      </svg>Ask Claude
    </button>
    <small>{result?'Check another view':'Optional cloud check · Preview before sending'}</small>
    {!selection&&note&&<p className="lens-note" role="alert">{note}</p>}
    {result&&<section className="cloud-answer" aria-label="Claude suggestions" aria-live="polite">
      <div className="lens-kicker">Claude · {result.scope}</div>
      <strong>{result.item||'Item unclear'}</strong>
      <p>{result.brand?'Possible brand · '+result.brand:'No clear brand on this item.'}</p>
      {result.evidence&&<p className="lens-note">{result.evidence}</p>}
      <div className="lens-actions">
        {result.brand&&<button className="lens-link" type="button" onClick={()=>onBrand(result.brand)}>Look up {result.brand}</button>}
        {result.item&&<button className="lens-link" type="button" onClick={()=>onItem(result.item)}>Use item description</button>}
      </div>
      {result.tag&&<details><summary>Read tag text</summary>
        <p className="cloud-tag">{result.tag}</p>
        <button className="lens-link" type="button" onClick={()=>onTag(result.tag)}>Use this text</button>
      </details>}
      {result.others?.length>0&&<div className="cloud-others">
        <div className="lens-kicker">Elsewhere in the photo</div>
        {result.others.map((spot,i)=><button key={i} type="button" className="lens-match" onClick={()=>onSpot(spot)}>
          <span><strong>{spot.brand}</strong><small>{[spot.item,spot.evidence].filter(Boolean).join(' · ')}</small></span><b>Inspect →</b>
        </button>)}
      </div>}
      <small>AI suggestions can be wrong. Check the product before confirming a company.</small>
    </section>}
    {selection&&<dialog ref={dialog} className="cloud-prompt" aria-label="Check with Claude" onCancel={e=>{e.preventDefault();close()}}>
      <div className="lens-kicker">Optional cloud check</div>
      <h2>Check with Claude</h2>
      {unavailable?<p>You can check on this device or save the preview to attach in your own Claude chat.</p>:
        <p>If you send the preview{extra?'s':''} below, EthicalAlt shares {extra?'them':'it'} with Anthropic to identify the item, look for a brand and read tag text. Check for personal details first.</p>}
      <div className="cloud-previews">
        <figure><img alt={selection.label+' preview'} src={selection.url}/><figcaption>{selection.label}</figcaption></figure>
        {extra&&<figure><img alt="Full photo preview" src={extra}/><figcaption>Full photo</figcaption></figure>}
      </div>
      {unavailable&&<div className="lens-actions">
        <a className="lens-link" download="ethicalalt-selection.jpg" href={selection.url}>Save {selection.whole?'full photo':'selection'}</a>
        {extra&&<a className="lens-link" download="ethicalalt-scene.jpg" href={extra}>Save full photo</a>}
      </div>}
      {!unavailable&&!selection.whole&&<label className="cloud-consent">
        <input type="checkbox" checked={!!extra} disabled={pending} onChange={e=>includePhoto(e.target.checked)}/>
        <span>Include full photo<small>Also look for other brands in the scene. This shares the background and the point you chose.</small></span>
      </label>}
      <div role="status" className="cloud-notice">
        {phase==='checking'?'Checking availability…':pending?'Waiting for Claude. Closing stops the wait but can’t recall an image already sent.':
          phase==='offline'?'Claude is unavailable. You can still use the scanner on this device.':
          note||'Your choice applies to this check only.'}
      </div>
      <div className="lens-actions">
        <button className="lens-link" type="button" onClick={close}>{pending?'Stop waiting':'Cancel'}</button>
        {phase==='ready'&&<button className="lens-btn gold" type="button" onClick={send}>
          {extra?'Send both images':selection.whole?'Send full photo':'Send selection'}</button>}
        {unavailable&&onLocal&&<button type="button" className="lens-btn" onClick={()=>{close();onLocal()}}>Check on device</button>}
      </div>
    </dialog>}
  </div>;
}
