import {haversineDistanceMiles} from './geoDistance.js';
import {garmentStores} from './garmentStores.js';

export function validPoint({lat,lng}){
 return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
}
export function milesLabel(miles){
 return miles<.1?'< 0.1 mi':miles.toFixed(1)+' mi';
}
export function directions(shop){
 // Specify only the destination. No customer coordinates or scan details in URLs.
 const target=shop.osmId?shop.lat+','+shop.lng:shop.address;
 return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(target);
}
export function nearbyResale(point,rows){
 if(!validPoint(point))return [];
 const nearby=[];
 for(const [osmId,lat,lng,name,category,address] of rows){
  if(Math.abs(lat-point.lat)>1.5||!validPoint({lat,lng}))continue;
  const miles=haversineDistanceMiles(point.lat,point.lng,lat,lng);
  if(miles>100)continue;
  const source='https://www.openstreetmap.org/'+(osmId.startsWith('n')?'node/':'way/')+osmId.slice(1);
  nearby.push({osmId,name,lat,lng,category,address,source,miles});
 }
 return nearby.sort((a,b)=>a.miles-b.miles).filter((s,i,all)=>
  !all.slice(Math.max(0,i-6),i).some(t=>t.name===s.name&&haversineDistanceMiles(s.lat,s.lng,t.lat,t.lng)<.05));
}
export function pickupSource(variantId){
 return 'https://goexapparel.com/variants/'+variantId+'/?section_id=pickup-availability';
}
export function nearbyRetail(point,products){
 if(!validPoint(point))return [];
 const nearby=[];
 for(const store of garmentStores){
  const miles=haversineDistanceMiles(point.lat,point.lng,store.lat,store.lng);
  if(miles>100)continue;
  const product=products.find(p=>store.maker===p.maker&&(!store.variantIds||store.variantIds.includes(p.variantId)));
  if(!product)continue;
  const pickup=!!store.variantIds;
  const source=pickup?pickupSource(product.variantId):store.source;
  nearby.push({...store,miles,pickup,source,product});
 }
 return nearby.sort((a,b)=>a.miles-b.miles);
}
export function nearestShops(retail,resale){
 const sorted=[...retail,...resale].sort((a,b)=>a.miles-b.miles);
 const unique=new Map();
 for(const shop of sorted){
  const key=shop.osmId||shop.address;
  if(!unique.has(key))unique.set(key,shop);
 }
 return [...unique.values()];
}
