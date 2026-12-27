// Reviewed product references are separate from the search index, watchlist,
// government records and private import queue. A price or stock signal cannot
// promote a draft. Merchant variant IDs remain distinct from listing IDs.
import {originalReceipts} from './productReceipts.js';
import {makers,makerIdentity,supplierFor} from './makerLedger.js';
import {directFindings,sourcedBrand,isAmbiguous} from './entityEvidence.js';
import {verifiedFindings} from './verifiedFindings.js';
import {ownershipEvidence} from './ownershipEvidence.js';

const byId=new Map(makers.map(m=>[m.entity_id,m]));
const day=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))
 &&new Date(value).toISOString().startsWith(value)&&Date.parse(value)<=Date.now()+86400000;
const validSource=value=>{
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&url.pathname!=='/'}
 catch{return false}
};
export function listingKey(id,url){
 const handle=new URL(url).pathname.split('/').filter(Boolean).at(-1);
 return id+':'+handle;
}
export const receipts=originalReceipts.map(([maker_id,path,category,claim,last_verified,merchant_product_id])=>{
 const maker=byId.get(maker_id);
 const availability_url=maker.origins[0]+path;
 return {sku_id:listingKey(maker_id,availability_url),maker_id,availability_url,category,merchant_product_id,
  last_verified,material_claims:[claim],material_source:availability_url,
  labor_source:maker.labor_url,review_status:'published'};
});
const original=new Map(receipts.map(r=>[r.availability_url,r]));

// Drafts never reach the public index. Feed approvals also bind the exact
// specification and the subset of eligible merchant variant IDs.
export function reviewedListing(p){
 const maker=makerIdentity(p.maker);
 if(!maker||p.review_status!=='published'||p.maker_id!==maker.entity_id||!validSource(p.product)||p.product!==p.availability_url)return;
 return {sku_id:listingKey(maker.entity_id,p.product),maker_id:maker.entity_id,category:p.category,
  availability_url:p.product,material_source:p.product,material_claims:p.material_claims,
  labor_source:p.labor_source,review_status:p.review_status,last_verified:p.last_verified,
  merchant_product_id:String(p.merchant_product_id||''),
  ...(p.verification&&{verification:p.verification,eligible_variants:p.eligible_variants,specification:p.specification})};
}
export function validListing(row,maker=byId.get(row?.maker_id)){
 return !!(row?.review_status==='published'&&maker?.review_status==='verified'&&
  row.maker_id===maker.entity_id&&day(row.last_verified)&&day(maker.checked)&&
  validSource(row.availability_url)&&maker.origins.includes(new URL(row.availability_url).origin)&&
  row.sku_id===listingKey(row.maker_id,row.availability_url)&&
  ['apparel','food','household','other'].includes(row.category)&&
  row.material_source===row.availability_url&&row.labor_source===maker.labor_url&&validSource(row.labor_source)&&
  Array.isArray(row.material_claims)&&row.material_claims.length&&
  row.material_claims.every(s=>typeof s==='string'&&s.trim())&&
  (row.verification===undefined||(row.verification==='feed'&&/^[a-f0-9]{64}$/.test(row.specification)&&
   row.merchant_product_id&&Array.isArray(row.eligible_variants)&&row.eligible_variants.length&&
   row.eligible_variants.every(id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id))&&
   new Set(row.eligible_variants).size===row.eligible_variants.length))&&
  (row.merchant_product_id===undefined||/^[1-9]\d+$/.test(row.merchant_product_id)));
}
export function publishedIndex(products,{additional=false}={}){
 return products.flatMap(p=>{
  if(p.review_status&&p.review_status!=='published')return [];
  const receipt=additional?reviewedListing(p):original.get(p.product);
  if(!validListing(receipt)||byId.get(receipt.maker_id).name!==p.maker)return [];
  return [{...p,...receipt}];
 });
}

