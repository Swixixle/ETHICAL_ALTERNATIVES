import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {cancelRead,getCrop} from '../utils/scanVision.js';
import {ReplyNotebook} from './MakerReplies.jsx';
import {combinePanels,incompatible,maxPanels,sameSide} from '../utils/scanPanels.js';
import {foodGuide} from '../utils/foodGuide.js';
import {priceCue} from '../utils/foodIdentity.js';
import {recallResults} from '../utils/recallLens.js';
import {wordSources} from '../utils/labelWords.js';
import {Camera,readFrame} from './LiveLabelCamera.jsx';
import {ScanProfile,LabelCard,LensBar} from './LabelCards.jsx';
import {samples,modes,examplesByMode,labelResult,correctLabel,profileOption,readRules} from '../utils/labelLens.js';
import {contextSources} from '../utils/labelContext.js';
import {ingredientSources} from '../utils/labelIngredients.js';
import {materialSources} from '../utils/labelMaterials.js';
import {shoppingLead} from '../utils/shopping.js';
import ProductLead from './ProductLead.jsx';
import {replacementIdea,shoppingLinks,veganMatches} from '../utils/veganScan.js';
import {veganSources} from '../utils/veganLabel.js';
import {CatalogMessage,ListingEvidence,useCatalog} from './Catalog.jsx';
import {checkLink} from './Ownership.jsx';
import './VeganScan.css';

const external={target:'_blank',rel:'noopener noreferrer'};
const directory='https://www.vegansociety.com/resources/lifestyle/shopping/trademark-search';
export function Leaf(){
 return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="M5 17C-1 5 14 7 20 3c1 14-6 19-15 14Zm-2 4 11-11"/>
 </svg>;
}

function Verdict({result}){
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
 const [heading,detail]=result.mixed?['Check the sides','Keep only panels from one product.']:result.boundary?['Check the seam','A warning may continue onto the next side. Include both the warning and the words after it in one view.']:result.conflict?['Readings differed','Only one view showed the term below. Confirm the wording on the label or scan again.']:notes[status];
 const idea=replacementIdea(result);
 const beauty=/\b(?:shampoo|soap|cosmetics?|moisturizer|lipstick|face wash|body wash|deodorant|conditioner|mascara)\b/i.test(result.item);
 return <>
  <h2>{heading}</h2>
  <p>{detail}</p>
  {[...hits,...ambiguous].filter(a=>!negative||a.term!=='not vegan').map(({term,reason},i)=><div className="vg-term" key={i}>
   <strong>{term}</strong><span>{reason}</span>
  </div>)}
  {claim&&<p>Label wording · <strong>{claim}</strong></p>}
  {!!traces.length&&<p className="vg-trace"><strong>Possible traces · {traces.join(', ')}</strong><br/>This warning concerns cross-contact. It doesn’t establish that these are ingredients.</p>}
  {idea&&!result.supplement.length&&!result.menu.length&&!result.conflict&&!result.mixed&&!result.boundary&&<p>{idea.tip}</p>}
  <small>{textile&&!traces.length?'Tags can omit adhesives, dyes and trims. Check with the maker if you’re unsure.':
    beauty&&!traces.length?'A vegan ingredient claim doesn’t establish animal-testing practices.':
    'A scan cannot certify allergy safety or medical suitability. Check the original label.'}</small>
 </>;
}

