import React,{useEffect,useRef,useState} from 'react';
import {recallResults} from '../utils/recallLens.js';
import {makerQuestion,modes,priorities,rules,writeRules} from '../utils/labelLens.js';
import {LogReply} from './MakerReplies.jsx';
import {contextSources} from '../utils/labelContext.js';
import {sourcedBrand} from '../utils/companyCheck.js';
import {useCatalog} from './Catalog.jsx';
import Ownership from './Ownership.jsx';
import GroceryCard from './GroceryCard.jsx';
import ProductNotice from './ProductNotice.jsx';

const outside={target:'_blank',rel:'noopener noreferrer'};
const fda='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts';
const cpsc='https://www.cpsc.gov/Recalls';
export function LensBar({mode,select}){
 return <div className={'vg-modes'+(!mode?' vg-home':'')} role="group" aria-label="Live scan modes">
  {!mode&&<span className="lens-kicker">Live scan</span>}
  <div>{Object.entries(modes).map(([key,{label}])=>
   <button key={key} type="button" aria-label={label+' mode'} aria-pressed={mode===key}
    onClick={()=>select(key)}>{label}</button>)}</div>
 </div>;
}

export function ScanProfile({prefs,onChange}){
 const [saved,setSaved]=useState(true);
 const menu=useRef(null);
 useEffect(()=>{
  const outside=e=>{if(!menu.current.contains(e.target))menu.current.open=false};
  document.addEventListener('pointerdown',outside);
  return ()=>document.removeEventListener('pointerdown',outside);
 },[]);
 function save(next){
  onChange(next);
  setSaved(writeRules(next));
 }
 return <details className="vg-profile" ref={menu} onKeyDown={e=>{if(e.key==='Escape')menu.current.open=false}}>
  <summary>My scan profile{prefs.length?' · '+prefs.length:''}</summary>
  <div className="vg-settings">
   <div className="vg-profile-title"><p>What should we flag first?</p>
    <button type="button" className="lens-link" onClick={()=>{menu.current.open=false}}>Done</button>
   </div>
   <small>Optional. We flag these words and possible traces across all views. A scan can miss ingredients. Always read the original label.</small>
   <div className="vg-chips">
    {Object.entries(rules).map(([id,label])=><button type="button" key={id} aria-pressed={prefs.includes(id)}
     onClick={()=>save(prefs.includes(id)?prefs.filter(p=>p!==id):[...prefs,id])}>{label}</button>)}
   </div>
   <small role="status">{saved?'Preferences are saved only in this browser.':'Storage unavailable. These choices apply to this session.'}</small>
   {prefs.length>0&&<button type="button" className="lens-link" onClick={()=>save([])}>Clear preferences</button>}
  </div>
 </details>;
}

function Watch({result,prefs}){
 const items=priorities(result,prefs);
 if(!prefs.length)return null;
 return <aside className="vg-watch">
  <div className="lens-kicker">My flags</div>
  {items.length?items.map((r,i)=><div key={i}><strong>{r.label}</strong> · {r.detail}</div>):
   <span>No selected terms spotted in this view. Verify the full label.</span>}
 </aside>;
}

function Ask({result}){
 const text=makerQuestion(result),field=useRef(null);
 const [message,say]=useState('');
 async function copy(){
  try{await navigator.clipboard.writeText(text);say('Copied. Ready to paste into a message.')}
  catch{field.current?.focus();field.current?.select();say('Select and copy the message below.')}
 }
 return <div className="vg-ask">
  <button type="button" className="lens-btn" onClick={copy}>Copy question for maker</button>
  <span role="status">{message}</span>
  <details open={message.startsWith('Select')||undefined}>
   <summary>Preview question</summary>
   <textarea readOnly aria-label="Question for the maker" rows={5} ref={field} value={text}/>
  </details>
  <LogReply result={result}/>
 </div>;
}

function Rows({rows}){
 return rows.map(({key,term,reason,trace},i)=><div className={'vg-term'+(trace?' vg-precaution':'')} key={key+i}>
  <strong>{trace?'Possible traces · ':''}{term}</strong><span>{reason}</span>
 </div>);
}