// Screen owners and production partners independently. A matching record
// holds the suggestion without assigning another party’s action to the maker.
export function screeningIds(p){
 const maker=byId.get(p.maker_id);
 return [...new Set([p.maker_id,supplierFor(p)?.entity_id,...(maker?.related||[]).map(r=>r.entity_id),...(maker?.screen_only||[])].filter(Boolean))];
}
export function makerCheck(maker,findings=verifiedFindings,relationships=ownershipEvidence){
 const owner=sourcedBrand(maker.name,relationships);
 const same=owner?.slug===maker.entity_id||!owner?.slug;
 const actions=directFindings(maker.entity_id,findings);
 return {entity_id:maker.entity_id,group:same?owner?.group||'':'',actions,
  // A positive match is held for editorial review, never scored as guilt.
  hold:!!maker.publication_hold||!same||(maker.related||[]).some(r=>
   directFindings(r.entity_id,findings).some(f=>f.disposition!=='dismissed'))||actions.some(f=>!['dismissed','recall'].includes(f.disposition))};
}
export const CHECK_TTL=24*60*60*1000;
export function fresh(iso,now=Date.now()){
 const age=now-Date.parse(iso);
 return Number.isFinite(age)&&age>=-300000&&age<CHECK_TTL;
}
export function checkStatus(signal,now=Date.now()){
 const available=signal?.availability;
 const recall=signal?.recall;
 // Negative evidence persists even when a later retrieval fails.
 if(['sold_out','gone','review'].includes(available)||recall==='review'||signal?.link==='gone')return null;
 const stock=available==='available'&&signal.link==='reachable'&&fresh(signal.checked_at,now);
 const screened=recall==='no_match'&&['cpsc','openfda'].includes(signal.recall_source)&&
  !!signal.recall_since&&fresh(signal.recall_checked_at,now);
 return {stock,screened,nearby:stock&&screened};
}
// Undefined means a local editorial preview or test. The public app passes
// a snapshot or null. No recommendations if the publication list is unavailable.
export function candidate(p,brand,policy,now=Date.now()){
 if(!validListing(p)||p.availability_url!==p.product||!byId.has(p.maker_id))return;
 const maker=byId.get(p.maker_id);
 if(maker.name!==p.maker||makerIdentity(brand)===maker)return;
 const relationships=policy?.relationships||ownershipEvidence;
 const check=makerCheck(maker,policy?.findings||verifiedFindings,relationships);
 if(check.hold||check.actions.some(f=>f.disposition==='recall'&&f.item_ids?.includes(p.sku_id)))return;
 const supplier=supplierFor(p);
 const treasury=nameScreen(policy?.treasury,maker.entity_id,now);
 if(maker.related?.some(r=>r.name.toLowerCase()===String(brand).trim().toLowerCase()))return;
 const screens=screeningIds(p).map(id=>nameScreen(policy?.treasury,id,now));
 if(screens.some(v=>v==='review'||v==='possible'))return;
 if(supplier&&directFindings(supplier.entity_id,policy?.findings||verifiedFindings).some(f=>f.disposition!=='dismissed'))return;
 if(check.group&&!isAmbiguous(brand)&&sourcedBrand(brand,relationships)?.group===check.group)return;
 const item=policy?.items?.[p.sku_id];
 if(policy!==undefined&&(!validListing(item)||!item.status||item.maker_id!==p.maker_id||
    item.verification!==p.verification||item.specification!==p.specification||item.category!==p.category||
    item.merchant_product_id!==p.merchant_product_id||item.last_verified!==p.last_verified||JSON.stringify(item.material_claims)!==JSON.stringify(p.material_claims)||
    item.availability_url!==p.availability_url||item.sku_id!==p.sku_id))return;
 const status=item?.status;
 const flags=checkStatus(status,now);
 if(!flags)return;
 let offer_url;
 if(p.verification==='feed'&&policy!==undefined){
  if(!flags.nearby||screens.some(v=>v!=='no_match')||status.product_id!==p.merchant_product_id||
   status.recall_source!==(p.category==='food'?'openfda':'cpsc')||!Array.isArray(status.available_variants))return;
  const id=p.eligible_variants.find(v=>item.eligible_variants.includes(v)&&status.available_variants.includes(v));
  if(!id)return;
  const link=new URL(p.product);
  link.searchParams.set('variant',id);
  offer_url=link.href;
 }
 return {...p,offer_url,check:{...flags,status,treasury,treasuryDate:policy?.treasury?.checked_at,group:check.group,recordCount:check.actions.length}};
}

// The limited name screen is separate from the action ledger. A possible
// match requires identity review before any claim or recommendation.
export function nameScreen(data,id,now=Date.now()){
 if(!data||!id||!data.checked_ids?.includes(id))return 'unknown';
 if(data.reviews?.includes(id))return 'review';
 if(data.possible?.includes(id))return 'possible';
 return data.status==='ok'&&fresh(data.checked_at,now)?'no_match':'unknown';
}
export function companyScreen(row,policy){
 const treasury=policy?.treasury;
 const names=[];
 if(row.group)names.push(['brand:'+row.family.brand,row.family.brand]);
 if(row.maker)names.push([row.maker.entity_id,row.maker.name]);
 if(row.issuer)names.push(['issuer:'+row.filingId,row.issuer.name]);
 for(const f of row.findings)names.push(['party:'+f.entity_id,f.entity]);
 return names.filter(([id])=>treasury?.checked_ids?.includes(id))
  .map(([id,name])=>({name,result:nameScreen(treasury,id)}));
}