function Alternatives({result,mode,prefs}){
 const policy=useCatalog();
 if(recallResults(result,policy).matches.length||result.supplement.length||result.menu.length||result.mixed||result.boundary||result.codes.length&&!result.item)return null;
 if(mode==='company'&&!prefs.length){
  const lead=shoppingLead(result.text,result.brand,result.item||undefined,policy);
  return lead?<div className="vg-options"><ProductLead lead={lead} brand={result.brand}/></div>:null;
 }
 const fabric=mode==='materials';
 const candidates=veganMatches(result,policy).filter(({product:p})=>{
  if(fabric&&(p.category!=='apparel'||!p.material_claims.some(t=>/100% (?:organic )?(?:cotton|linen|hemp)/i.test(t))))return false;
  return true;
 });
 const choices=candidates.map(row=>profileOption(row,prefs)).filter(Boolean);
 const query=result.item||(!result.conflict&&replacementIdea(result)?.query);
 const links=shoppingLinks(query);
 if(mode!=='vegan'&&!choices.length&&!links.length)return null;
 const content=<section aria-label="Vegan alternatives">
  <div className="lens-topline">Where to look</div>
  {choices.length>0?<><h2>{fabric?'Plant fiber options':'Options labeled vegan'}</h2>
   {choices.map(({product,proof,note})=><article key={product.sku_id}>
    <a className="vg-product" {...external} href={product.offer_url||product.product}>{product.maker} · {product.name} ↗</a>
    {product.category==='apparel'&&<small>{product.material_claims.join(' · ')}</small>}
    <p>{proof.claim}</p>
    {note&&<p>{note} <a href={product.product} {...external}>Ingredients ↗</a></p>}
    <div className="vg-links">
     <a {...external} href={proof.source}>{proof.scope==='line'?'Maker’s range':'Product'} claim · {proof.checked} ↗</a>
     <a {...external} href={checkLink([result.brand,product.maker].filter(Boolean).join('\n'))}>{result.brand?'Compare companies':'Check maker'} ↗</a>
    </div>
    <ListingEvidence product={product}/>
   </article>)}
   <small>Check the exact variant and current formula before buying. A maker’s statement can cover a whole range.</small>
  </>:<p>{candidates.length?'We couldn’t verify these products against your personal flags, so we left them out.':
    !result.item?'Include the product name in the frame to look for a closer match.':
    policy?.items?'We couldn’t find a close match with a documented vegan claim in the current catalog.':''}</p>}
  <CatalogMessage/>
  <div className="vg-links vg-find">
   {links.map(([label,url])=><a className="lens-btn" key={url} {...external} href={url}>{label} ↗</a>)}
   <a {...external} href={directory}>Vegan Trademark directory ↗</a>
  </div>
  {links.length>0&&<small>These searches use “vegan {query}”. Check claims and local stock with the shop.</small>}
 </section>;
 if(mode==='ingredients'||prefs.some(p=>p!=='strict'))return <details className="vg-options vg-compare" open={choices.some(c=>c.note)||undefined}>
  <summary>{choices.length?'Explore vegan alternatives':'Other places to look'}</summary>
  <p>Recheck the exact product and warnings. External search results haven’t been checked against your preferences.</p>
  {content}
 </details>;
 return <div className="vg-options">{content}</div>;
}

const sources=[...wordSources,...veganSources,...ingredientSources,...materialSources,...contextSources,
 {label:'FDA · animal testing claims',url:'https://www.fda.gov/cosmetics/cosmetics-labeling-claims/cruelty-freenot-tested-animals'},
 {label:'CPSC · public recall data',url:'https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information'}];

