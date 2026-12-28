import {Proof,CheckedNote,RelatedEvidence,EvidenceSummary} from './Evidence.jsx';
import {archiveContext,checkedBackground,backgroundKey,currentRecords} from '../utils/reviewLedger.js';
import React,{useEffect,useState} from 'react';
import {recordLabel} from '../utils/foodGuide.js';
import {ListingEvidence} from './Catalog.jsx';
import {checkLink} from './Ownership.jsx';
import './GroceryCard.css';

const outside={target:'_blank',rel:'noreferrer noopener'};
const rules='https://www.ams.usda.gov/rules-regulations/organic/labeling';
const fish='https://www.ams.usda.gov/rules-regulations/cool/questions-answers-consumers';
let indexRequest;
function useLibrary(){
 const [data,set]=useState(null);
 useEffect(()=>{
  let active=true;
  indexRequest??=fetch('/api/v1/food-library',{credentials:'omit'}).then(async res=>{
   const body=res.ok&&await res.json();
   if(body.version!==1||!body.entries)throw Error();
   return body.entries;
  }).catch(()=>{indexRequest=null;return false});
  indexRequest.then(value=>{if(active)set(value)});
  return ()=>{active=false};
 },[]);
 return data;
}

function Evidence({guide,library}){
 const {info,ownership}=guide;
 const records=currentRecords(guide.records);
 const folder=backgroundKey(info);
 const links=currentRecords([...archiveContext(folder),...checkedBackground(folder,library?.[folder])])
   .filter(piece=>!records.some(r=>r.url===piece.url));
 const count=records.length+links.length+Number(!!ownership);
 return <details className="gro-evidence">
  <summary>Why this grade?{count?' · '+count+(count===1?' record':' records'):''}</summary>
  <EvidenceSummary direct={records.filter(r=>r.scope==='Named company')} group={records.filter(r=>r.scope==='Group context')} context={links} ownership={ownership}/>
  <p>The letter describes available company evidence. It can’t tell you whether the food is safe or nutritious.</p>
  <div className="gro-key">
   <span><b>A</b> Documented worker or grower ownership with a current maker screen.</span>
   <span><b>B</b> Company or owner traced. Important sourcing details are still unknown.</span>
   <span><b>C</b> A reviewed settlement, judgment or guilty plea directly names the company within seven years.</span>
   <span><b>?</b> Insufficient evidence. A store brand or distributor alone can’t identify the producer.</span>
  </div>
  <p>Price and package claims don’t change the grade. Neither do headlines, allegations, dismissed cases or a parent’s record. Settlements may involve no admission.</p>
  {!info?.distributor&&info?.source&&<a href={info.source.url} {...outside}>{info.source.title} ↗</a>}
  {!info?.distributor&&info?.name&&<a className="gro-company" {...outside} href={checkLink(info.retail?info.owner||info.name:[info.name,info.owner].filter(Boolean).join('\n'))}>
    {info.retail?'Research the retailer':info.owner?'Check brand and group separately':'Open company research'} ↗</a>}
  {ownership&&<CheckedNote item={ownership}/>}
  {records.map(r=><article key={r.url}>
   <b>{recordLabel(r.topic)} · {recordLabel(r.status)}</b>
   <small>{r.scope} · {r.actor}</small>
   <p>{r.summary}</p>
   <a href={r.url} {...outside}>{r.source} · {r.date} ↗</a>
   <Proof item={r}/>
  </article>)}
  <RelatedEvidence items={links}/>
  {library===false&&<p>Additional archive links are unavailable.</p>}
  {!count&&<p>No reviewed history here. Coverage is incomplete.</p>}
  <small>Past recalls cover specific products and dates. Use the package codes to check your item.</small>
 </details>;
}
function Swap({lead,brand}){
 const p=lead.product;
 return <div className="gro-swap">
  <span>Another {lead.item} option</span>
  <a href={p.offer_url||p.product} {...outside}>{p.maker} · {p.name} ↗</a>
  <details><summary>Compare makers &amp; check the listing</summary>
   <p>{p.detail}</p>
   <a href={p.proof} {...outside}>Maker disclosure ↗</a>
   <a href={checkLink([brand,p.maker].join('\n'))} {...outside}>Compare companies ↗</a>
   <ListingEvidence product={p}/>
   <small>Check ingredients and the price per unit. Local stock and savings are unconfirmed.</small>
  </details>
 </div>;
}
export default function GroceryCard({guide,compact}){
 const library=useLibrary();
 const {tier,title,reason,info,price,comparison,lead,event}=guide;
 // The existing barcode notice above already shows the primary source and lot instructions.
 if(tier==='!')return null;
 const name=info?.distributor?'Check the maker':info?.name||info?.kind||'Food check';
 return <section className="gro" aria-label="Grocery guide" data-grade={tier}>
  <div className="gro-top">
   <span className="gro-grade" aria-label={'Company grade '+tier}>{tier}</span>
   <div><span>{title}</span><h2>{name}</h2></div>
  </div>
  {!info?.distributor&&info?.owner&&<div className="gro-owner">{info.retail?'Store brand':'Brand group'} · <b>{info.owner}</b></div>}
  <p>{reason}</p>
  {event&&<a className="gro-proof" href={event.url} {...outside}>{recordLabel(event.status)} · {event.source.replace('NYC Department of Consumer and Worker Protection','NYC DCWP')} · {event.date} ↗</a>}
  {info?.claim&&<small>{info.claim} on the label. Certification unverified. <a {...outside} href={rules}>USDA label guide ↗</a></small>}
  {info?.farm&&<small>“Farm raised” describes production. Welfare standards are unverified. {info.kind==='salmon'&&<a href={fish} {...outside}>USDA guide ↗</a>}</small>}
  {!compact&&info?.kind&&<div className="gro-price">
   {price?<><b>{price.label}</b><span>{comparison||'Scan another item of the same type to compare.'}</span>
    <small>From the label. Check the price and size.</small></>:
    info.priceSeen?<span><b>Price unclear</b> · Check the size and try Snap still on one shelf tag.</span>:
    <span><b>Compare cost</b> · Add a shelf tag showing the dollar price and size.</span>}
  </div>}
  {lead&&<Swap lead={lead} brand={info.name}/>}
  <Evidence guide={guide} library={library}/>
 </section>;
}
