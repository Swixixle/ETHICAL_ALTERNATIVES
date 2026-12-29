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
import morning from '../assets/morning.webp';
import SceneTour from './SceneTour.jsx';
import {sceneRows} from '../utils/sceneResults.js';
import {sampleScene} from '../utils/scanDemo.js';
import {scannerItem,shortcut} from '../utils/batchMatch.js';
import {findBrands} from '../utils/scanMatch.js';
import CloudRecognition from './CloudRecognition.jsx';
import CutoutEditor from './CutoutEditor.jsx';
import {CutoutTools} from './ProductCutout.jsx';
import {findObjects,productSeeds,sameProduct,itemForMask} from '../utils/productFinder.js';
import {isolate,liftFrame,bounds} from '../utils/productLift.js';
import {renderSubject,maskContains} from '../utils/subjectRender.js';
import {subjectHits,belongsToSubject} from '../utils/cutout.js';
import PhotoCamera from './PhotoCamera.jsx';
import PhotoEye,{Eye} from './PhotoEye.jsx';
import {scanSymbols} from '../utils/scanSymbols.js';
import {scanSceneMarks} from '../utils/sceneMarks.js';
import {atPoint,candidate,centerOf,fullFrame,groupScene,locateMark,productArea} from '../utils/sceneResults.js';
import {semanticAvailable,semanticBrands} from '../utils/semanticVision.js';
import {readNames,readSceneText,cancelRead,tapBox,widerBox,getCrop,sampleColor,classifyItem} from '../utils/scanVision.js';
import ScanAlternatives from './ScanAlternatives.jsx';
import './LabelReader.css';

