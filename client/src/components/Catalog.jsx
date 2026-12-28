import {companyScreen,validListing} from '../utils/productLedger.js';
import React,{createContext,useContext,useEffect,useState} from 'react';
import {makerIdentity,supplierFor} from '../utils/makerLedger.js';
import {ownershipProof} from '../utils/reviewLedger.js';
import {CheckedNote} from './Evidence.jsx';

const Context=createContext(null);
export const useCatalog=()=>useContext(Context);
const outside={target:'_blank',rel:'noopener noreferrer'};
const date=iso=>iso?.slice(0,10);
export function CatalogProvider({children}){
 const [snapshot,show]=useState(null);
 useEffect(()=>{
  let request;
  async function refresh(){
   if(request)return;
   request=new AbortController();
   try{
    const response=await fetch('/api/v1/catalog',{signal:request.signal,cache:'no-store'});
    const data=response.ok?await response.json():null;
    if(!request.signal.aborted)show(data?.version===1&&data.items?data:{error:true});
   }catch{if(!request.signal.aborted)show({error:true})}
   finally{request=null}
  }
  void refresh();
  const visible=()=>{if(!document.hidden)void refresh()};
  document.addEventListener('visibilitychange',visible);
  const timer=setInterval(refresh,15*60000);
  return ()=>{request?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)};
 },[]);
 return <Context.Provider value={snapshot}>{children}</Context.Provider>;
}

export function CatalogMessage(){
 const snapshot=useCatalog();
 if(snapshot?.items)return null;
 return <small role="status">{snapshot?'Product checks are unavailable. Reload to retry.':'Checking product records…'}</small>;
}

const ofac='https://ofac.treasury.gov/faqs/topic/1591';
const resultText={
 no_match:'No match found in the names screened',
 possible:'Similar name. Confirm the identity and identifiers',
 review:'Possible name overlap. Verify identifiers before drawing conclusions',
 unknown:'Current check unavailable'
};
export function CompanyScreen({row,policy}){
 const checks=companyScreen(row,policy);
 if(!checks.length)return null;
 const review=checks.some(c=>['review','possible'].includes(c.result));
 return <details className="pr-screen" open={review||undefined}>
  <summary>{review?'Review name overlap':'US Treasury name check'} · {date(policy.treasury.checked_at)}</summary>
  {checks.map(({name,result},i)=><small key={i}>{name} · {resultText[result]}</small>)}
  <small>Checks selected names, aliases and close spellings against US SDN organizations. A similar name can belong to a different entity. Ownership and other sanctions lists require separate review. <a href={ofac} {...outside}>OFAC guidance ↗</a></small>
 </details>;
}

export function ListingEvidence({product:p}){
 const maker=makerIdentity(p?.maker);
 if(!maker||maker.name!==p.maker||!p.check||p.product!==p.availability_url||!validListing(p,maker))
  return <small>We couldn’t confirm the maker for this listing. Check the seller’s product page.</small>;
 const {stock,screened,status,group,recordCount}=p.check;
 const ownership=ownershipProof(maker);
 const supplier=supplierFor(p);
 const fda=p.category==='food';
 const url=fda?'https://open.fda.gov/apis/food/enforcement/':'https://www.cpsc.gov/Recalls';
 return <div className="ea-listing">
  <div className="ea-badges"><span>Maker · storefront checked</span><span>Item · seller claim</span></div>
  <span className={stock?'ea-online':''}>{stock?'Online stock reported · '+date(status.checked_at):'Online stock unconfirmed'}</span>
  <details>
   <summary>Item and maker evidence</summary>
   <p><b>Item · seller claim</b> {p.material_claims.join(' · ')}. <a href={p.material_source} {...outside}>Listing checked {p.last_verified} ↗</a></p>
   <p><b>Maker · {maker.name}</b> Storefront checked {maker.checked}. {group?'Documented group · '+group+'.':maker.ownership_note?'':'Corporate group unconfirmed.'} {recordCount?recordCount+' selected record(s).':'No direct match in selected company records.'}</p>
   {ownership?<><b>{ownership.source===maker.name?'Maker’s own statement':'Outside source · '+ownership.source}</b>
    <CheckedNote item={ownership}/>
    <p>This passage covers the cooperative. The seller supplies the product details. Working conditions for this item remain unverified.</p>
   </>:<>
    {maker.ownership_note&&<p><b>Ownership</b> {maker.ownership_note} <a href={maker.ownership_url} {...outside}>Source ↗</a></p>}
    <p><a href={p.labor_source} {...outside}>{maker.labor_scope} ↗</a> Maker or supplier evidence only. Labor conditions for this item remain unverified.</p>
   </>}
   {supplier&&<p><b>Production partner</b> The merchant feed names <a href={supplier.source} {...outside}>{supplier.name} ↗</a>. The specific factory remains unconfirmed.</p>}
   <p><b>US Treasury · name check</b> {resultText[p.check.treasury]}{p.check.treasuryDate?' · '+date(p.check.treasuryDate):''}. <a href={ofac} {...outside}>Limits of name checks ↗</a></p>
   <p><b>US recall screen</b> {screened?'No match found from '+status.recall_since+' through '+date(status.recall_checked_at)+'.':'Current check unavailable.'} Check the exact model or lot with <a href={url} {...outside}>{fda?'FDA food enforcement':'CPSC'} ↗</a></p>
   {status?.history_since&&<p><b>Earlier US recalls</b> {status.history==='possible'?
    <><a href={status.history_url} {...outside}>{status.history_count} possible match{status.history_count===1?'':'es'} · {status.history_date} ↗</a>. Confirm the product and lot. </>:
    status.history==='no_match'?'No match found. ':'Check unavailable. '}{status.history_since} through {status.history_until}. Earlier reports are shown for context.</p>}
   {p.verification==='feed'&&<p>Matched automatically to the seller’s product ID and available options. The seller supplies the product details. Check your exact selection before purchase.</p>}
   <p>Sources can miss records. Verify the size, variant and stock with the shop.</p>
  </details>
 </div>;
}