function AgencyLinks(){
 return <div className="vg-links">
  <a href={fda} {...outside}>FDA notices ↗</a>
  <a href="https://www.foodsafety.gov/recalls-and-outbreaks" {...outside}>USDA &amp; FDA food recalls ↗</a>
  <a href={cpsc} {...outside}>CPSC consumer products ↗</a>
 </div>;
}
function Codes({result}){
 const catalog=useCatalog();
 const {matches,feeds,pair}=recallResults(result,catalog);
 if(!result.codes.length&&!pair)return null;
 const any=result.codes.length?Object.values(feeds).some(s=>s?.notices?.length):feeds.USDA?.notices?.length;
 return <aside className={'vg-code'+(matches.length?' vg-watch':'')}>
  {result.codes.length>0&&<div className="lens-kicker">Barcode · {result.codes.join(' / ')}</div>}
  {pair&&<div>{pair}</div>}
  {matches.length?<><strong>Possible US recall match</strong>
   {matches.map(n=><p key={n.url}><a {...outside} href={n.url}>{n.title} ↗</a><br/>{n.agency} {n.number} · {n.date}<br/>{n.method} in notice</p>)}
   <p>Compare the item, date, model and lot with the original notice. Follow its instructions if they match.</p>
  </>:<p>{!catalog?'Checking available notices…':any?'No match in the notices checked. Coverage is partial. This cannot confirm safety.':'Notice lookup unavailable. Check the agency lists directly.'}</p>}
  <details open={!!matches.length||undefined}><summary>Sources &amp; manual checks</summary>
   {Object.entries(feeds).map(([name,s])=><small key={name}>{name} · {s?.checked_at?
    s.notices.length+' notices · checked '+s.checked_at.slice(0,10)+(Date.now()-Date.parse(s.checked_at)>2*86400000?' · update overdue':''):'unavailable'}</small>)}
   <small>Selected US notices only, including past events. We compare published barcodes and some USDA lot and establishment pairs. Check other notices, drugs and missing codes manually.</small>
   <AgencyLinks/>
  </details>
 </aside>;
}

function Company({result}){
 const name=result.brand||result.mark;
 const group=sourcedBrand(name)?.group;
 return <>
  <h2>{name||'Company unconfirmed'}</h2>
  {name?<>{result.mark&&<p>Possible logo match. Check the name before relying on this connection.</p>}
   {group&&<p>Corporate group · <strong>{group}</strong></p>}
   <Ownership name={name} archive/>
  </>:<p>Look for the brand name or a manufacturer line. A distributor can be a different company.</p>}
 </>;
}
function Facts({result}){
 const {supplement}=result;
 const keys=new Set(supplement.map(r=>r.key));
 const targets=keys.has('drug')?[1,3]:[0,4,5,...(keys.has('sport')?[6]:[]),...(keys.has('informed')?[7]:[])];
 return <div className="vg-facts">
  <Rows rows={supplement}/>
  <small>Compare with the original panel. This scan cannot confirm a dose, suitability or certification.</small>
  <div className="vg-links">{targets.map(i=><a {...outside} key={i} href={contextSources[i].url}>{contextSources[i].label} ↗</a>)}</div>
 </div>;
}

function Ingredients({result}){
 const {ingredients,supplement,additional,menu}=result;
 const direct=ingredients.filter(n=>!n.trace),traces=ingredients.filter(n=>n.trace);
 const found=direct.length||traces.length||additional.length;
 return <>
  <h2>{supplement.length?'Check the facts panel':menu.length?'What to ask':found?'What the label says':'No listed terms recognized'}</h2>
  <small>A scan cannot certify allergy safety or medical suitability. Check the original label, even if nothing is flagged.</small>
  {supplement.length>0&&<Facts result={result}/>}
  <Rows rows={[...traces,...direct,...additional]}/>
  {!found&&!supplement.length&&!menu.length&&<p>Show the full ingredient list and any “contains” or “may contain” lines.</p>}
 </>;
}

