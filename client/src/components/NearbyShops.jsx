import React,{useEffect,useRef,useState} from 'react';
import {validPoint,directions,pickupSource,milesLabel,nearbyResale,nearestShops,nearbyRetail} from '../utils/nearbyGarments.js';
import snapshot from '../utils/resale.json.gz?url';

const external={target:'_blank',rel:'noopener noreferrer'};
async function loadResale(point,signal){
 // One identical download worldwide. Do not query a remote service by location.
 const response=await fetch(snapshot,{signal});
 if(!response.ok)throw Error('Shop directory unavailable');
 const bytes=await response.arrayBuffer();
 const stream=new Blob([bytes]).stream();
 const gzip=new Uint8Array(bytes)[0]===31;
 const data=await new Response(gzip?stream.pipeThrough(new DecompressionStream('gzip')):stream).json();
 return nearbyResale(point,data.rows);
}

export function useNearby(visible,products){
 const [state,set]=useState({}),request=useRef();
 function clear(){
  request.current?.abort();set({});
 }
 useEffect(()=>{
  if(!visible)clear();
  return ()=>request.current?.abort();
 },[visible]);
 function locate(){
  request.current?.abort();
  request.current=new AbortController();
  const {signal}=request.current;
  set({loading:true});
  function fail(error){
   if(!signal.aborted)set({error:error?.code===1?'Location access is off. You can allow it in browser settings.':'Location unavailable. Try again where your phone can get a signal.'});
  }
  if(!navigator.geolocation){fail();return}
  try{
   navigator.geolocation.getCurrentPosition(async({coords})=>{
    if(signal.aborted)return;
    const point={lat:coords.latitude,lng:coords.longitude};
    if(!validPoint(point)){fail();return}
    const estimate=coords.accuracy>500;
    set({point,estimate,loading:true});
    try{
     const resale=await loadResale(point,signal);
     if(!signal.aborted)set({point,estimate,resale});
    }catch{
     if(!signal.aborted)set({point,estimate,error:'Couldn’t load the resale directory. Retail listings still work.'});
    }
   },fail,{enableHighAccuracy:true,maximumAge:0,timeout:12000});
  }catch{fail()}
 }
 const retail=state.point?nearbyRetail(state.point,products):[];
 return {...state,locate,clear,retail};
}

function StoreLinks({shop}){
 return <div className="shop-links">
  <a href={directions(shop)} {...external}>Directions ↗</a>
  {shop.phone&&<a href={'tel:'+shop.phone}>Call shop</a>}
  <a href={shop.source} {...external}>{shop.osmId?'Map listing':shop.pickup?'Pickup details':'Store source'} ↗</a>
 </div>;
}
export function ProductLocation({retail,product}){
 const shop=retail.find(s=>s.maker===product.maker&&(!s.pickup||s.variantIds.includes(product.variantId)));
 if(!shop)return null;
 return <aside className="item-location">
  <strong>{milesLabel(shop.miles)} · {shop.name}</strong>
  <small>{shop.pickup?'Order pickup listed for this color. Confirm size and timing at checkout.':'Lists this brand. Call to check this item and size.'}</small>
  <StoreLinks shop={shop.pickup?{...shop,source:pickupSource(product.variantId)}:shop}/>
 </aside>;
}

export default function NearbyShops({location}){
 const {locate,clear,loading,error,point,estimate,retail,resale=[]}=location;
 const [more,setMore]=useState(false);
 const shops=nearestShops(retail,resale);
 const within=shops.filter(s=>s.miles<=25);
 const visible=more?shops.slice(0,15):within.slice(0,3);
 return <section className="nearby" aria-label="Nearby clothing shops">
  <div className="lens-topline">
   {point?<h2>Nearby shops</h2>:<button className="lens-btn" disabled={loading} onClick={locate}>{loading?'Locating…':'Find nearby shops'}</button>}
   {(point||loading)&&<div className="lens-actions">
    {point&&!loading&&<button className="lens-link" onClick={locate}>Refresh</button>}
    <button className="lens-link" onClick={()=>{setMore(false);clear()}}>{point?'Clear location':'Cancel'}</button>
   </div>}
  </div>
  {!point&&!loading&&!error&&<small>Uses your location once. Distances are calculated on this device.</small>}
  <div role="status">{error&&<p>{error}</p>}{loading&&point&&<p>Checking nearby resale shops…</p>}</div>
  {point&&<>
   <small>{estimate?'Location accuracy is low. ':''}Approximate straight-line distances. Check stock before going.</small>
   {visible.length>0?<ol>{visible.map(shop=><li key={shop.source}>
    <div className="shop-title"><strong>{shop.name}</strong><b>{milesLabel(shop.miles)}</b></div>
    {shop.address&&<small>{shop.address}</small>}
    <span>{shop.osmId?(shop.category==='clothes'?'Secondhand clothing · selection varies':(shop.category==='charity'?'Charity shop':'Resale shop')+' · clothing unconfirmed'):
     shop.pickup?'Order pickup listed · '+shop.product.name+' · check your size':shop.maker+' retailer · item unconfirmed'}</span>
    <StoreLinks shop={shop}/>
   </li>)}</ol>:!loading&&<p>No listed locations within 25 miles.</p>}
   {shops.length>Math.min(3,within.length)&&<button className="lens-link" onClick={()=>setMore(!more)}>{more?'Show fewer shops':'Show more shops · up to 100 mi'}</button>}
   <small>Resale shops are leads, not screened companies. Dec 27, 2026 · <a {...external} href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href={snapshot} download="resale.json.gz">ODbL data</a></small>
  </>}
  {(error||point&&!loading&&!shops.length)&&<a {...external} href="https://www.google.com/maps/search/?api=1&query=secondhand+clothing+near+me">Search for secondhand clothing in Maps ↗</a>}
 </section>
}
