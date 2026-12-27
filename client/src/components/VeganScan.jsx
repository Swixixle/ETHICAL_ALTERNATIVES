import React,{useEffect,useRef,useState} from 'react';
import {cancelRead,classifyItem,getCrop,readVeganText,sampleColor} from '../utils/scanVision.js';
import {checkLabel,liveLabels,replacementIdea,sampleLabels,shoppingLinks,veganMatches} from '../utils/veganScan.js';
import {veganSources} from '../utils/veganLabel.js';
import {CatalogMessage,ListingEvidence,useCatalog} from './Catalog.jsx';
import Ownership,{checkLink} from './Ownership.jsx';
import './VeganScan.css';

const external={target:'_blank',rel:'noopener noreferrer'};
const directory='https://www.vegansociety.com/resources/lifestyle/shopping/trademark-search';
export function Leaf(){
 return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="M5 17C-1 5 14 7 20 3c1 14-6 19-15 14Zm-2 4 11-11"/>
 </svg>;
}

function Camera({update,finish}){
 const player=useRef(null);
 const [status,say]=useState('Opening camera…');
 useEffect(()=>{
  const video=player.current,next=liveLabels();
  let closed=false,stream,timer,limit,view='',looking=false;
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
  function stop(message){
   if(closed)return;
   closed=true;
   clearTimeout(timer);clearTimeout(limit);
   release();video.srcObject=null;
   cancelRead();
   if(message!==undefined)finish(message);
  }
  const leave=()=>stop('Camera paused. Start again when you’re ready.');
  const hide=()=>{if(document.hidden)leave()};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',leave);
  async function scan(){
   if(closed)return;
   try{
    const text=await readVeganText(video,line=>{if(!closed)say(line)});
    if(closed)return;
    const {result,done}=next(text,view);
    view='';
    if(result)update(result);
    if(done){
     stop('');
     return;
    }
    if(!result?.item&&!result?.panel)void identify();
    say(result?.visual&&!result.panel&&result.analysis.status==='unknown'?'Possible '+result.item+'. Show the material tag.':
      !text?'Move closer and hold the label steady.':result.panel||result.analysis.status!=='unknown'?
      'Hold still for a second reading…':'Show the ingredients or materials on this item.');
    timer=setTimeout(scan,720);
   }catch{stop('Couldn’t read this view. Retry in brighter light, choose a photo or paste the label.')}
  }
  async function open(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
    if(closed){release();return}
    stream.getVideoTracks()[0].onended=leave;
    video.srcObject=stream;
    await video.play();
    if(!closed){
     limit=setTimeout(()=>stop('Camera stopped after a minute. Try a closer photo of the label.'),60000);
     scan();
    }
   }catch(e){
    stop(e.name==='NotAllowedError'?'Camera access is off. Allow camera access or choose a photo.':'Camera unavailable. Choose a photo or paste a label below.');
   }
  }
  video.scrollIntoView({block:'center'});
  open();
  return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);stop()};
 },[]);
 return <div className="vg-camera">
  <div className="vg-view"><video ref={player} autoPlay playsInline muted aria-label="Live vegan label camera"/>
   <button type="button" className="lens-btn" onClick={()=>finish('Camera stopped.')}>Stop camera</button>
  </div>
  <p role="status">{status}</p>
 </div>;
}

