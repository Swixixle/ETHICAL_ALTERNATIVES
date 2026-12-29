import {useCatalog,CatalogMessage,ListingEvidence} from './Catalog.jsx';
import ProductNotice from './ProductNotice.jsx';
import ProductLead from './ProductLead.jsx';
import {labelBrand} from '../utils/shopping.js';
import Ownership,{checkLink} from './Ownership.jsx';
import NearbyShops,{useNearby,ProductLocation} from './NearbyShops.jsx';
import LiveGarment from './LiveGarment.jsx';
import React,{useState,useRef,useEffect,useMemo} from 'react';
import {matches,fabricMatches,readBlend,visualMatches,rating} from '../utils/garments.js';
import {getCrop,readNames,sampleColor,classifyItem,garmentFeatures} from '../utils/scanVision.js';
import {scanSceneMarks} from '../utils/sceneMarks.js';
import {scanSymbols} from '../utils/scanSymbols.js';
import {garmentLogo} from '../utils/garmentLogo.js';
import {findBrands} from '../utils/scanMatch.js';
import './Garment.css';

const initial={visual:[],kind:'',color:'',tag:'',brand:'',budget:'',priority:'',style:'',preference:''};
const slots=['Shirt','Logo','Tag'];
const tips=['Fill the frame with the garment.','Get close to the mark.','Flatten the label in bright light.'];
const external={target:'_blank',rel:'noopener noreferrer'};
const whole={x:0,y:0,w:1,h:1};