function Materials({result}){
 const {materials}=result;
 const care=materials.filter(n=>n.key.startsWith('care-'));
 const fabric=materials.filter(n=>!n.key.startsWith('care-'));
 const main=fabric.find(n=>n.key==='synthetic');
 return <>
  <h2>{main?.term||(fabric.length?'Material details':care.length?'Care instructions':'Fabric unconfirmed')}</h2>
  {main&&<p>{main.reason}</p>}
  <Rows rows={fabric.filter(n=>n!==main)}/>
  {!fabric.length&&<p>Show the percentages for the body, lining and fill. A photo of the surface can’t confirm the fibers.</p>}
  {!!care.length&&<div className="vg-care"><div className="lens-kicker">Care tag</div>
   <div>{care.map(n=><span title={n.reason} key={n.key}>{n.term}</span>)}</div>
  </div>}
  {main&&<small>These percentages describe the main fabric. They can’t predict shedding, durability or the source of unmarked fibers.</small>}
 </>;
}

export function LabelCard({result,mode,prefs,live,children,grocery}){
 const {analysis,origin,supplement,menu}=result;
 const vegan=mode==='vegan';
 const canAsk=!result.mixed&&!result.boundary&&!live&&!supplement.length&&!menu.length&&(vegan||mode==='ingredients')&&
  (analysis.ambiguous.length>0||prefs.includes('strict')||(vegan&&analysis.status==='unknown'&&result.panel));
 return <div className={'vg-verdict vg-'+(vegan&&!result.conflict&&!result.boundary&&!result.mixed?analysis.status:'reading')} aria-live="polite">
  <div className="lens-kicker">{live?'Reading':grocery&&grocery.tier!=='!'?'Company grade':'Label check'} · {modes[mode].label}{!grocery&&result.item&&(result.visual?' · possible ':' · ')+result.item}</div>
  {result.mixed&&<p className="vg-watch" role="alert">These sides may be from different items. Check the sides below and remove any unrelated panel.</p>}
  {result.boundary&&!vegan&&<p className="vg-watch">A warning may cross the seam. Scan the complete sentence in one view.</p>}
  <ProductNotice brand={result.brand} text={(result.sides||[result]).map(side=>side.text).join(' | ')}/>
  <Codes result={result}/>
  <Watch result={result} prefs={prefs}/>
  {grocery&&<GroceryCard guide={grocery} compact={mode==='ingredients'}/>}
  {mode==='food'||mode==='company'&&grocery?null:vegan?children:mode==='ingredients'?<Ingredients result={result}/>:mode==='materials'?<Materials result={result}/>:<Company result={result}/>}
  {(vegan||mode==='ingredients')&&!!menu.length&&<Rows rows={menu}/>}
  {vegan&&!!supplement.length&&<Facts result={result}/>}
  {canAsk&&<Ask key={makerQuestion(result)} result={result}/>}
  {vegan&&<div className="vg-checks">
   <div><b>{result.materials.length?'Materials':'Ingredients'}</b>{result.mixed||result.boundary||result.conflict?'Check readings':analysis.hits.length?'Animal source flagged':analysis.ambiguous.length?'Source unclear':analysis.claim?'Vegan claim only':'Unconfirmed'}</div>
   <div><b>Animal testing</b>{result.testing}</div>
  </div>}
  {origin.length>0&&<Rows rows={origin}/>}
  {!!result.glosses?.length&&<details className="vg-recalls">
   <summary>Translated terms · {result.glosses.length}</summary>
   <small>Selected words only. Check the original for context and warning language.</small>
   {result.glosses.map(n=><div key={n.meaning}>{n.word} · {n.meaning}</div>)}
  </details>}
  {mode!=='company'&&!grocery&&!live&&result.brand&&<Ownership name={result.brand}/>}
  {!live&&!result.codes.length&&<details className="vg-recalls"><summary>Check US recalls</summary>
   <small>Add a side with a barcode or a USDA lot and establishment number. Coverage is partial. Check the original notices for other products and drugs.</small>
   <AgencyLinks/>
  </details>}
 </div>;
}