const blankScene={logos:[],labels:[],busy:false,status:''};
const examples=['Doritos','Tide','Black Nike hoodie'];
const empty={id:0,text:'',item:'',color:'',hints:[],mode:'',custom:false};
function examplePin(){
 const value=new URLSearchParams(location.hash.slice(1)).get('q');
 const text=examples.find(t=>t.toLowerCase()===value?.toLowerCase())||shortcut(value);
 return text?{...empty,text,custom:true,item:scannerItem(text)}:empty;
}
function Icon({camera}){
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {camera?<><path d="M3 6h4l2-3h6l2 3h4q1 0 1 2v11q0 1-2 1H4q-2 0-2-1V8q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/></>:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-6 5 7"/></>}
  </svg>;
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
  const [sample]=useState(()=>({url:morning,demo:true,alt:'A folded hoodie, tablet, paper cup and canvas tote with wordless logos'}));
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
  const [taking,setTaking]=useState(false);
  const generation=useRef(0);
  const [scene,setScene]=useState(blankScene);
  const [inventory,setInventory]=useState(null),[highlight,setHighlight]=useState(-1);
  const [provider,setProvider]=useState('openai');
  const [semantic,setSemantic]=useState(false);
  const deep=useRef(null);
  const groups=groupScene(scene.logos,scene.labels);
  const rows=sceneRows(groups,inventory?.others,profiles);
  useEffect(()=>{
    let mounted=true;
    semanticAvailable().then(ok=>{if(mounted)setSemantic(ok)}).catch(()=>{});
    return ()=>{mounted=false;deep.current?.abort()};
  },[]);
  useEffect(()=>()=>{cancelRead();if(photo&&!photo.demo)URL.revokeObjectURL(photo.url)},[photo]);
  const [lifting,setLifting]=useState(null),[refining,setRefining]=useState(false);
  const [finding,setFinding]=useState(''),[foundNote,setFoundNote]=useState('');
  const liftJob=useRef(null),detected=useRef([]),currentScene=useRef(scene);
  currentScene.current=scene;
  useEffect(()=>()=>liftJob.current?.abort(),[]);
  function cancelLift(){
    liftJob.current?.abort();liftJob.current=null;setLifting(null);setFinding('');
  }
  function wholePhoto(){
    cancelLift();setRefining(false);setHighlight(-1);
    setPins(list=>[empty,...list.filter(p=>p.box)]);choose(0);
  }
  async function lift(point,{onMiss}={}){
    const source=img.current;
    if(!source?.naturalWidth)return;
    cancelLift();setFoundNote('');setError('');
    const job=liftJob.current=new AbortController();
    const pending=()=>!job.signal.aborted&&img.current===source;
    let quick;
    const onProgress=status=>{if(pending())setLifting({point,status,quick})};
    onProgress('Finding product edges…');
    try{
      const frame=liftFrame(source);
      const object=detected.current.find(o=>Math.abs(o.point.x-point.x)<.41*o.box.w&&Math.abs(o.point.y-point.y)<.41*o.box.h);
      let result=await isolate(source,frame,point,{signal:job.signal,box:object?.box,onProgress,
        onQuick:mask=>{quick=mask;onProgress('Refining the outline…')}});
      if(!pending())return;
      // A previous automatic scan must not make a direct hold less accurate.
      if(!result&&object){
        result=await isolate(source,frame,point,{signal:job.signal,onProgress});
        if(!pending())return;
      }
      if(!result)throw Error('No subject');
      finishLift(point,result.mask,null,result.basic);
    }catch{
      if(pending()){
        if(onMiss)onMiss();
        else setError('Couldn’t separate that item. Hold on a solid part of the product or try a closer photo.');
      }
    }finally{if(liftJob.current===job)cancelLift()}
  }
  async function findProducts(){
    const source=img.current;
    if(!source?.naturalWidth)return;
    cancelLift();setError('');setFoundNote('');
    const job=liftJob.current=new AbortController();
    const signal=job.signal;
    const pending=()=>!signal.aborted&&img.current===source;
    const pause=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    setFinding('Looking across the photo…');
    try{
      const frame=liftFrame(source);
      let objects=[];
      try{objects=await findObjects(frame.view,signal)}catch{if(!pending())return}
      if(!pending())return;
      detected.current=objects;
      const marks=groupScene(currentScene.current.logos,currentScene.current.labels).flatMap(g=>g.spots);
      const seeds=productSeeds(objects,marks);
      // Some products have neither a familiar logo nor a detector label.
      // Probe the center and the thirds, keeping only stable foregrounds.
      if(!seeds.length){
        for(const [x,y] of [[.5,.5],[.25,.34],[.75,.34],[.25,.67],[.75,.67]])
          seeds.push({point:{x,y},probe:true});
      }
      const existing=pins.filter(p=>p.cutout);
      const seen=[],found=[];
      for(const [i,seed] of seeds.entries()){
        if(!pending()||found.length>=8)break;
        const {box,mark:logo}=seed;
        let point=seed.point;
        if(seen.some(m=>maskContains(m,point)&&(!logo||belongsToSubject(m,logo.box))))continue;
        setFinding('Separating products · '+(i+1)+' of '+seeds.length);
        await pause();
        if(!pending())return;
        let result=await isolate(source,frame,point,{signal,box});
        if(!pending())return;
        // A nearby object can surround a visible logo without owning it.
        // Retry at the mark without constraining it to the detector's box.
        if(box&&logo&&(!result||!belongsToSubject(result.mask,logo.box))){
          point=centerOf(logo.box);
          result=await isolate(source,frame,point,{signal});
          if(!pending())return;
        }
        if(!result)continue;
        const {mask,basic}=result;
        if(logo&&!belongsToSubject(mask,logo.box))continue;
        const b=bounds(mask);
        if(!b||b.area<(seed.probe ? .025 : .002)||b.area>(seed.probe ? .70 : .91))continue;
        if(seed.probe&&(!maskContains(mask,point)||basic))continue;
        if(seen.some(m=>sameProduct(m,mask)))continue;
        seen.push(mask);
        const prior=existing.find(p=>sameProduct(p.cutout,mask));
        if(prior){
          found.push(prior.id);
          if(found.length===1)choose(prior.id);
        }else{
          const key=finishLift(point,mask,null,basic,found.length===0);
          if(key)found.push(key);
        }
      }
      if(pending())setFoundNote(found.length?'':'No clear product outlines. Hold the eye on an item to select it.');
    }catch{
      if(pending())setFoundNote('Scan interrupted. Hold a product to select it individually.');
    }finally{if(liftJob.current===job)cancelLift()}
  }
  function finishLift(point,mask,replacing=null,basic=false,activate=true){
    const source=img.current;
    if(!source?.naturalWidth)return;
    const output=renderSubject(source,mask,{maxSize:1152,background:'#fff',padding:.035});
    const thumb=renderSubject(source,mask,{maxSize:240});
    if(!output||!thumb){setError('The cutout is empty. Keep more of the product.');return}
    setRefining(false);
    const {canvas,box}=output;
    const key=++id.current;
    // Use the visible part of the object, including any manual corrections,
    // for the second pass. Never inherit all brands from the enclosing rectangle.
    const known=[...currentScene.current.logos,...currentScene.current.labels];
    const hints=subjectHits(mask,point,known,scanSceneMarks(canvas),box,profiles);
    const category=itemForMask(detected.current,mask);
    const pin={...empty,id:key,point,box,cutout:mask,basic,hints,item:category,category,thumb:thumb.canvas.toDataURL('image/png'),
      busy:!hints.length,status:'Checking this product…',text:hints[0]?.text||''};
    // Promote the point selection to a cutout and keep separate products
    // distinct even when both carry the same logo.
    setPins(list=>[...list.filter(p=>p.box&&p.id!==replacing&&(
      p.custom||p.tag||p.brand||p.edited||!p.point||
      (p.cutout?!sameProduct(p.cutout,mask):!hints.includes(p.hints[0])&&Math.hypot(p.point.x-point.x,p.point.y-point.y)>.006)
    )).slice(-11),pin]);
    if(activate)choose(key);
    const itemView=renderSubject(source,mask,{maxSize:550,padding:.07,background:'#ecebe8'}).canvas;
    if(!category)classifyItem(itemView).then(item=>{
      if(item)mark(key,p=>p.edited||p.custom||p.deepCategory?{}:{item,category:item});
    }).catch(()=>{});
    if(hints.length)return key;
    readSceneText(canvas,profiles,status=>mark(key,{status})).then(({hits,text})=>{
      const selected=subjectHits(mask,point,[],hits,box,profiles,'print');
      const value=selected[0]?.text||(/\b[a-z]{3,}\b|\d{5,}/i.test(text)?text.slice(0,400):'');
      mark(key,p=>({busy:false,...(p.custom?{}:{text:value,hints:selected})}));
    }).catch(()=>mark(key,{busy:false,failed:true}));
    return key;
  }
  function logoView(subject,logo){
    // Sample only the lifted pixels. A second package may sit right next to
    // this logo or show through the handles of a bag.
    const {canvas,box}=subject;
    const r=productArea(logo,img.current.naturalWidth/img.current.naturalHeight,.26);
    const w=canvas.width*r.w/box.w,h=canvas.height*r.h/box.h;
    const detail=document.createElement('canvas');
    const scale=Math.min(1,512/Math.max(w,h));
    detail.width=Math.max(1,Math.round(w*scale));
    detail.height=Math.max(1,Math.round(h*scale));
    const ctx=detail.getContext('2d');
    ctx.drawImage(canvas,(r.x-box.x)*canvas.width/box.w,(r.y-box.y)*canvas.height/box.h,
      w,h,0,0,detail.width,detail.height);
    return detail;
  }
  function change(next,msg=''){
    cancelLift();setRefining(false);
    generation.current++;detected.current=[];setFoundNote('');
    deep.current?.abort();cancelRead();
    setPins([empty]);choose(0);setScene(blankScene);setInventory(null);setHighlight(-1);setPhoto(next);setError(msg);
  }
  function file(e){
    const f=e.target.files?.[0];e.target.value='';
    if(f)loadPhoto(f);
  }
  function loadPhoto(f){
    setTaking(false);
    if(f.size>32*1024*1024){setError('Choose a photo smaller than 32 MB.');return}
    if(/svg|html|pdf/i.test(f.type)||/\.(svgz?|html?|pdf)$/i.test(f.name)){
      setError('Choose a photo such as a JPEG, PNG or WebP.');return;
    }
    change({url:URL.createObjectURL(f),demo:false});
  }
  function lookAtResults(){
    requestAnimationFrame(()=>results.current?.scrollIntoView({block:'start',behavior:'instant'}));
  }
  function analyze(source){
    if(!source?.naturalWidth)return;
    const ticket=++generation.current;
    const current=()=>generation.current===ticket&&img.current===source;
    const update=patch=>{if(current())setScene(s=>({...s,...patch}))};
    update({...blankScene,busy:true,status:'Checking logos…'});
    requestAnimationFrame(()=>{
      if(!current())return;
      try{
        const picture=getCrop(source,fullFrame,1520);
        const logos=scanSceneMarks(picture).map(hit=>candidate(hit,profiles)).filter(Boolean);
        update({logos,status:'Reading printed names…'});
        readSceneText(picture,profiles,status=>update({status})).then(({hits})=>{
          update({busy:false,status:'',labels:hits.map(h=>candidate(h,profiles,'print')).filter(Boolean)});
        }).catch(()=>update({busy:false,status:'Text reading unavailable. You can still check logos.'}));
      }catch{update({busy:false,status:'Could not scan the whole image. Try a close-up.'})}
    });
  }
  function pickRow({point,hit}){
    setHighlight(-1);
    select(point,hit,hit.method==='ai');
    if(window.matchMedia?.('(max-width:830px)').matches)img.current?.scrollIntoView?.({block:'center'});
  }
  function select(point,hit,readOnly=false){
    cancelLift();setFoundNote('');
    const source=img.current;
    if(!source?.naturalWidth)return;
    setError('');
    const prior=pins.find(p=>p.cutout&&maskContains(p.cutout,point)&&(!hit||belongsToSubject(p.cutout,hit.box)));
    if(prior&&!readOnly){choose(prior.id);return}
    const ratio=source.naturalWidth/source.naturalHeight;
    let found=hit||atPoint([...scene.logos,...scene.labels],point,ratio);
    // Reuse a selection by its specific mark. Two products can share a brand.
    const existing=found&&pins.find(p=>!p.cutout&&!p.failed&&!p.custom&&p.hints.includes(found));
    if(existing){mark(existing.id,{point});choose(existing.id);return}
    const same=pins.find(p=>!p.tag&&!p.cutout&&p.point&&Math.hypot(p.point.x-point.x,p.point.y-point.y)<.006);
    if(same&&!same.failed&&!same.custom&&!found){choose(same.id);return}
    const ticket=generation.current;
    const key=++id.current;
    try{
      const area=tapBox(point,ratio);
      const relative={x:(point.x-area.x)/area.w,y:(point.y-area.y)/area.h};
      if(!found){
        const small=getCrop(source,area,670);
        const marks=scanSceneMarks(small,relative).map(h=>candidate(locateMark(h,area),profiles)).filter(Boolean);
        found=atPoint(marks,point,ratio);
        if(!found){
          // Keep the perspective and concentric-ring detectors for a single tap.
          const symbol=scanSymbols(getCrop(source,fullFrame,480),point)[0];
          const record=symbol&&profiles.find(p=>p.slug===symbol.slug);
          if(record)found=candidate({...symbol,name:record.name,box:area},profiles);
        }
        if(found)setScene(s=>({...s,logos:[...s.logos,found]}));
      }
      if(!found&&!readOnly){
        void lift(point,{onMiss:()=>select(point,undefined,true)});
        return;
      }
      const box=found?productArea(found.box,ratio):area;
      const pin={...empty,id:key,point,box,hints:found?[found]:[],text:found?.text||'',busy:!found,
        status:'Reading this spot…',thumb:getCrop(source,box,175).toDataURL('image/jpeg',.9),
        color:sampleColor(getCrop(source,area,190))};
      setPins(list=>[...list.filter(p=>p.box&&p.id!==same?.id).slice(-11),pin]);choose(key);
      if(found)return;
      const wide=widerBox(point,ratio);
      const expand=()=>{
        const canvas=getCrop(source,wide,1240);
        return {canvas,x:canvas.width*(point.x-wide.x)/wide.w,y:canvas.height*(point.y-wide.y)/wide.h};
      };
      readNames(getCrop(source,area),profiles,expand,status=>mark(key,{status}),false,false,relative)
        .then(({text})=>{
          if(generation.current!==ticket)return;
          const value=/[a-z]{3,}|\d{5,}/i.test(text)?text:'';
          mark(key,p=>({busy:false,...(p.custom||p.tag?{}:{text:value}),...(p.edited||p.custom||p.tag?{}:{item:scannerItem(value)})}));
        }).catch(()=>mark(key,{busy:false,failed:true}));
    }catch{setError('Could not read this spot. Try a smaller photo.')}
  }
  function readTag(){
    cancelLift();
    const source=img.current;
    if(!source?.naturalWidth)return;
    const key=++id.current, ratio=source.naturalWidth/source.naturalHeight;
    const point=active.point, box=point?tapBox(point,ratio):fullFrame;
    const pin={...empty,id:key,box,point,tag:true,busy:true,status:'Reading tag…',
      thumb:getCrop(source,box,175).toDataURL('image/jpeg',.9)};
    setPins(list=>[...list.filter(p=>p.box).slice(-11),pin]);choose(key);
    readNames(getCrop(source,box,2048),profiles,null,status=>mark(key,{status}),false,true)
      .then(({text})=>mark(key,p=>({busy:false,...(p.custom?{}:{text,item:scannerItem(text)})})))
      .catch(()=>mark(key,{busy:false,failed:true}));
  }
  async function compareAppearance(){
    const source=img.current;
    if(!active.point||!source?.naturalWidth||active.comparing)return;
    deep.current?.abort();
    const task=deep.current=new AbortController();
    const focus=active.hints[0]?.box?centerOf(active.hints[0].box):active.point;
    const area=tapBox(focus,source.naturalWidth/source.naturalHeight);
    edit({comparing:true,progress:'Preparing visual search…'});
    try{
      let category='';
      const subject=active.cutout&&renderSubject(source,active.cutout,{maxSize:1400,padding:.035});
      const input=subject?subject.canvas:getCrop(source,area,720);
      const hits=await semanticBrands(input,{
        signal:task.signal,
        detail:active.cutout&&active.hints.length===1&&active.hints[0].method==='logo'&&active.hints[0].box?
          logoView(subject,active.hints[0].box):null,
        point:active.cutout?{x:.5,y:.5}:{x:(focus.x-area.x)/area.w,y:(focus.y-area.y)/area.h},
        onProgress:progress=>edit({progress}),
        onItem:active.cutout?item=>{category=item}:undefined
      });
      const guesses=hits.map(h=>candidate(h,profiles,'semantic')).filter(Boolean);
      const guess=guesses[0];
      const agrees=guess&&active.hints.some(h=>h.brandKey===guess.brandKey);
      const noBrand=active.hints.length?'The appearance check couldn’t verify the logo.':'No clear brand match.';
      const progress=!guess?(category?'Possible item · '+category+'. '+noBrand:noBrand+' Try a closer photo.'):
        agrees?'The appearance check also suggests '+guess.name+'.':
        'Two views of this selection suggest '+guess.name+'. Check the product to confirm.';
      if(!task.signal.aborted)edit(p=>({guesses,progress,...(!category||p.edited||p.custom?{}:{item:category,category,deepCategory:true})}));
    }catch{if(!task.signal.aborted)edit({progress:'Visual search unavailable. Check your connection and try again.'})}
    finally{edit(task.signal.aborted?{comparing:false,progress:'Comparison canceled.'}:{comparing:false})}
  }
  function remove(){
    cancelLift();
    const rest=pins.filter(p=>p.id!==active.id&&p.box);
    setPins(rest.length?rest:[empty]);choose(rest.at(-1)?.id||0);setError('');
  }
  async function suggest(){
    if(!active.box||!img.current?.naturalWidth||active.thinking)return;
    edit({thinking:true,styleNote:''});
    let timer;
    try{
      const item=await Promise.race([classifyItem(active.cutout?renderSubject(img.current,active.cutout,{maxSize:550,background:'#ecebe8'}).canvas:getCrop(img.current,active.box,550)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error()),35000)})]);
      edit({thinking:false,suggestion:item,styleNote:item?'Possible item. Tap to use it.':'No clear category. Try a closer photo or describe the product.'});
    }catch{edit({thinking:false,styleNote:'Item recognition unavailable. Enter a description below.'})}
    finally{clearTimeout(timer)}
  }
  const hits=active.custom||!active.hints.length?findBrands(profiles,active.text,active.custom)
    .filter(hit=>hit.slug!=='unilever'||!/(ben\s*(?:&|and)\s*jerry|^magnum$)/i.test(active.text.trim())):[...active.hints];
  if(!active.custom)for(const h of active.guesses||[])if(!hits.some(p=>p.name===h.name||(p.slug&&p.slug===h.slug)))hits.push(h);
  const brand=active.brand;
  const entry=labelBrand(brand?.name||active.text);
  const maker=makerFor(brand?.name||active.text);
  const matched=entry?.brand||maker?.name||brand?.name;
  const query=active.edited?active.item:scannerItem(active.text);
  const lead=shoppingLead(active.text||brand?.name||'',matched,query,policy);
  const item=active.edited?active.item:active.item||lead?.item||'';
  function show(mode,picked=brand){
    edit({mode,brand:picked});lookAtResults();
  }
  const corrected=text=>{
    if(location.hash.startsWith('#q='))history.replaceState(null,'',location.pathname+location.search);
    edit({custom:true,text,brand:null,mode:'',edited:false,item:scannerItem(text)});
  };
  function enterVegan(initialText='',mode='vegan'){
    cancelLift();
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
  const overview=photo&&!active.box&&!brand&&!active.text;
  const products=pins.filter(p=>p.cutout);
  const spots=pins.filter(p=>p.box&&!p.cutout);
  return <main className="lens">
    <ScanTestPanel test={scanTest}/>
    {refining&&active.cutout&&photo&&<CutoutEditor mask={active.cutout} source={photo.url} onCancel={()=>setRefining(false)}
      onSave={mask=>finishLift(active.point,mask,active.id)}/>}
    {taking&&<PhotoCamera close={()=>setTaking(false)} captured={loadPhoto} native={()=>{setTaking(false);camera.current.click()}}/>}
    {lens&&<VeganScan {...lens} scanTest={scanTest} profiles={profiles} onExit={exitVegan} onPhoto={f=>{exitVegan();loadPhoto(f)}}/>}
    <div hidden={!!lens}>
    <LensBar select={mode=>enterVegan('',mode)}/>
    {clothes&&<div className="lens-actions" style={{marginBottom:20}}>
      <button className="lens-btn" onClick={()=>setClothes(false)}>Scan anything</button>
    </div>}
    <div hidden={!clothes}><Garment scanTest={scanTest} liveRequest={liveRequest} visible={clothes&&!lens} profiles={profiles} Report={Report} onVegan={enterVegan}/></div>
    <div hidden={clothes}>
    <div className="lens-head">
      <div><h1>Who’s behind the label?</h1><p>Tap a logo to check the brand. Hold the eye on a product to cut it out.</p></div>
      <div className="lens-actions lens-capture">
        <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={file} aria-label="Take a photo"/>
        <input hidden type="file" accept="image/*" ref={gallery} onChange={file} aria-label="Choose an image"/>
        <button className="lens-btn gold" onClick={()=>navigator.mediaDevices?.getUserMedia&&window.HTMLDialogElement?.prototype.showModal?setTaking(true):camera.current.click()}><Icon camera/>Take photo</button>
        <button className="lens-btn" onClick={()=>gallery.current.click()}><Icon/>Upload photo</button>
      </div>
    </div>
    {error&&<p role="alert" className="lens-error">{error}</p>}
    <div className="lens-grid">
      <div className="lens-left">
        {photo?<><div className="lens-topline finder-top">
            {photo.demo?<div className="scene-switch" role="group" aria-label="Demo scenes">
              <button type="button" aria-pressed={photo===sample} onClick={()=>photo!==sample&&change(sample)}>Morning essentials</button>
              <button type="button" aria-pressed={photo!==sample} onClick={()=>photo===sample&&change({url:sampleScene().toDataURL('image/jpeg',.95),demo:true})}>Illustration</button>
            </div>:<span>Your photo<i aria-hidden="true"> / </i>{products.length?products.length+(products.length===1?' cutout':' cutouts'):'Hold to cut out'}</span>}
            {finding?<button type="button" className="find-action" onClick={cancelLift}>Stop scan</button>:
            <button type="button" className="find-action" onClick={findProducts} disabled={!!lifting}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" aria-hidden="true">
                <path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M5 12h14"/><circle cx="12" cy="12" r="4"/>
              </svg>{photo.demo?'Scan this scene':'Find products'}</button>}
          </div>
          <div className={'lens-stage'+(finding?' scanning':'')}>
            <PhotoEye key={photo.url} rows={overview&&!finding?rows:[]} highlight={highlight} onPick={pickRow} photo={photo} img={img} active={active}
              onPoint={p=>select(p)} onLift={lift} lifting={lifting} onReady={analyze}
              fail={()=>change(null,'This image could not be opened. Try a JPEG or PNG.')}/>
          </div>
          {photo===sample&&<p className="scene-caption">AI-generated scene · Four products, no printed brand names</p>}
          {(finding||foundNote)&&<div className="finder-progress" role="status">{finding&&<i/>}{finding||foundNote}</div>}
          {(products.length>1||products.length===1&&!active.cutout)&&
            <div className="product-strip" role="group" aria-label="Individual products">
              {products.map((p,i)=><button key={p.id} type="button" aria-pressed={p.id===active.id}
                onClick={()=>{cancelLift();choose(p.id)}}>
                <img alt="" src={p.thumb}/><span>{p.brand?.name||p.hints[0]?.name||p.guesses?.[0]?.name||p.item||'Item '+(i+1)}</span>
              </button>)}
            </div>}
          {lifting?<div className="cut-busy"><span role="status">{lifting.status}</span>
            {lifting.quick&&<button type="button" className="lens-link" onClick={()=>{cancelLift();finishLift(lifting.point,lifting.quick,null,true)}}>Use outline</button>}
            <button className="lens-link" onClick={cancelLift}>Cancel</button></div>:
            active.cutout?<><CutoutTools key={active.id} img={img} active={active} refine={()=>{cancelLift();setRefining(true)}} close={wholePhoto}/>
              {active.basic&&<p className="lens-note">Quick outline · Check the edges and use Refine for small details.</p>}</>:
            active.point&&<button type="button" className="lens-link cut-action" onClick={()=>lift(active.point)}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l13 13M8 16L21 3"/>
              </svg>Cut out this product</button>}
          <div className="lens-under">
            <button className="lens-link" disabled={scene.busy} onClick={()=>{wholePhoto();analyze(img.current)}}>Scan whole image</button>
            <button className="lens-link" onClick={readTag}>{active.point?'Read tag here':'Read full tag'}</button>
            <button className="lens-link" onClick={()=>change(null)}>Clear photo</button>
          </div>
          {active.point&&!lifting&&<div className="eye-mobile-summary"><Eye open/><button className="lens-link" onClick={()=>panel.current?.scrollIntoView({block:'start'})}>{brand?.name||active.hints[0]?.name||hits[0]?.name||(active.busy?'Reading…':'See this selection')} ↓</button></div>}
          {(spots.length>0||active.cutout)&&<div className="lens-pins" aria-label="Other selections">
            {(spots.length>1||!active.box||active.cutout)&&spots.map((p,i)=><button key={p.id} className="lens-btn" aria-pressed={active.id===p.id} onClick={()=>{cancelLift();choose(p.id)}}>{p.brand?.name||p.hints[0]?.name||p.item||(p.tag?'Tag ':'Spot ')+(i+1)}</button>)}
            {active.box&&<button className="lens-link" onClick={remove}>Remove selection</button>}
          </div>}
        </>:<div className="lens-empty"><p>Take or upload a photo, or search by name.</p><button className="lens-btn" onClick={()=>change(sample)}>Try a wordless sample</button></div>}
        <p className="lens-note">Scans run on this device by default. Ask AI lets you choose a provider and review the image before sharing.</p>
        <div className="lens-under garment-access">
          <button className="lens-link" onClick={()=>{setClothes(true);requestLive(performance.now())}}><Icon camera/>Start live clothing scan</button>
          <button className="lens-link" onClick={()=>setClothes(true)}>Match clothing</button>
        </div>
      </div>
      <div className="lens-panel" ref={panel}>
        {overview&&<SceneTour rows={rows} source={img.current} pick={pickRow} highlight={setHighlight} inventory={inventory} status={scene.status}>
          {!lens&&!clothes&&!taking&&!refining&&!lifting&&!finding&&
            <CloudRecognition key={photo.url} pin={{inventory:true,box:fullFrame}} img={img}
              provider={provider} chooseProvider={setProvider} save={setInventory}/>}
        </SceneTour>}
        {photo&&!overview&&<button className="lens-link tour-back" type="button" onClick={wholePhoto}>← All products</button>}
        {(active.box||brand)&&<div className="lens-intro">
          {active.thumb&&<img src={active.thumb} alt="Selected area"/>}
          <div><div className="lens-kicker">{brand?'Selected company':active.cutout?'Product cutout':active.tag?'Label reader':active.hints[0]?.method==='logo'?'Possible logo':active.hints[0]?.method==='ai'?'AI suggestion':'Your selection'}</div>
          <h2>{brand?.name||active.hints[0]?.name||active.category||(active.tag?'Check the tag':'Check the match')}</h2>
          {active.category&&active.hints[0]&&<div className="lens-note">Possible item · {active.category}</div>}</div>
        </div>}
        {brand?<><p className="lens-note">{brand.reason}. Verify which company made or sold the item.</p>
          <button className="lens-link" onClick={()=>edit({brand:null,mode:''})}>Change company</button>
          {matched&&<Ownership name={matched} archive/>}
          <button className="lens-btn gold wide" onClick={()=>show('report')}>View company report ↓</button>
        </>:<>
          {hits.map(h=>h.slug?<button className="lens-match" key={h.slug} onClick={()=>show('report',h)}>
            <span><strong>{h.name}</strong><small>{h.reason}{h.recordName&&h.name!==h.recordName?' · '+h.recordName:''}</small></span><b>Confirm →</b>
          </button>:<p className="lens-note" key={h.name}>Possible {h.name} match. No direct company report is linked.</p>)}
          {active.point&&semantic&&!active.tag&&<div className="scene-extra">
            <button type="button" className="lens-link" disabled={active.comparing} onClick={compareAppearance}>
              {active.comparing?'Comparing…':active.cutout?'Identify cutout by appearance':'Compare by appearance'}
            </button>
            <small role="status">{active.progress||'Optional on-device model · about 102 MB on first use. Visual matches are suggestions.'}</small>
          </div>}
          {photo&&active.box&&!lens&&!clothes&&!taking&&!refining&&!lifting&&!finding&&
            <CloudRecognition key={active.id} pin={active} img={img}
              provider={provider} chooseProvider={setProvider} save={aiResult=>edit({aiResult})}
              onLocal={semantic&&active.point&&!active.tag&&!active.comparing?compareAppearance:null}
              onBrand={name=>corrected(name)}
              onTag={text=>{corrected(text);edit({tag:true})}}
              onItem={item=>edit({item,edited:true})}
              onSpot={({x,y})=>{void lift({x,y},{onMiss:()=>select({x,y},undefined,true)});
                img.current?.scrollIntoView({block:'center'});}}/>}
          <label className="lens-label" htmlFor="brand-read">{active.tag?'Tag text · edit to correct':active.box?(active.hints.length&&!active.text?'Correct or enter a brand':'Text from selection · edit to correct'):'Search by brand or item'}</label>
          {active.tag?<textarea id="brand-read" className="lens-input" rows={5} maxLength={4000} value={active.text} onChange={e=>corrected(e.target.value)}
            placeholder={active.busy?'Reading the tag…':'Enter the label text'}/>:
            <input id="brand-read" className="lens-input" onFocus={e=>{if(!active.custom&&active.text)e.currentTarget.select()}} value={active.text.replace(/\s*\n\s*/g,' ')} maxLength={400} autoComplete="off" spellCheck="false"
            onChange={e=>corrected(e.target.value)} placeholder={active.busy?'Reading…':'e.g. Patagonia or Nike'}/>}
          <div role="status" className="lens-note">
            {active.busy&&!hits.length?active.status:active.failed&&!active.custom?'Reading interrupted. Tap the area again or type a brand.':
            hits.length?'':entry?'':maker?'We have sourcing information for this maker.':lead?'Possible item match. Check the product details.':
            item?(policy?.items?'No reviewed alternative matched this description.':''):
            active.box||active.text.trim()?(active.box?'No clear match. Point closer to the mark or try a close-up of the tag.':'No match in this archive. Try another spelling.'):'Choose a logo from the photo or search here.'}
          </div>
          {!active.box&&!active.text&&<div className="lens-examples">
           {examples.map(name=><button key={name} className="lens-link" onClick={()=>corrected(name)}>{name}</button>)}
          </div>}
          {matched&&<Ownership name={matched}/>}
          <ProductNotice brand={matched} text={active.text}/>
          <ProductLead lead={lead} brand={matched}/>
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
          </div><p className="lens-note" role="status">{active.styleNote||'Item suggestions work best with a clear view of the product.'}</p></div>
        </div>}
        <ScanAlternatives key={active.id} item={item} onChange={item=>edit({item,edited:true})} brand={matched}/>
      </>:brand?<><p className="notice">Look for “Show evidence” to see what a source supports. Archived AI summaries may contain errors or outdated claims. <a href={'/black-book/'+encodeURIComponent(brand.slug)} target="_blank" rel="noreferrer">Open {brand.name} separately ↗</a></p>
        <Report key={brand.slug} slug={brand.slug} rows={[]} research={active.mode==='research'} embedded/></>:null}
    </section>}
    <details className="lens-help"><summary>What can the scanner recognize?</summary>
      <p>Logo matching works without printed names for supported shapes. Small, folded, unfamiliar or partly hidden marks can be missed. A store sign or seller logo does not identify who made an item.</p>
      <p>Find products looks for objects and visible marks, then prepares up to eight separate cutouts. Tap a thumbnail to switch. If an item is missing, hold the eye on it.</p>
      <p>Hold a product to lift it from the background. Use Refine to zoom in and brush details in or out. Turn off Snap to edges for a plain brush. Save PNG keeps the background transparent. On the keyboard, aim with arrow keys and press Shift + Enter for a cutout.</p>
      <p>Tap a product or slide the closed eye over it and release. With a keyboard, use the arrows, Shift for fine movement, then Enter. The last 12 selections stay here until you clear or replace the photo.</p>
      <p>For a fabric or product label, photograph the tag up close and choose Read full tag. The English text reader downloads on first use.</p>
      <p>Ask AI prepares a preview on your device. Copy it into your own chat or, when connected, send it through EthicalAlt to the provider you choose. The full photo includes the background. A direct check with both images also sends your tap location. Check each suggestion before looking up a company.</p>
      <p>Item suggestions cover a limited set of products and can be wrong. Search links use only the description you see. The archive and maker links do not establish current ethical performance.</p>
    </details>
  </div></div></main>;
}
