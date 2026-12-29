import React,{useEffect,useRef,useState} from 'react';
import {selectionPreview,photoPreview,previewPayload,chatAttachment,handoffQuestion} from '../utils/cloudPreview.js';
import './CloudRecognition.css';

const route='/api/v1/scan/recognize';
const requestOptions={credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};

const choices={
  openai:{name:'ChatGPT',company:'OpenAI',url:'https://chatgpt.com/'},
  claude:{name:'Claude',company:'Anthropic',url:'https://claude.ai/new'},
  gemini:{name:'Gemini',company:'Google',url:'https://gemini.google.com/app'}
};

function ChatTransfer({selection,extra,choice}){
  const [file,setFile]=useState(null),[message,say]=useState('');
  useEffect(()=>{
    let live=true,url;
    Promise.resolve().then(()=>chatAttachment(selection,extra)).then(blob=>{
      if(live){
        url=URL.createObjectURL(blob);
        setFile({blob,url});
      }
    }).catch(()=>{if(live)say('Save the preview and attach it with the question.')});
    return ()=>{live=false;if(url)URL.revokeObjectURL(url)};
  },[selection,extra]);
  async function copy(){
    if(!file)return;
    try{
      await navigator.clipboard.write([new ClipboardItem({'image/png':file.blob})]);
      say('Copied. Paste the image into your chat, then press Send.');
    }catch{say('Clipboard unavailable. Save the image and attach it in your chat.')}
  }
  const canCopy=!!navigator.clipboard?.write&&typeof ClipboardItem!=='undefined';
  return <div className="ask-transfer">
    <p>{canCopy?'Copy':'Save'} the image with its question. Then {canCopy?'paste it into':'attach it in'} {choice.name} or your current chat. Opening a chat shares nothing automatically.</p>
    <details><summary>Question included with the image</summary>
      <p>{handoffQuestion(!!extra,selection.inventory).join(' ')}</p>
    </details>
    <div className="ask-pair">
      {canCopy&&<button type="button" className="lens-btn gold" disabled={!file} onClick={copy}>Copy image + question</button>}
      {!canCopy&&file&&<a className="lens-btn gold" download="product-question.png" href={file.url}>Save image + question</a>}
      <a className="lens-btn" target="_blank" rel="noopener noreferrer" href={choice.url}>Open {choice.name}<span aria-hidden="true">↗</span></a>
    </div>
    {canCopy&&file&&<a className="lens-link" download="product-question.png" href={file.url}>Save image + question</a>}
    {!file&&message&&<div className="lens-actions"><a className="lens-link" download="selection.jpg" href={selection.url}>Save selection</a>
      {extra&&<a className="lens-link" download="scene.jpg" href={extra.url}>Save full photo</a>}</div>}
    {message&&<div role="status" className="cloud-notice">{message}</div>}
  </div>;
}