function Verdict({result,live}){
 const {analysis:{hits,ambiguous,traces,status,claim},panel}=result;
 const textile=/\b(?:shell|lining|trim|fabric|wool|leather|silk|hoodie|sweater|cotton|polyester|shirt|pants|dress|shoes|boots|socks|jacket)\b/i.test(result.item+' '+result.text);
 const denied=ambiguous.some(a=>a.term==='not vegan');
 const negative=denied&&/\b(?:not (?:suitable for )?vegans?|unsuitable for vegans?|vegan *: *no)\b/i.test(result.text);
 const notes={
  animal:['Likely not vegan',claim?'The vegan claim conflicts with the text below. Check the original label.':'Check the highlighted words against the label.'],
  uncertain:negative?['Label says it isn’t vegan','Check the package for the reason or ask the maker.']:
   ['Needs a closer look',denied?'The label doesn’t make a clear vegan claim.':'Check the source with the maker before relying on this item.'],
  claimed:['Label says vegan','The label makes a vegan claim. Its certification and production process are unverified.'],
  unknown:['Can’t confirm',panel?'No clear animal term in this reading. The list may be incomplete or omit how the item was made.':'Look for a full ingredient list, fiber tag or explicit vegan statement. A name or logo alone can’t confirm this.']
 };
 const [heading,detail]=result.conflict?['Readings differed','Only one view showed the term below. Confirm the wording on the label or scan again.']:notes[status];
 const idea=replacementIdea(result);
 return <div className={'vg-verdict vg-'+(result.conflict?'uncertain':status)} aria-live="polite" aria-atomic="true">
  <div className="lens-kicker">{live?'Reading in progress':'Label check'}{result.item&&(result.visual?' · possible ':' · ')+result.item}</div>
  <h2>{heading}</h2>
  <p>{detail}</p>
  {[...hits,...ambiguous].filter(a=>!negative||a.term!=='not vegan').map(({term,reason},i)=><div className="vg-term" key={i}>
   <strong>{term}</strong><span>{reason}</span>
  </div>)}
  {claim&&<p>Label wording · <strong>{claim}</strong></p>}
  {!!traces.length&&<p className="vg-trace"><strong>Possible traces · {traces.join(', ')}</strong><br/>This warning concerns cross-contact. It doesn’t establish that these are ingredients.</p>}
  {idea&&!result.conflict&&<p>{idea.tip}</p>}
  <small>{textile&&!traces.length?'Tags can omit adhesives, dyes and trims. Check with the maker if you’re unsure.':'A vegan claim doesn’t mean allergy-safe. Check the original packaging.'}</small>
 </div>;
}

function Alternatives({result}){
 const policy=useCatalog();
 const choices=veganMatches(result,policy);
 const query=result.item||(!result.conflict&&replacementIdea(result)?.query);
 const links=shoppingLinks(query);
 return <section className="vg-options" aria-label="Vegan alternatives">
  <div className="lens-topline">Where to look</div>
  {choices.length>0?<><h2>Options labeled vegan</h2>
   {choices.map(({product,proof})=><article key={product.sku_id}>
    <a className="vg-product" {...external} href={product.offer_url||product.product}>{product.maker} · {product.name} ↗</a>
    {product.category==='apparel'&&<small>{product.material_claims.join(' · ')}</small>}
    <p>{proof.claim}</p>
    <div className="vg-links">
     <a {...external} href={proof.source}>{proof.scope==='line'?'Maker’s range':'Product'} claim · {proof.checked} ↗</a>
     <a {...external} href={checkLink([result.brand,product.maker].filter(Boolean).join('\n'))}>{result.brand?'Compare companies':'Check maker'} ↗</a>
    </div>
    <ListingEvidence product={product}/>
   </article>)}
   <small>Check the exact variant and current formula before buying. A maker’s statement can cover a whole range.</small>
  </>:<p>{!result.item?'Include the product name in the frame to look for a closer match.':
    policy?.items?'No current '+result.item+' alternative with a documented vegan claim in this catalog.':''}</p>}
  <CatalogMessage/>
  <div className="vg-links vg-find">
   {links.map(([label,url])=><a className="lens-btn" key={url} {...external} href={url}>{label} ↗</a>)}
   <a {...external} href={directory}>Vegan Trademark directory ↗</a>
  </div>
  {links.length>0&&<small>These searches use “vegan {query}”. Check claims and local stock with the shop.</small>}
  {result.brand&&<Ownership name={result.brand}/>}
 </section>;
}