export default function Garment({profiles,Report,visible,liveRequest,onVegan,scanTest}){
 const policy=useCatalog();
 const [live,run]=useState(false);
 const requestedAt=useRef();
 useEffect(()=>{if(!visible)run(false)},[visible]);
 const [pictures,showPictures]=useState(false),resultsBox=useRef(null);
 const [form,set]=useState(initial),[photos,save]=useState({}),[report,open]=useState(null);
 const [busy,reading]=useState(''),[message,tell]=useState(''),[more,expand]=useState(false);
 useEffect(()=>{
  if(liveRequest&&!busy){requestedAt.current=liveRequest;tell('');run(true)}
 },[liveRequest]);
 const job=useRef(0),reportBox=useRef(null);
 const change=patch=>{set(f=>({...f,...patch}));expand(false)};
 const field=k=>({disabled:!!busy,value:form[k],onChange:e=>{change({[k]:e.target.value});if(k==='brand')open(null)}});
 async function scan(event,slot){
  const file=event.target.files?.[0];event.target.value='';
  if(!file)return;
  if(file.size>32*1024*1024||/svg|html|pdf/i.test(file.type)){tell('Choose a photo under 32 MB.');return}
  const ticket=++job.current,url=URL.createObjectURL(file);
  const current=()=>ticket===job.current;
  reading(slot);tell('Reading '+slot.toLowerCase()+' on your device…');
  try{
   const img=new Image();img.src=url;await img.decode();
   if(!current())return;
   const canvas=getCrop(img,whole,slot==='Tag'?1750:1100);
   const thumb=getCrop(img,whole,250).toDataURL('image/jpeg',.85);
   save(p=>({...p,[slot]:thumb}));
   if(slot==='Shirt'){
    const color=sampleColor(getCrop(img,{x:.28,y:.28,w:.44,h:.48},160))||sampleColor(canvas);
    change({color,visual:[]});
    const visual=await garmentFeatures(canvas).then(visualMatches).catch(()=>[]);
    if(!current())return;
    const label=visual[0]?.similarity>.48?null:await classifyItem(canvas).catch(()=>'');
    if(!current())return;
    const kind=visual[0]?.similarity>.48?visual[0].kind:({'t-shirt':'T-shirt',sweatshirt:'Sweatshirt',hoodie:'Hoodie'})[label];
    change({visual,...(visual[0]?.similarity>.87?{color:visual[0].family}:{})});
    if(kind)change({kind});
    tell((visual.length?'Compared with '+visual.length+' catalog photos. ':'Photo comparison unavailable. ')+(kind?'Possible '+kind+'. ':'Choose the garment type below. ')+(color?'Check the estimated color.':'Choose a color below.'));
    return;
   }
   if(slot==='Logo'){
    const names=[...new Set(scanSceneMarks(canvas).map(m=>m.name))];
    if(names.length>1){tell('Several marks found · '+names.join(', ')+'. Use Scan anything to choose one, or take a closer photo.');return}
    const slug=scanSymbols(canvas)[0]?.slug;
    const hint=names[0]||garmentLogo(canvas)||(slug&&profiles.find(p=>p.slug===slug)?.name);
    if(hint){
     const prior=findBrands(profiles,form.brand,true)[0]?.slug;
     const next=findBrands(profiles,hint,true)[0]?.slug;
     open(null);change({brand:hint});
     tell(form.brand&&form.brand.toLowerCase()!==hint.toLowerCase()&&(!prior||prior!==next)?
      'Logo suggests '+hint+'. Previously read '+form.brand+'. Check the brand below.':'Possible logo match. Confirm the name below.');
     return;
    }
   }else change({tag:''});
   const {text}=await readNames(canvas,profiles,null,s=>current()&&tell(s),false,slot==='Tag');
   if(!current())return;
   const brand=labelBrand(text)?.brand||findBrands(profiles,text)[0]?.name||text.match(/\b(adidas|puma|reebok|under armour|new balance|known supply|goex|faherty|fila|the north face)\b/i)?.[0];
   if(slot==='Tag')change({tag:text});
   if(brand&&slot==='Tag'&&form.brand&&findBrands(profiles,form.brand,true)[0]?.name!==brand&&brand.toLowerCase()!==form.brand.toLowerCase()){
    tell('Tag suggests '+brand+'. Check the logo and brand before comparing.');return;
   }
   if(brand){change({brand});open(null)}
   tell(slot==='Tag'?'Check the label text and body percentages below.':brand?'Check the suggested name below.':'No clear logo. Try a tighter photo or enter the brand.');
  }catch{if(current())tell('Could not read this photo. Try again or enter the details below.')}
  finally{URL.revokeObjectURL(url);if(current())reading('')}
 }
 const {blend,warning}=readBlend(form.tag);
 const ready=!!(form.kind||form.visual.length||blend||form.color||form.style);
 const candidates=matches(form,policy);
 const results=ready?candidates:[];
 const nearby=useNearby(visible,candidates.filter(p=>p.check.nearby&&(!ready||!p.weak)));
 const closeCount=results.filter(p=>!p.weak).length;
 const review=rating(form.brand);
 const hits=form.brand.trim()?findBrands(profiles,form.brand,true):[];
 const company=labelBrand(form.brand)?.brand||hits.find(h=>h.level==='exact')?.name;
 const {kind,color,tag,brand,budget,priority,preference,style}=form;
 const additional=useMemo(()=>fabricMatches({kind,color,tag,brand,budget,priority,preference,style},policy),
  [kind,color,tag,brand,budget,priority,preference,style,policy]);
 const fabricOptions=additional.length>0&&<section>
  <h2>{blend?'Matches by type and fabric':'Matches by garment type'}</h2>
  <small>{blend?'Ranked by shared body fibers. ':'A readable fabric label helps narrow these options. '}Check fit, color and price at the shop.</small>
  {additional.map(({product,overlap})=><ProductLead key={product.sku_id} brand={company}
   lead={{product,item:kind+(overlap===null?'':' · '+Number(overlap.toFixed(1))+'% fiber overlap')}}/>)}
 </section>;
 return <section className="garment">
  <div className="lens-topline"><h1>Find a better match</h1>
   <button className="lens-link" onClick={()=>{scanTest?.newItem();job.current++;run(false);nearby.clear();reading('');tell('');save({});set(initial);showPictures(false);expand(false);open(null)}}>Start over</button></div>
  {live&&visible?<LiveGarment scanTest={scanTest} requestedAt={requestedAt.current} profiles={profiles} initial={form} onRead={patch=>{change(patch);if(patch.brand)open(null)}} onStop={msg=>{run(false);tell(msg)}}/>:<>
   <p>Point at the garment, logo and fabric label in any order. Hold each view steady. Video stays on your device.</p>
   <button className="lens-btn gold wide" disabled={!!busy} onClick={()=>{requestedAt.current=performance.now();tell('');run(true)}}>Start live scan</button>
   <p role="status">{message}</p>
  </>}
  <div className="ward-signals" aria-live="polite">
   {(form.color||form.kind)&&<span>{form.color} {form.kind}</span>}
   {form.brand&&<span>Possible brand · {form.brand}</span>}
   {blend&&<span>{Object.entries(blend).map(([key,n])=>n+'% '+key).join(' / ')}</span>}
  </div>
  {form.tag&&onVegan&&<button type="button" className="lens-link vg-check" disabled={!!busy}
   onClick={()=>{run(false);onVegan([[form.brand,form.color,form.kind].filter(Boolean).join(' '),form.tag].filter(Boolean).join('\n'))}}>
   Check this tag in Vegan mode
  </button>}
  {form.brand&&<div className="lens-actions">
   {hits[0]&&<a {...external} href={'/black-book/'+encodeURIComponent(hits[0].slug)}>Investigate {hits[0].name} ↗</a>}
   {review&&<a {...external} href={review.url}>Good On You · {review.label} · {review.date} ↗</a>}
  </div>}
  {form.brand&&<Ownership name={form.brand}/>}
  <ProductNotice brand={labelBrand(form.brand)?.brand} text={form.tag}/>
  <CatalogMessage/>
  <NearbyShops location={nearby}/>
  {ready&&!form.kind&&<p>Comparing all tops until the garment type is clear.</p>}
  {!live&&<details className="ward-options"><summary>Upload photos or adjust details</summary>
  <div className="ward-slots">{slots.map((slot,i)=><div key={slot}>
   {photos[slot]?<img src={photos[slot]} alt={slot+' preview'}/>:<span>0{i+1}</span>}
   <strong>{slot}</strong><small>{tips[i]}</small>
   <div>{['Camera','Upload'].map((action,j)=><label key={action}>{action}
    <input type="file" aria-label={action+' '+slot} disabled={!!busy} accept="image/*" capture={j?undefined:'environment'} onChange={e=>scan(e,slot)}/>
   </label>)}</div>
  </div>)}</div>
   <h2>Check your garment</h2>
   <label>Brand or logo suggestion<input {...field('brand')} placeholder="Unknown brand"/></label>
   {hits.slice(0,3).map(h=><button className="lens-btn" key={h.slug} onClick={()=>{change({brand:h.name});open(h);requestAnimationFrame(()=>reportBox.current?.scrollIntoView())}}>Investigate {h.name} ↓</button>)}
   {review&&<small><a {...external} href={review.url}>Good On You · {review.label} ↗</a> · {review.date}{review.date.endsWith('2023')?' · Outdated assessment':''}</small>}
   {form.brand&&!hits.length&&!review&&<small>No matching company report in this archive.</small>}
   <label>Label text<textarea {...field('tag')} rows="4" placeholder="95% cotton, 5% elastane"/></label>
   {form.tag&&<small>{blend?'Body · '+Object.entries(blend).map(([k,n])=>n+'% '+k).join(' / '):warning+'. Ranking without fiber percentages.'}</small>}
   <div className="ward-pair"><label>Garment<select {...field('kind')}><option value="">All tops</option>{['T-shirt','Long sleeve','Sweatshirt','Hoodie'].map(k=><option key={k}>{k}</option>)}</select></label>
   <label>Color<select aria-label="Color" {...field('color')}><option value="">Any</option>{'black white gray navy blue green cream brown pink red orange yellow purple'.split(' ').map(k=><option key={k}>{k}</option>)}</select></label></div>
   <label>Style details<input {...field('style')} placeholder="Heavyweight, pocket, zip…"/></label>
   <label>Material preference<select {...field('preference')}><option value="">All materials</option><option value="organic">Contains organic cotton</option><option value="recovered">Recycled or upcycled content</option><option value="plastic">No polyester in listed blend</option></select></label>
   <label>Company priority<select {...field('priority')}><option value="">Closest garment</option><option value="workers">Favor worker practices</option><option value="environment">Favor environmental practices</option><option value="governance">Favor governance</option></select></label>
   <small>A higher B Lab category score helps break close ties. These scores cover the company as a whole.</small>
   <label>Maximum price (USD)<input type="number" min="0" placeholder="Any price" {...field('budget')}/></label>
  </details>}
  {ready&&!closeCount&&fabricOptions}
  {ready&&(results.length>0||!additional.length)&&<div className="ward-columns"><div>
   <h2 ref={resultsBox} style={{scrollMarginTop:95}}>{closeCount?'Closest alternatives':'Other options'}</h2>
   {results.length>0&&!closeCount&&<p className="tradeoff">{!additional.length&&'No close match yet. '}These are broader options. Check the differences below.</p>}
   {results.length>0&&<><button className="lens-link" aria-pressed={pictures} onClick={()=>showPictures(!pictures)}>{pictures?'Hide':'Show'} product photos</button>
   <small>Loads images from Shopify. Your scans stay on this device.</small></>}
   {nearby.point&&<small>Store distances are shown only for matching brands with listings within 100 miles.</small>}
   <details className="match-reasons"><summary>How we choose alternatives</summary>
    <p>We start with tops from three makers with published B Lab assessments. We exclude the brand you entered and apply garment, budget and material filters first.</p>
    <p>We compare the photo, color, style words and body fibers when available. A 95% cotton, 5% elastane tee shares 95% of its fibers with a cotton tee, but the stretch may differ.</p>
    <p>With equal matches, we favor listed organic, recycled or upcycled content, then lower prices. A chosen company priority can shift closely matched items. A B Lab score alone can’t establish better conduct than your original brand. Shops are sorted separately by distance. Prices and retail leads were checked Dec 27, 2026.</p>
   </details>
   {form.priority&&<p>Favoring {form.priority} among similar matches.</p>}
   {policy?.items&&!results.length&&<p>No other maker matches these filters. Try a different price or material.</p>}
   {results.slice(0,more?undefined:Math.min(3,closeCount||3)).map(p=><article key={p.product}>
    <div className="lens-topline"><small>{p.maker}</small><strong>${p.price}</strong></div>
    {p.weak&&<small className="tradeoff">Broader option · limited similarity</small>}
    {pictures&&<a href={p.url} {...external}><img className="ward-product" alt={p.shade+' '+p.name} referrerPolicy="no-referrer" loading="lazy" src={p.image}/></a>}
    <h3>{p.name}</h3><div>{p.fabric}</div>
    <small>Suggested color · {p.shade} · Choose your size</small>
    <div className="ward-signals">{p.similarPhoto&&<span>Similar photo</span>}{p.overlap!=null&&<span className={p.overlap<50?"mismatch":undefined}>{+p.overlap.toFixed(1)}% fiber overlap</span>}{form.color&&<span className={p.exact?undefined:"mismatch"}>{p.exact?'Similar color':'Different color'}</span>}{p.details.map((d,i)=><span key={i}>{d}</span>)}</div>
    {p.tradeoffs.length>0&&<small className="tradeoff">{p.tradeoffs.join(' ')}</small>}
    <ListingEvidence product={p}/>
    {nearby.point&&p.check.nearby&&<ProductLocation retail={nearby.retail} product={p}/>}
    <p>{p.maker==='Faherty'?'Faherty lists organic cotton in this blend and publishes its sourcing practices.':p.maker==='GOEX Apparel'?'GOEX reports above-minimum wages at its Haiti sewing facility.':'KNOWN SUPPLY describes its organic cotton sourcing and Fair Trade program.'}</p>
    {rating(p.maker)&&<small><a {...external} href={rating(p.maker).url}>Good On You · {rating(p.maker).label} ↗</a> · {rating(p.maker).date} · Outdated assessment</small>}
    <small>B Lab · Workers {p.evidence.workers} · Environment {p.evidence.environment} · Governance {p.evidence.governance}</small>
    <div className="lens-actions"><a className="lens-btn gold" href={p.url} {...external}>View product ↗</a><a href={p.source[1]} {...external}>B Lab</a><a href={p.proof} {...external}>Maker claims</a>
     <a href={checkLink([company,p.maker].filter(Boolean).join('\n'))} {...external}>Check company records ↗</a></div>
   </article>)}
   {results.length>Math.min(3,closeCount||3)&&<button className="lens-link" onClick={()=>expand(!more)}>{more?'Show fewer':'See all '+results.length+' products'+(closeCount<results.length?' including broader options':'')}</button>}
  </div></div>}
  {closeCount>0&&fabricOptions}
  {report&&<div className="ward-report" ref={reportBox}><a {...external} href={'/black-book/'+encodeURIComponent(report.slug)}>Open {report.name} report ↗</a> · <a {...external} href={'/research/'+encodeURIComponent(report.slug)}>Check sources ↗</a><Report key={report.slug} slug={report.slug} rows={[]} embedded/></div>}
 </section>
}
