import {useCatalog,CatalogMessage,ListingEvidence} from './Catalog.jsx';
import {checkLink} from './Ownership.jsx';
import React, {useId,useState,useEffect} from 'react';
import {catalog,suggestions,themes} from '../utils/scanCatalog.js';

const linkAttrs={target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'};
const styles=`
.easwap{font:14px/1.48 system-ui,sans-serif;color:#f0ebdf;text-align:left;min-width:0;overflow-wrap:anywhere;padding:18px 0 4px}
.easwap *{box-sizing:border-box}
.easwap h3{font:normal 24px/1.25 Georgia,serif;color:#fff3d6;margin:0 0 10px}
.easwap p,.easwap label,.easwap small{color:#c6c4bc;font:14px/1.44 system-ui,sans-serif;margin:7px 0}
.easwap label{display:block;font-weight:600}
.easwap input[type=search]{width:100%;min-width:0;display:block;padding:11px 12px;min-height:45px;font:16px system-ui,sans-serif;background:#1b1a18!important;color:#f9f3e6!important;border:1px solid #625a4c!important;border-radius:7px!important}
.easwap .eaex,.easwap .easites,.easwap .ealinks{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-top:8px}
.easwap .eaex button,.easwap .easites a,.easwap .ealinks a{background:#211f1a;color:#ffd182;border:1px solid #534733;text-decoration:none;border-radius:7px;padding:9px 11px;min-height:42px;font:540 14px/1.4 system-ui,sans-serif;display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer}
.easwap .eaex button{color:#e4e1d9;background:transparent;border-color:#44413c}
.easwap .easites a:hover,.easwap .ealinks a:hover,.easwap .eaex button:hover{border-color:#f3b859}
.easwap :focus-visible{outline:2px solid #f3b859!important;outline-offset:3px}
.easwap .eamaker{padding:13px 0 8px;margin:10px 0 0;border-top:1px solid #3a3834}
.easwap .eamaker strong{display:block;color:#fff0d2;font:600 16px/1.4 system-ui,sans-serif}
.easwap .eamaker .ealinks a:last-child{background:none;border:0;text-decoration:underline;text-underline-offset:4px}
.easwap .eafine{font-size:13px;color:#bdb8ad}
.easwap .eaex button[aria-pressed=true]{color:#171411;background:#ffca74;border-color:#ffca74}
.easwap .eameta{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:6px 0}
.easwap .eameta small{font-size:12px;background:#23302b;color:#b9e5ce;border-radius:6px;padding:4px 8px;margin:0}
.easwap .eamaker small.eashared{display:block;color:#ffd897}
.easwap .eamaker{padding:17px 0 14px}
.easwap .eamaker a:first-child{font-weight:600}
.easwap .eaflag{display:flex;gap:9px;align-items:center;cursor:pointer;margin:14px 0 0}
.easwap .eaflag input{width:19px;height:19px;accent-color:#ffca74;cursor:pointer}
.easwap h4{font:600 14px system-ui,sans-serif;letter-spacing:.02em;margin:18px 0 4px}
`;

export default function ScanAlternatives({item='',onChange,brand,profile}){
  const policy=useCatalog();
  const uid=useId();
  const [topic,setTopic]=useState(''),[outsideOnly,setOutsideOnly]=useState(false);
  const query=String(item||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
  const ready=query.length>=2 && /[\p{L}\p{N}]/u.test(query);
  const ideas=/starbucks|dunkin|coffee/i.test(brand||'')?['Coffee','French roast coffee','Ceramic cup','Reusable mug']:
    /nike|adidas|puma|under armour|lululemon/i.test(brand||'')?['Sneakers','Cotton tee','Black hoodie','Sweatshirt']:
    /target|walmart/i.test(brand||'')?['Canvas tote bag','Denim jacket','Cotton tee','Coffee']:
    ['Denim jacket','Cotton tee','Black hoodie','Coffee'];
  const active=catalog.filter(p=>policy?.items?.[p.sku_id]);
  const all=ready?suggestions(query,brand||profile?.brand_name,policy):[];
  const [limit,setLimit]=useState(6);
  useEffect(()=>setLimit(6),[query,topic,outsideOnly,brand]);
  const makers=all.filter(m=>(!topic||m.focus.includes(topic))&&(!outsideOnly||m.source));
  // URLSearchParams keeps user-entered text inside the intended query parameter.
  const find=(base,q,key='q')=>base+'?'+new URLSearchParams({[key]:q}).toString();
  const search='https://www.google.com/search';
  const sites=ready?[
    ['Etsy',find('https://www.etsy.com/search',query)],
    ['Pinterest ideas',find('https://www.pinterest.com/search/pins/',query)],
    ['Big Cartel via Google',find(search,'site:bigcartel.com '+query)],
    ['Maker shops via Google',find(search,query+' "made by" "shop" -site:amazon.com -site:etsy.com')],
    ['Shopify via Google',find(search,query+' "powered by Shopify"')],
    ['Secondhand on eBay',find('https://www.ebay.com/sch/i.html','preowned '+query,'_nkw')],
  ]:[];
  return <section className="easwap" aria-labelledby={uid+'heading'}>
    <style>{styles}</style>
    <h3 id={uid+'heading'}>Find alternatives</h3>
    {active.length>0&&<p className="eafine">{active.length} listings from {new Set(active.map(m=>m.maker)).size} makers · Check each product for current stock.</p>}
    <label htmlFor={uid}>Describe the item, cut, color or material</label>
    <input type="search" id={uid} autoComplete="off" value={item||''} maxLength={120}
      placeholder="e.g. black varsity jacket" onChange={e=>onChange(e.target.value)} />
    {!ready && <div className="eaex">{[...ideas,'Linen shirt','Kids T-shirt','Dark roast coffee','Organic cotton dress','Stain remover']
      .filter(t=>!policy?.items||suggestions(t,brand||profile?.brand_name,policy).length).map(t=>
      <button type="button" key={t} onClick={()=>onChange(t)}>{t}</button>)}</div>}
    {ready && <>
      {all.length>0&&<>
        <h4>What would you like to check?</h4>
        <div className="eaex" role="group" aria-label="Filter by evidence topic">
          <button type="button" aria-pressed={!topic} onClick={()=>setTopic('')}>All topics</button>
          {Object.entries(themes).map(([k,label])=><button type="button" key={k} aria-pressed={topic===k} onClick={()=>setTopic(topic===k?'':k)}>{label}</button>)}
        </div>
        <label className="eaflag"><input type="checkbox" checked={outsideOnly} onChange={e=>setOutsideOnly(e.target.checked)}/> Only show makers with an outside source</label>
      </>}
      <CatalogMessage/>
      {policy?.items&&<h4 aria-live="polite">{makers.length?makers.length+(makers.length===1?' product to compare':' products to compare'):all.length?'No examples match these filters':'No direct maker match in this collection'}</h4>}
      {!makers.length&&all.length>0&&<div className="eaex"><button onClick={()=>{setTopic('');setOutsideOnly(false)}}>Clear filters</button></div>}
      {!!makers.length&&<p className="eafine">Sorted by matching details, then reported stock. Topics show what the sources discuss. An organization’s certification may not cover this product, its factory or its workers.</p>}
      {makers.slice(0,limit).map(m=><div key={m.product} className="eamaker">
        <strong>{m.maker} · {m.name}</strong>
        {m.hits.length>0&&<small className="eashared">Shared details · {m.hits.join(', ')}</small>}
        <div className="eameta">{m.focus.map(k=><small key={k}>{themes[k]}</small>)}</div>
        <p>{m.detail}</p>
        <ListingEvidence product={m}/>
        <div className="ealinks">
          <a href={m.offer_url||m.product} {...linkAttrs}>View product ↗</a>
          <a href={m.proof} {...linkAttrs}>Maker disclosure ↗</a>
          <a href={checkLink(m.maker)} {...linkAttrs}>Check maker ↗</a>
          {m.source&&<a href={m.source[1]} {...linkAttrs}>{m.source[0]} ↗</a>}
        </div>
      </div>)}
      {limit<makers.length&&<div className="eaex">
        <button type="button" onClick={()=>setLimit(n=>n+6)}>Show {Math.min(6,makers.length-limit)} more</button>
        <small>{limit} of {makers.length} products</small>
      </div>}
      <h4>Search other shops and ideas</h4>
      <p className="eafine">Opening a search sends the terms above to that site. These links never include your photo. Sellers have no ethical rating here.</p>
      <div className="easites">{sites.map(([name,href])=><a href={href} key={name} {...linkAttrs}>{name} ↗</a>)}</div>
    </>}
  </section>;
}