export default function VeganScan({onExit,start=false,initialText=''}){
 const [live,setLive]=useState(start);
 const [sample]=useState(()=>Object.keys(sampleLabels).find(k=>k.toLowerCase()===new URLSearchParams(location.search).get('sample')));
 const [result,setResult]=useState(()=>initialText?checkLabel(initialText):!start&&sample?checkLabel(sampleLabels[sample]):null);
 const [source,setSource]=useState(initialText?'Selection':!start&&sample?'Sample · '+sample:'');
 const [status,say]=useState(''),[busy,setBusy]=useState(false);
 const upload=useRef(null),ticket=useRef(0),top=useRef(null);
 useEffect(()=>()=>{ticket.current++;cancelRead()},[]);
 useEffect(()=>{
  if(!live&&source&&source!=='Edited label'&&top.current.getBoundingClientRect().top<0)
   top.current.scrollIntoView({block:'start'});
 },[source,live]);
 function clear(){
  ticket.current++;cancelRead();setResult(null);setBusy(false);setSource('');say('');
 }
 function begin(){clear();setLive(true)}
 function finish(message){setLive(false);setSource('Camera');say(message)}
 function show(text,from){
  setResult(text.trim()?checkLabel(text):null);say('');setSource(from);
 }
 async function photo(event){
  const file=event.target.files?.[0];event.target.value='';
  if(!file)return;
  clear();
  if(file.size>32*1024*1024||/svg|html|pdf/i.test(file.type)||/\.(svgz?|html?|pdf)$/i.test(file.name)){
   say('Choose a JPEG, PNG or WebP photo up to 32 MB.');return;
  }
  const id=ticket.current;
  const url=URL.createObjectURL(file);
  const current=()=>ticket.current===id;
  setBusy(true);say('Opening photo…');
  try{
   const image=new Image();image.src=url;
   await image.decode();
   if(!current())return;
   const text=await readVeganText(image,line=>{if(current())say(line)});
   if(!current())return;
   if(text)show(text,'Photo');
   else say('No text found. Try a clear, close photo of the ingredients or fabric tag.');
  }catch{if(current())say('Couldn’t read that image. Choose another photo or paste the label.')}
  finally{URL.revokeObjectURL(url);if(current())setBusy(false)}
 }
 return <section className="vg" aria-label="Vegan mode">
  <div className="vg-nav" ref={top}>
   <span><Leaf/> Vegan mode</span>
   <button type="button" className="lens-link" onClick={onExit}>← Back to scanner</button>
  </div>
  <div className={'vg-grid'+(result&&!live?' vg-finished':'')}>
   <section className="vg-input">
    {!live&&<><h1>Is it vegan?</h1>
     <p>Point at the ingredients or fabric tag. The camera reads the label and stops when it gets a consistent result.</p>
     <div className="lens-actions">
      <button type="button" className="lens-btn vg-start" disabled={busy} onClick={begin}><Leaf/>{result?'Scan next item':'Start live scan'}</button>
      <button type="button" className="lens-btn" disabled={busy} onClick={()=>upload.current.click()}>Choose photo</button>
      <input hidden ref={upload} type="file" aria-label="Choose a label photo" accept="image/*" onChange={photo}/>
      {(result||busy)&&<button type="button" className="lens-link" onClick={clear}>{busy?'Cancel':'Clear'}</button>}
     </div>
     {status&&<p role="status" className="vg-status">{status}</p>}
    </>}
    {live&&<><p>Fill the frame with one label. Hold it steady.</p><Camera update={setResult} finish={finish}/></>}
    {!live&&!busy&&!result&&<div className="vg-examples">
     <div className="lens-kicker">Try a sample label</div>
     <div className="lens-actions">
      {Object.entries(sampleLabels).map(([key,text])=><button type="button" key={key} className="lens-btn" onClick={()=>show(text,'Sample · '+key)}>{key}</button>)}
     </div>
    </div>}
    {!live&&!busy&&<details className="vg-read" open={source.startsWith('Sample')||source==='Edited label'||undefined}>
     <summary>{result?source+' · Check or correct the text':'Paste a label instead'}</summary>
     <textarea maxLength={10000} aria-label="Label text" rows={5} placeholder="Ingredients or materials" spellCheck="false"
       value={result?.text||''} onChange={e=>{const text=e.target.value;setResult(text?{...checkLabel(text),text}:null);setSource('Edited label');say('')}}/>
    </details>}
    <small>English labels · Camera and photo processing stay on this device.</small>
   </section>
   <div className="vg-output">
    {result?<><Verdict result={result} live={live}/>{!live&&<Alternatives result={result}/>}</>:
     <div className="vg-placeholder">
      <div className="lens-kicker">What to show</div>
      <h2>One product at a time</h2>
      <p><b>Food</b> · Ingredients and the “contains” line</p>
      <p><b>Clothing</b> · Shell, lining, filling and trim</p>
      <p><b>Beauty &amp; home</b> · Ingredients or material list</p>
     </div>}
   </div>
  </div>
  <details className="lens-help">
   <summary>How Vegan mode works &amp; sources</summary>
   <p>English text recognition can miss words. We flag common animal sources, identify ingredients with several possible origins and separate trace warnings. A clear scan can still miss glues, processing aids or animal testing. This check cannot verify allergy safety or certify a product.</p>
   <p>Product links require a documented vegan claim plus the regular maker, availability and screening checks. Similarity and ethical performance aren’t guaranteed. External searches may include unreviewed products.</p>
   {veganSources.map(({label,url})=><p key={url}><a {...external} href={url}>{label} ↗</a></p>)}
  </details>
 </section>;
}