export default function VeganScan({onExit,onPhoto,start=false,initialText='',mode:initialMode,profiles,scanTest,requestedAt}){
 const testing=useSyncExternalStore(scanTest.subscribe,()=>scanTest.getSnapshot().active);
 const scanStart=useRef(requestedAt),retaking=useRef(false),stillAttempt=useRef(null);
 const [mode,setMode]=useState(initialMode);
 const [prefs,setPrefs]=useState(readRules);
 const [live,setLive]=useState(start),[kept,keep]=useState(null);
 const pending=useRef(null);
 const [sample]=useState(()=>Object.keys(samples).find(k=>k.toLowerCase()===new URLSearchParams(location.search).get('sample')));
 const [result,setResult]=useState(()=>{
  const text=initialText||(!start&&samples[sample]);
  return text?labelResult(text,profiles):null;
 });
 const [source,setSource]=useState(initialText?'Selection':!start&&sample?'Sample · '+sample:'');
 const [status,say]=useState(''),[busy,setBusy]=useState(false);
 const catalog=useCatalog();
 const [previous,remember]=useState(null);
 const food=!live&&result&&['company','food','ingredients'].includes(mode)?
  foodGuide(result,catalog,{prefs,previous,includeSwap:mode!=='ingredients'}):null;
 const grocery=food&&(mode==='food'||food.likely)?food:null;
 const panels=result?.sides||(result?[result]:[]);
 const addingTo=retaking.current&&kept?combinePanels((kept.sides||[kept]).slice(0,-1)):kept;
 const upload=useRef(null),ticket=useRef(0),top=useRef(null);
 useEffect(()=>()=>{stillAttempt.current?.finish('cancelled');ticket.current++;cancelRead()},[]);
 useEffect(()=>{
  if(source!=='Edited label'&&top.current.getBoundingClientRect().top<0)
   top.current.scrollIntoView({block:'start'});
 },[source,live,mode]);
 function select(next){
  if(live&&next!==mode)setResult(null);
  setMode(next);
  const url=new URL(location.href);
  if(Object.hasOwn(modes,url.searchParams.get('mode'))){
   url.searchParams.set('mode',next);history.replaceState(null,'',url);
  }
 }
 function clear({keepIdle=false}={}){
  stillAttempt.current?.finish('cancelled');stillAttempt.current=null;
  pending.current=null;keep(null);
  ticket.current++;cancelRead({keepIdle});setResult(null);setBusy(false);setSource('');say('');
  const url=new URL(location.href);
  if(url.searchParams.has('sample')){url.searchParams.delete('sample');history.replaceState(null,'',url)}
 }
 function begin(add=false,retry=false){
  scanStart.current=performance.now();retaking.current=retry;
  if(!add&&!retry&&result){
   scanTest.newItem();
   remember(grocery?.price&&!source.startsWith('Sample')?{kind:grocery.info.kind,price:grocery.price}:null);
  }
  const before=add||retry?result:null;
  clear({keepIdle:!!before});keep(before);setLive(true);
 }
 function complete(next,from,before,attempt,original=before){
  keep(null);
  const priceAttempt=attempt&&mode==='food'&&priceCue(next.text);
  if(priceAttempt)attempt.priceTag(false);
  if(sameSide(before,next)){
   attempt?.finish('duplicate');
   setResult(original);setSource('Saved sides');say('This side is already included. Try another angle.');
   return;
  }
  if(before&&incompatible(before,next)){
   attempt?.finish('mismatch');
   setResult(original);setSource('Saved sides');
   say('This looks like a different item. Kept the earlier reading. Use Scan next item for a different product.');
   return;
  }
  const all=before?[...(before.sides||[before]),next]:[next];
  const combined=combinePanels(all);
  if(priceAttempt&&foodGuide(combined,catalog,{includeSwap:false}).price)attempt.priceTag(true);
  setResult(combined);setSource(from);say('');
  attempt?.finish('saved');
 }
 function finish(message,reading,attempt){
  setLive(false);
  if(reading){complete(reading,'Camera',addingTo,attempt,kept);return}
  if(kept||attempt)setResult(kept);
  keep(null);setSource(kept?'Saved sides':'Camera');say(message);
 }
 function removeSide(i){
  retaking.current=false;
  setResult(combinePanels(panels.filter((_,index)=>index!==i)));
  setSource('Saved sides');say('');
 }
 function editSide(i,value){
  const next=panels.map((old,index)=>index===i?correctLabel(old,value,profiles):old);
  setResult(combinePanels(next));setSource('Edited label');say('');
 }
 function choose(add=false){
  pending.current=add?result:null;upload.current.click();
 }
 function show(text,from){
  if(!result){scanTest.newItem();remember(null)}
  const detected=from==='Edited label'&&result?.detectedCode;
  setResult(text.trim()||detected?labelResult(text,profiles,detected||''):null);
  setSource(from);say('');
 }
 async function still(frame,file,attempt){
  if(file)retaking.current=false;
  const original=file?pending.current:kept;
  const before=file?original:addingTo;
  setLive(false);clear({keepIdle:!!original});stillAttempt.current=attempt;
  if(original){setResult(original);setSource('Saved sides')}
  if(file&&(file.size>32*1024*1024||/svg|html|pdf/i.test(file.type)||/\.(svgz?|html?|pdf)$/i.test(file.name))){
   say('Choose a JPEG, PNG or WebP photo up to 32 MB.');return;
  }
  const id=ticket.current,url=file&&URL.createObjectURL(file);
  const current=()=>ticket.current===id;
  setBusy(true);say(file?'Opening photo…':'Reading the still…');
  try{
   if(file){
    const image=new Image();image.src=url;
    await image.decode();
    if(!current())return;
    frame=getCrop(image,{x:0,y:0,w:1,h:1},2560);
   }
   const {text,code,mark}=await readFrame(frame,profiles,line=>{if(current())say(line)},true);
   if(!current())return;
   attempt?.frame(false);
   if(text||mark||code){
    if(file&&!original){scanTest.newItem();remember(null)}
    complete(labelResult(text,profiles,code,mark),file?'Photo':'Still',before,attempt,original);
   }else{
    attempt?.finish('unreadable');
    say('No text or code found. Tilt to reduce glare, move closer and try again.');
   }
  }catch{if(current()){attempt?.finish('error');say('Couldn’t read that image. Choose another photo or paste the label.')}}
  finally{if(url)URL.revokeObjectURL(url);if(current()){stillAttempt.current=null;setBusy(false)}}
 }
 const {title,guide,label}=modes[mode];
 const canAdd=result&&panels.length<maxPanels&&!result.mixed;
 // After a failed addition the saved side is still good. Another Add side
 // retries the missing panel without removing a successful reading.
 const priceRetry=mode==='food'&&grocery?.info?.priceSeen&&!grocery.price&&priceCue(panels.at(-1).text);
 const canRetry=priceRetry||testing&&result&&(source==='Camera'||source==='Still'||source==='Saved sides'&&retaking.current);
 const nextGrocery=!!grocery&&mode!=='ingredients';
 const sideButtons=(canAdd||canRetry||nextGrocery)&&<div className="vg-side-actions">
  {canAdd&&<button type="button" disabled={busy} onClick={()=>begin(true)} className="lens-btn">+ Add side</button>}
  {canRetry&&<button type="button" disabled={busy} onClick={()=>begin(false,true)} className="lens-link" title="Rescan the last side">Retry</button>}
  {canAdd&&!nextGrocery&&<button type="button" disabled={busy} onClick={()=>choose(true)} className="lens-link">Add photo</button>}
 </div>;
 return <section className="vg" aria-label={label+' mode'}>
  <div className="vg-nav" ref={top}>
   <button type="button" className="lens-link" onClick={onExit}>← Back to scanner</button>
   <ScanProfile prefs={prefs} onChange={setPrefs}/>
  </div>
  <LensBar mode={mode} select={select}/>
  {(status&&result)&&<p className="vg-status" role="status">{status}</p>}
  <div className={'vg-grid'+(result&&!live?' vg-finished':'')}>
   <section className="vg-input">
    {!live&&<><h1>{title}</h1>
     <p>{guide} Hold steady for automatic results.</p>
     <div className="lens-actions">
      {!nextGrocery&&<button type="button" className="lens-btn vg-start" disabled={busy} onClick={()=>begin()}>
       {mode==='vegan'&&<Leaf/>}{result?'Scan next item':'Start live scan'}
      </button>}
      {nextGrocery&&canAdd&&<button type="button" disabled={busy} onClick={()=>choose(true)} className="lens-link">Add photo</button>}
      <button type="button" className="lens-btn" disabled={busy} onClick={()=>choose()}>{mode==='company'&&onPhoto?'Inspect a photo':'Choose photo'}</button>
      <input hidden ref={upload} type="file" aria-label="Choose a label photo" accept="image/*"
       onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file&&mode==='company'&&!pending.current&&onPhoto)onPhoto(file);else if(file)still(null,file)}}/>
      {(result||busy)&&<button type="button" className="lens-link" onClick={()=>{
        if(busy&&result){stillAttempt.current?.finish('cancelled');stillAttempt.current=null;ticket.current++;cancelRead();setBusy(false);say('');return}
        scanTest.newItem();remember(null);clear();
       }}>{busy?'Cancel':'Clear'}</button>}
     </div>
     {status&&!result&&<p role="status" className="vg-status">{status}</p>}
    </>}
    {live&&<><p>{retaking.current?'Rescan the last side. Stop to keep the previous reading.':kept?mode==='food'?'Show the shelf price and size, the barcode or another side of this item.':'Another side of the same item. Overlap the last line if it wraps.':guide}</p>
     <Camera addingTo={addingTo} mode={mode} profiles={profiles} update={setResult} finish={finish} onStill={still}
      scanTest={scanTest} requestedAt={scanStart.current} retake={retaking.current}/></>}
    {!live&&!busy&&!result&&<div className="vg-examples">
     <div className="lens-kicker">Try a sample label</div>
     <div className="lens-actions">
      {examplesByMode[mode].map(key=><button type="button" key={key} className="lens-btn" onClick={()=>show(samples[key],'Sample · '+key)}>{key}</button>)}
     </div>
    </div>}
    {!live&&!busy&&<details className="vg-read" open={source==='Edited label'||undefined}>
     <summary>{result?(panels.length>1?panels.length+' sides':source)+' · Check or correct the text':'Paste a label instead'}</summary>
     {panels.length>1?panels.map((part,index)=><div key={index} className="vg-edit-side">
       <div>Side {index+1}<button type="button" className="lens-link" onClick={()=>removeSide(index)}>Remove side</button></div>
       <textarea maxLength={10000} rows={4} aria-label={'Side '+(index+1)+' text'} value={part.text}
        spellCheck="false" onChange={e=>editSide(index,e.target.value)}/>
     </div>):<textarea maxLength={10000} aria-label="Label text" rows={5} placeholder="Ingredients or materials" spellCheck="false"
       value={result?.text||''} onChange={e=>show(e.target.value,'Edited label')}/>}
    </details>}
    <small>On-device reading · English plus selected French and Spanish terms.</small>
   </section>
   <div className="vg-output">
    {result?<><div className="vg-result">
      {!live&&<div className="vg-sides">
       {nextGrocery?<button type="button" className="lens-btn vg-start" disabled={busy} onClick={()=>begin()}>Scan next item</button>:
        <span>{panels.length>1?panels.length+' sides':'One item'}</span>}
       {sideButtons}</div>}
      <LabelCard grocery={grocery} result={result} mode={mode} prefs={prefs} live={live}><Verdict result={result}/></LabelCard></div>
      {!live&&!grocery&&<Alternatives result={result} mode={mode} prefs={prefs}/>}</>:
     <div className="vg-placeholder">
      <div className="lens-kicker">Scan tips</div>
      <h2>One label, five views</h2>
      <p>{mode==='food'?'Check the company, its past records and possible recalls. Scan two similar groceries with prices and sizes to compare unit costs.':'Switch views to check the same label without another photo.'}</p>
      <p>For shiny wrappers or curved bottles, tilt away from glare. Hold a single section flat and tap <b>Snap still</b>.</p>
      <p>For a barcode, include the printed numbers.</p>
     </div>}
   </div>
  </div>
  <ReplyNotebook/>
  <details className="lens-help">
   <summary>How the scanner works &amp; sources</summary>
   <p>The English reader also recognizes a limited set of French and Spanish words. It can miss accents, negations or whole lines. Use Add side for one item only. Check each side against the label, especially where a warning wraps. We flag selected animal sources, ingredients with several possible origins and trace warnings. Labels may omit processing aids, glues or testing. A scan cannot certify a product or verify allergy safety, medication doses or supplement claims.</p>
   <p>Vegan options require a maker claim and current catalog checks. Other restrictions and local inventory are unverified. External searches can include unreviewed products.</p>
   <p>Where supported, your browser reads the barcode image. Printed digits also work. We compare selected US CPSC, FDA and USDA notices locally. FDA coverage includes selected food and cosmetic announcements. Check drug notices manually. Only explicit product identifiers are matched. Public notices and listed codes can be incomplete. Check the source for the exact model, dates, lot and instructions.</p>
   {sources.map(({label,url})=><p key={label}><a {...external} href={url}>{label} ↗</a></p>)}
  </details>
 </section>;
}
