import {useCatalog,CatalogMessage} from './Catalog.jsx';
import ProductNotice from './ProductNotice.jsx';
import ProductLead from './ProductLead.jsx';
import {labelBrand,shoppingLead} from '../utils/shopping.js';
import {makerFor} from '../utils/companyCheck.js';
import Ownership from './Ownership.jsx';
import Garment from './Garment.jsx';
import VeganScan,{Leaf} from './VeganScan.jsx';
import ScanTestPanel from './ScanTestPanel.jsx';
import {createScanTest} from '../utils/scanTest.js';
import {LensBar} from './LabelCards.jsx';
import {modes} from '../utils/labelLens.js';
import React,{useEffect,useRef,useState} from 'react';
import {sampleScene} from '../utils/scanDemo.js';
import {scannerItem,shortcut} from '../utils/batchMatch.js';
import {findBrands} from '../utils/scanMatch.js';
import {scanSymbols} from '../utils/scanSymbols.js';
import {readNames,cancelRead,tapBox,widerBox,getCrop,sampleColor,classifyItem} from '../utils/scanVision.js';
import ScanAlternatives from './ScanAlternatives.jsx';
import './LabelReader.css';

const full={x:0,y:0,w:1,h:1};
const pct=n=>(n*100)+'%';
const bounds=b=>({left:pct(b.x),top:pct(b.y),width:pct(b.w),height:pct(b.h)});
const between=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});
const examples=['Doritos','Tide','Black Nike hoodie'];
const empty={id:0,text:'',item:'',color:'',hints:[],mode:'',custom:false};
function examplePin(){
 const value=new URLSearchParams(location.hash.slice(1)).get('q');
 const text=examples.find(t=>t.toLowerCase()===value?.toLowerCase())||shortcut(value);
 return text?{...empty,text,custom:true,item:scannerItem(text)}:empty;
}
const clamp=v=>Math.min(1,Math.max(0,v));
function Icon({camera}){
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {camera?<><path d="M3 6h4l2-3h6l2 3h4q1 0 1 2v11q0 1-2 1H4q-2 0-2-1V8q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/></>:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-6 5 7"/></>}
  </svg>;
}
function Picture({photo,img,pins,active,choose,select,fail}){
  const [ratio,setRatio]=useState(0);
  const [drag,setDrag]=useState(null);
  const start=useRef(null);
  const point=e=>{
    const r=e.currentTarget.getBoundingClientRect();
    return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)};
  };
  function down(e){
    if(!ratio||!e.isPrimary||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current={...point(e),id:e.pointerId};
  }
  function move(e){
    if(start.current?.id===e.pointerId)setDrag(between(start.current,point(e)));
  }
  function up(e){
    if(start.current?.id!==e.pointerId)return;
    const a=start.current,b=between(a,point(e)),r=e.currentTarget.getBoundingClientRect();
    setDrag(null);start.current=null;
    if(b.w*r.width>12&&b.h*r.height>12)select(b);
    else select(tapBox(a,ratio),a);
  }
  return <div className="lens-photo" style={{maxWidth:ratio?Math.round(ratio*54)+'svh':undefined}}>
    <img ref={img} draggable={false} src={photo.url} onLoad={e=>{setRatio(e.target.naturalWidth/e.target.naturalHeight);if(!photo.demo&&!active.custom&&!active.box)select(full)}}
      onError={fail} alt={photo.demo?'Sample with a folded sweatshirt on the left, coffee cup below and a tote bag on the right':'Your selected photo'}
      onPointerDown={down} onPointerUp={up} onPointerMove={move} onPointerCancel={()=>{start.current=null;setDrag(null)}}/>
    {active.box&&!drag&&<div className="lens-box" style={bounds(active.box)}/>}
    {drag&&<div className="lens-box draft" style={bounds(drag)}/>}
    {pins.map((p,i)=>p.box&&<button type="button" key={p.id} aria-label={'Show selection '+(i+1)} aria-pressed={active.id===p.id}
      onClick={()=>choose(p.id)} className="lens-pin" style={{left:pct(Math.max(.045,p.box.x)),top:pct(Math.max(.065,p.box.y))}}>{i+1}</button>)}
  </div>;
}
export default function LabelReader({profiles,Report}){
  const policy=useCatalog();
  const [scanTest]=useState(()=>createScanTest());
  useEffect(()=>{
    const url=new URL(location.href);
    if(url.searchParams.get('test')==='1'){
      const pairing=/^#pair=([A-Za-z0-9_-]{43})$/.exec(url.hash);
      if(pairing)url.hash='';
      url.searchParams.delete('test');
      history.replaceState(null,'',url);
      if(pairing)scanTest.pair(pairing[1]);
      scanTest.start();
    }
    const retry=()=>{
      if(scanTest.getSnapshot().delivery==='pending'&&navigator.onLine!==false)void scanTest.flush();
    };
    retry();
    const leave=()=>scanTest.interrupt();
    const visible=()=>{if(document.hidden)leave();else{scanTest.expire();retry()}};
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('online',retry);
    window.addEventListener('pagehide',leave);
    const timer=setInterval(()=>{scanTest.expire();retry()},60000);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('online',retry);
      window.removeEventListener('pagehide',leave);
    };
  },[scanTest]);
  const [lens,setLens]=useState(()=>{
    const mode=new URLSearchParams(location.search).get('mode');
    return Object.hasOwn(modes,mode)?{mode}:null;
  });
  const [liveRequest,requestLive]=useState(0);
  const [clothes,setClothes]=useState(()=>new URLSearchParams(location.search).get('mode')==='clothing');
  const [sample]=useState(()=>({url:sampleScene().toDataURL('image/jpeg',.95),demo:true}));
  const [photo,setPhoto]=useState(sample);
  const [pins,setPins]=useState(()=>[examplePin()]),[selected,choose]=useState(0),[error,setError]=useState('');
  const id=useRef(0),img=useRef(null),camera=useRef(null),gallery=useRef(null),results=useRef(null),panel=useRef(null);
  const active=pins.find(p=>p.id===selected)||pins[0]||empty;
  const mark=(key,patch)=>setPins(list=>list.map(p=>p.id===key?{...p,...(typeof patch==='function'?patch(p):patch)}:p));
  const edit=patch=>mark(active.id,patch);
  useEffect(()=>{
    function showExample(){
      // Hash navigation between curated examples should not reset a personal scan.
      if(photo?.demo&&location.hash.startsWith('#q=')){choose(0);setPins([examplePin()]);setClothes(false)}
    }
    window.addEventListener('hashchange',showExample);
    return ()=>window.removeEventListener('hashchange',showExample);
  },[photo]);
  useEffect(()=>()=>{cancelRead();if(photo&&!photo.demo)URL.revokeObjectURL(photo.url)},[photo]);
  useEffect(()=>{
    if(!selected||!window.matchMedia('(max-width:830px)').matches)return;
    const frame=requestAnimationFrame(()=>{
      if(panel.current?.getBoundingClientRect().top>window.innerHeight*.39)
        panel.current.scrollIntoView({block:'center',behavior:'instant'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[selected]);
  function change(next,msg=''){
    setPins([empty]);choose(0);setPhoto(next);setError(msg);cancelRead();
  }
  function file(e){
    const f=e.target.files?.[0];e.target.value='';
    if(!f)return;
    if(f.size>32*1024*1024){setError('Choose a photo smaller than 32 MB.');return}
    if(/svg|html|pdf/i.test(f.type)||/\.(svgz?|html?|pdf)$/i.test(f.name)){
      setError('Choose a photo such as a JPEG, PNG or WebP.');return;
    }
    change({url:URL.createObjectURL(f),demo:false});
  }
  function lookAtResults(){
    requestAnimationFrame(()=>results.current?.scrollIntoView({block:'start',behavior:'instant'}));
  }
  function select(box,point){
    if(!img.current?.naturalWidth)return;
    const same=pins.find(p=>p.box&&Object.keys(full).every(k=>Math.abs((p.initialBox||p.box)[k]-box[k])<.008));
    if(same&&!same.failed){choose(same.id);return}
    if(pins.length>=12&&!same){setError('Remove a selection to make room for another.');return}
    setError('');
    try{
      const c=getCrop(img.current,box);
      const key=++id.current;
      let marks=scanSymbols(c);
      if(point&&!marks.length){
        const scene=getCrop(img.current,full,480);
        marks=scanSymbols(scene,point);
      }
      const hints=marks.flatMap(h=>{
        const row=profiles.find(p=>p.slug===h.slug);
        return row?[{...h,name:row.name,level:'possible'}]:[];
      });
      const pin={...empty,id:key,box,hints,color:sampleColor(c),busy:true,
        status:'Waiting for the previous selection…',thumb:getCrop(img.current,box,170).toDataURL('image/jpeg',.88)};
      setPins(list=>[...list.filter(p=>p.box&&p.id!==same?.id),pin]);choose(key);
      const source=img.current;
      const wide=point&&!hints.length?widerBox(point,source.naturalWidth/source.naturalHeight):null;
      const expand=wide?()=>{
        const canvas=getCrop(source,wide,1240);
        return {canvas,x:canvas.width*(point.x-wide.x)/wide.w,y:canvas.height*(point.y-wide.y)/wide.h};
      }:null;
      readNames(c,profiles,expand,status=>mark(key,{status}),hints.length>0).then(({text,wide:found})=>{
        const extended=found?{box:wide,initialBox:box,thumb:getCrop(source,wide,170).toDataURL('image/jpeg',.88),color:sampleColor(getCrop(source,wide,150))}:{};
        const readable=labelBrand(text)||findBrands(profiles,text).length||scannerItem(text)||/\b206[- ]?09[- ]?64\d\d\b/.test(text)||/[a-z]{3,}/i.test(text);
        mark(key,p=>({busy:false,...(p.custom?{}:{...extended,text:readable?text:''}),...(p.edited||p.custom?{}:{item:scannerItem(text)})}));
      })
        .catch(()=>mark(key,{busy:false,failed:true}));
    }catch{setError('Unable to read that area. Try a smaller image or type the name.')}
  }
  function remove(){
    if(active.busy&&pins.length===1)cancelRead();
    const rest=pins.filter(p=>p.id!==active.id);
    setPins(rest.length?rest:[empty]);choose(rest.at(-1)?.id||0);setError('');
  }
  async function suggest(){
    if(!active.box||!img.current?.naturalWidth||active.thinking)return;
    edit({thinking:true,styleNote:''});
    let timer;
    try{
      const item=await Promise.race([classifyItem(getCrop(img.current,active.box,550)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error()),35000)})]);
      edit({thinking:false,suggestion:item,styleNote:item?'Possible item. Tap to use it.':'No clear category. Draw a box around the whole item or describe it below.'});
    }catch{edit({thinking:false,styleNote:'Item recognition unavailable. Enter a description below.'})}
    finally{clearTimeout(timer)}
  }
  const hits=findBrands(profiles,active.text,active.custom)
    .filter(hit=>hit.slug!=='unilever'||!/(ben\s*(?:&|and)\s*jerry|^magnum$)/i.test(active.text.trim()));
  if(!active.custom)for(const h of active.hints)if(!hits.some(p=>p.slug===h.slug))hits.push(h);
  const brand=active.brand;
  const textBrand=labelBrand(active.text);
  const logo=!brand&&!textBrand&&!active.custom&&!active.busy&&active.hints.length===1&&hits.length===1?active.hints[0]:null;
  const entry=brand?labelBrand(brand.name):textBrand||labelBrand(logo?.name);
  const maker=makerFor(brand?.name||active.text);
  const matched=entry?.brand||maker?.name||brand?.name||logo?.name;
  const query=active.edited?active.item:scannerItem(active.text);
  const lead=shoppingLead(logo&&query==null?logo.name:active.text,matched,query,policy);
  const item=active.edited?active.item:active.item||lead?.item||'';
  function show(mode,picked=brand){
    edit({mode,brand:picked});lookAtResults();
  }
  const corrected=text=>{
    if(location.hash.startsWith('#q='))history.replaceState(null,'',location.pathname+location.search);
    edit({custom:true,text,brand:null,mode:'',edited:false,item:scannerItem(text)});
  };
  function enterVegan(initialText='',mode='vegan'){
    const requestedAt=performance.now();
    if(initialText)scanTest.newItem();
    cancelRead();
    setLens({mode,start:!initialText,initialText,requestedAt});
  }
  function exitVegan(){
    const url=new URL(location.href);
    if(Object.hasOwn(modes,url.searchParams.get('mode'))){
      url.searchParams.delete('mode');url.searchParams.delete('sample');
      history.replaceState(null,'',url);
    }
    scanTest.newItem();setLens(null);
  }
  return <main className="lens">
    <ScanTestPanel test={scanTest}/>
    {lens&&<VeganScan {...lens} scanTest={scanTest} profiles={profiles} onExit={exitVegan}/>}
    <div hidden={!!lens}>
    <LensBar select={mode=>enterVegan('',mode)}/>
    {clothes&&<div className="lens-actions" style={{marginBottom:20}}>
      <button className="lens-btn" onClick={()=>setClothes(false)}>Scan anything</button>
    </div>}
    <div hidden={!clothes}><Garment scanTest={scanTest} liveRequest={liveRequest} visible={clothes&&!lens} profiles={profiles} Report={Report} onVegan={enterVegan}/></div>
    <div hidden={clothes}>
    <div className="lens-head">
      <div><h1>Who’s behind the label?</h1><p>Tap a brand in a photo or type its name. Check the sources and explore similar products.</p></div>
      <div className="lens-actions lens-capture">
        <button className="lens-btn gold" onClick={()=>{setClothes(true);requestLive(performance.now())}}><Icon camera/>Start live clothing scan</button>
        <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={file} aria-label="Take a photo"/>
        <input hidden type="file" accept="image/*" ref={gallery} onChange={file} aria-label="Choose an image"/>
        <button className="lens-btn" onClick={()=>camera.current.click()}>Take photo</button>
        <button className="lens-btn" onClick={()=>gallery.current.click()}>Choose photo</button>
        <button className="lens-link" onClick={()=>setClothes(true)}>Match clothing</button>
      </div>
    </div>
    {error&&<p role="alert" className="lens-error">{error}</p>}
    <div className={'lens-grid'+(!photo||photo.demo?' lens-demo':'')}>
      <div className="lens-left">
        {photo?<><div className="lens-topline"><span>{photo.demo?'Try the sample':'Your photo'}</span>
          <span>Tap or drag a box</span></div>
          <div className="lens-stage">
            <Picture key={photo.url.slice(0,70)} photo={photo} img={img} pins={pins} active={active} choose={choose} select={select}
              fail={()=>change(null,'This image could not be opened. Try a JPEG or PNG.')}/>
          </div>
          <div className="lens-under">
            <button className="lens-link" onClick={()=>select(full)}>Read whole image</button>
            {photo.demo&&<button className="lens-link" onClick={()=>select(tapBox({x:.262,y:.427},1.5))}>Try sweatshirt</button>}
            <button className="lens-link" onClick={()=>change(null)}>Clear photo</button>
          </div>
          {active.box&&<div className="lens-pins" aria-label="Items in photo">
            {pins.map((p,i)=><button key={p.id} className="lens-btn" aria-pressed={active.id===p.id} onClick={()=>choose(p.id)}>{i+1} · {p.brand?.name||p.item||'Selection'}</button>)}
            <button className="lens-link" onClick={remove}>Remove selected</button>
          </div>}
        </>:<div className="lens-empty"><p>Take or choose a photo, or search by name.</p><button className="lens-btn" onClick={()=>change(sample)}>Try a sample photo</button></div>}
        <p className="lens-note">Your photo stays in this tab. Confirming a company requests its archived report. Clear the photo to start over.</p>
      </div>
      <div className="lens-panel" ref={panel}>
        {(active.box||brand)&&<div className="lens-intro">
          {active.thumb&&<img src={active.thumb} alt="Selected area"/>}
          <div><div className="lens-kicker">{brand?'Selected company':active.box?'Selection '+(pins.indexOf(active)+1):'Black Book · '+profiles.length+' organizations'}</div>
          <h2>{brand?.name||(active.box?'Check the match':'Find a company')}</h2></div>
        </div>}
        {brand?<><p className="lens-note">{brand.reason}. Verify which company made or sold the item.</p>
          <button className="lens-link" onClick={()=>edit({brand:null,mode:''})}>Change company</button>
          {matched&&<Ownership name={matched} archive/>}
          <button className="lens-btn gold wide" onClick={()=>show('report')}>View company report ↓</button>
        </>:<>
          <label className="lens-label" htmlFor="brand-read">{active.box?(active.hints.length&&!active.text?'Logo suggestion · type to correct':'Text from selection · edit to correct'):'Search by brand or item'}</label>
          <input id="brand-read" className="lens-input" onFocus={e=>{if(!active.custom&&active.text)e.currentTarget.select()}} value={active.text.replace(/\s*\n\s*/g,' ')} maxLength={400} autoComplete="off" spellCheck="false"
            onChange={e=>corrected(e.target.value)} placeholder={active.busy?'Reading…':'e.g. Patagonia or Nike'}/>
          <div role="status" className="lens-note">
            {active.busy&&!hits.length?active.status:active.failed&&!active.custom?'Reading interrupted. Tap the area again or type a brand.':
            logo?'Possible logo · '+logo.name+'. Check against the label.':entry?'':maker?'We have sourcing information for this maker.':
            hits.length?'Confirm a company to open its report.':lead?'Possible item match. Check the product details.':
            item?(policy?.items?'No reviewed alternative matched this description.':''):
            active.box||active.text.trim()?(active.box?'No clear match. Draw a box around the full name, type it above or search by style.':'No match in this archive. Try another spelling or search by style.'):(photo&&!photo.demo?'Tap a label or draw a box around it.':'')}
          </div>
          {!active.box&&!active.text&&<div className="lens-examples">
           {examples.map(name=><button key={name} className="lens-link" onClick={()=>corrected(name)}>{name}</button>)}
          </div>}
          {matched&&<Ownership name={matched} archive={!!logo}/>}
          <ProductNotice brand={matched} text={active.text}/>
          <ProductLead lead={lead} brand={matched}/>
          {hits.map(h=><button className="lens-match" key={h.slug} onClick={()=>show('report',h)}>
            <span><strong>{h.name}</strong><small>{h.reason}</small></span><b>{entry?'Archive →':'Confirm →'}</b>
          </button>)}
        </>}
        {brand&&<><ProductNotice brand={matched} text={active.text}/><ProductLead lead={lead} brand={matched}/></>}
        {active.text&&!active.busy&&<button className="lens-link vg-check" onClick={()=>enterVegan(active.text)}><Leaf/>Check this text in Vegan mode</button>}
        {(active.text||brand)&&<CatalogMessage/>}
        <button className="lens-btn wide" onClick={()=>show('alternatives')}>Find similar items ↓</button>

      </div>
    </div>
    {active.mode&&<section className="lens-results" ref={results} aria-label="Selection details">
      <div className="lens-tabs">
        {brand&&[['report','Company report'],['research','Research']].map(([k,v])=><button className="lens-btn" key={k} aria-pressed={active.mode===k} onClick={()=>show(k)}>{v}</button>)}
        <button className="lens-btn" aria-pressed={active.mode==='alternatives'} onClick={()=>show('alternatives')}>Alternatives</button>
        <button className="lens-link" onClick={()=>window.scrollTo(0,0)}>↑ Back to photo</button>
      </div>
      {active.mode==='alternatives'?<>
        {active.box&&<div className="lens-tools">
          <img src={active.thumb} alt="Item crop"/>
          <div><div className="lens-kicker">From this selection</div>
          <div className="lens-actions">
            <button className="lens-btn" disabled={active.thinking} onClick={suggest}>{active.thinking?'Looking at item…':'Suggest item type'}</button>
            {active.color&&<button className="lens-btn" onClick={()=>edit({item:(active.color+' '+item).trim().slice(0,120),color:'',edited:true})}>+ {active.color}</button>}
            {active.suggestion&&<button className="lens-btn gold" onClick={()=>edit({item:active.suggestion,suggestion:'',styleNote:'',edited:true})}>Use {active.suggestion}</button>}
          </div><p className="lens-note" role="status">{active.styleNote||'Optional on-device suggestions work best with a box around the entire item.'}</p></div>
        </div>}
        <ScanAlternatives key={active.id} item={item} onChange={item=>edit({item,edited:true})} brand={matched}/>
      </>:brand?<><p className="notice">Look for “Show evidence” to see what a source supports. Archived AI summaries may contain errors or outdated claims. <a href={'/black-book/'+encodeURIComponent(brand.slug)} target="_blank" rel="noreferrer">Open {brand.name} separately ↗</a></p>
        <Report key={brand.slug} slug={brand.slug} rows={[]} research={active.mode==='research'} embedded/></>:null}
    </section>}
    <details className="lens-help"><summary>What can the scanner recognize?</summary>
      <p>Start with clear printed English names. The scanner also checks for marks used by Target, Microsoft, Nike, Walmart, Starbucks and McDonald’s. Perspective, lighting and stylized lettering can hide a match. These are visual clues. A store sign, logo or seller name may point to a different company from the manufacturer.</p>
      <p>Tap other objects to keep up to 12 selections in this photo. Drag a box for a tighter crop. On a keyboard, use “Read whole image” or type a name. The first scan downloads the reader. No photos are sent to the server.</p>
      <p>Item suggestions cover a limited set of products and can be wrong. Search links use only the description you see. The archive and maker links do not establish current ethical performance.</p>
    </details>
  </div></div></main>;
}