export default function CloudRecognition({img,pin,save,provider,chooseProvider,onSpot,onTag,onBrand,onItem,onLocal}){
  const dialog=useRef(null),job=useRef(null);
  const [selection,setSelection]=useState(null);
  const [extra,setExtra]=useState('');
  const [phase,setPhase]=useState('');
  const [note,setNote]=useState('');
  const inventory=!!pin.inventory;
  const result=pin.aiResult,choice=choices[provider];
  const [connected,setConnected]=useState({});
  const [personal,setPersonal]=useState(false);
  const [limited,setLimited]=useState({});
  const direct=connected[provider]===true&&!personal&&!limited[provider];
  function changeProvider(next){
    if(phase==='pending'||provider===next)return;
    setExtra('');setNote('');setPersonal(false);chooseProvider(next);
  }
  useEffect(()=>()=>{job.current?.abort();job.current=null},[]);
  useEffect(()=>{
    if(selection&&!dialog.current?.open)dialog.current?.showModal();
  },[selection]);
  function close(){
    job.current?.abort();job.current=null;
    dialog.current?.close();
    setSelection(null);setExtra('');setPhase('');setNote('');setConnected({});setPersonal(false);setLimited({});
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
      const {providers}=await response.json();
      if(job.current===task){
        setConnected(providers||{});setPhase('ready');
      }
    }catch{if(job.current===task){setConnected({});setPhase('ready')}}
    finally{clearTimeout(timer);if(job.current===task)job.current=null}
  }
  function includePhoto(checked){
    setNote('');
    try{setExtra(checked?photoPreview(img.current):'')}
    catch{setExtra('');setNote('Couldn’t prepare the full photo. You can still send just the selection.')}
  }
  async function send(){
    if(!direct||phase!=='ready'||job.current||!selection)return;
    const task=job.current=new AbortController();
    const timer=setTimeout(()=>task.abort(),65000);
    setPhase('pending');setNote('');
    try{
      const response=await fetch(route,{...requestOptions,method:'POST',signal:task.signal,
        headers:{'Content-Type':'application/json','X-EthicalAlt-Scan':'1','X-EthicalAlt-Provider':provider},
        body:JSON.stringify(previewPayload(selection,extra?.url))});
      if(job.current!==task)return;
      if(!response.ok){
        if(response.status===503){setConnected(c=>({...c,[provider]:false}));setPhase('ready');return}
        setNote(response.status===429?'The scan limit is reached. Try again later or use the on-device tools.':
          [413,400,415].includes(response.status)?'This image could not be processed. Try a smaller selection.':
          choice.name+' couldn’t finish this check. Try again or check on device.');
        if(response.status===429)setLimited(c=>({...c,[provider]:true}));
        setPhase('ready');return;
      }
      const value=await response.json();
      if(job.current!==task||task.signal.aborted)return;
      save({...value,provider,others:extra||inventory?value.others:[],scope:extra?'Selection and full photo':selection.label});
      close();
    }catch{
      if(job.current!==task)return;
      setNote('No result arrived. Your local selection is still here.');setPhase('ready');
    }finally{clearTimeout(timer);if(job.current===task)job.current=null}
  }
  const pending=phase==='pending';

  return <div className="cloud-check">
    <button type="button" className="lens-btn cloud-open" onClick={review}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
        <path d="M6 18a4.4 4.4 0 0 1-.6-8.7 6.6 6.6 0 0 1 12.9.4A4.2 4.2 0 0 1 18 18M12 13v8m-3-5 3-3 3 3"/>
      </svg>{inventory?'Ask AI about photo':'Ask AI'}
    </button>
    <small>{inventory?choice.name+' · Preview first':result?'Check another view':choice.name+' · Choose your AI'}</small>
    {!selection&&note&&<p className="lens-note" role="alert">{note}</p>}
    {result&&<section className="cloud-answer" aria-label="AI suggestions" aria-live="polite">
      <div className="lens-kicker">{choices[result.provider].name} · {result.scope}</div>
      <strong>{result.item||'Item unclear'}</strong>
      <p>{result.brand?'Possible brand · '+result.brand:pin.hints?.[0]?.method==='logo'?'AI couldn’t verify the '+pin.hints[0].name+' logo match.':'No clear brand on this item.'}</p>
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
    {selection&&<dialog ref={dialog} className="cloud-prompt" aria-label="Ask AI" onCancel={e=>{e.preventDefault();close()}}>
      <div className="lens-under">
        <h2>{inventory?'Check the whole photo':'Ask AI'}</h2>
        <button type="button" className="lens-link" onClick={close}>{pending?'Stop waiting':'Cancel'}</button>
      </div>
      <div className="ask-providers" role="group" aria-label="AI provider">
        {Object.entries(choices).map(([id,{name}])=><button type="button" key={id} className="lens-btn"
          disabled={pending} aria-pressed={provider===id} onClick={()=>changeProvider(id)}>{name}</button>)}
      </div>
      <div className="cloud-previews">
        <figure><img alt={selection.label+' preview'} src={selection.url}/><figcaption>{selection.label}</figcaption></figure>
        {extra&&<figure><img alt="Full photo preview" src={extra.url}/><figcaption>Full photo</figcaption></figure>}
      </div>
      {!selection.whole&&<label className="cloud-consent">
        <input type="checkbox" checked={!!extra} disabled={pending||phase==='checking'} onChange={e=>includePhoto(e.target.checked)}/>
        <span>Include full photo<small>Look for other brands separately. This includes the background{direct?' and your tap location':''}.</small></span>
      </label>}
      {phase==='checking'?<div role="status" className="cloud-notice">Checking options…</div>:direct?<div className="ask-direct">
        <p>Send {extra?'both previews':'this preview'} through EthicalAlt to {choice.company} {inventory?'to find brands on each visible product.':'to identify the product, check the brand and read tag text.'} {selection.detail&&'Includes a logo close-up from this selection. '}Check for personal details first.</p>
        <div className="lens-actions">
          <button type="button" className="lens-btn gold" disabled={pending} onClick={send}>
            {pending?'Checking…':extra?'Send both images':selection.whole?'Send full photo':'Send selection'}
          </button>
          {!pending&&<button className="lens-link" type="button" onClick={()=>{setExtra('');setNote('');setPersonal(true)}}>Use my own chat</button>}
        </div>
      </div>:<>
        <ChatTransfer key={provider+Boolean(extra)} selection={selection} extra={extra} choice={choice}/>
        {personal&&<button className="lens-link" type="button" onClick={()=>{setExtra('');setPersonal(false)}}>Check inside EthicalAlt</button>}
        {!personal&&<small>Direct replies from {choice.name} are {limited[provider]?'temporarily unavailable':'not connected'}.</small>}
      </>}
      {(note||pending)&&<div role="status" className="cloud-notice">{pending?'Waiting for '+choice.name+'. Closing can’t recall an image already sent.':note}</div>}
      {!pending&&onLocal&&<button type="button" className="lens-link" onClick={()=>{close();onLocal()}}>Check on device</button>}
    </dialog>}
  </div>;
}
