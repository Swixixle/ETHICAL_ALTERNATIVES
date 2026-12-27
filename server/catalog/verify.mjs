import {makerIntake} from '../../client/src/utils/makerIntake.js';
// Offline promotion gate. No storefront, SKU, URL or claim supplied by a
// client can reach this code. The import and its independent replay must agree.
import {parsePage,storefront} from './import.mjs';
import {specification} from './monitor.mjs';
import {inventory} from './inventory.mjs';
import {apparelEvidence} from './apparel.mjs';
import {goodsEvidence} from './goods.mjs';
import {fresh,screeningIds,checkStatus,nameScreen,candidate,publishedIndex} from '../../client/src/utils/productLedger.js';

const apparel=new Set([...makerIntake.filter(m=>m.category==='apparel').map(m=>m.entity_id),'known-supply','goex-apparel','harvest-and-mill','faherty']);
const category=m=>apparel.has(m)?'apparel':m==='meliora-cleaning-products'?'household':makerIntake.find(x=>x.entity_id===m)?.category||'food';
const decide=(verdict,reason)=>({verdict,reason});
const human=reason=>decide('review',reason);
const retry=reason=>decide('retry',reason);
const exclude=reason=>decide('excluded',reason);
const fieldKeys=['maker_id','sku_id','storefront_id','product_id','merchant_product_id','merchant_variant_id','title','variant','vendor','availability_url','merchant_sku'];

export function simpleApparelOptions(product){
 const options=product.options;
 if(!Array.isArray(options)||!options.length||options.length>3)return false;
 const names=options.map(o=>String(o.name).trim().toLowerCase());
 if(new Set(names).size!==options.length)return false;
 return options.every((o,i)=>{
  const name=names[i];
  if(!o.values?.length||o.position!==i+1||product.variants.some(v=>!o.values.includes(v['option'+o.position])))return false;
  if(name==='title')return product.variants.length===1&&o.values.length===1&&o.values[0]==='Default Title';
  if((name==='size'||name==='bra size')&&/\bbra\b/i.test(product.title)&&o.values.every(v=>/^3[2468](?:ab|bc|cd)$/i.test(v)))return true;
  if(name==='size'||name==='inseam')return o.values.every(v=>/^(?:\d{1,2}(?:["t]|x{1,2}l?)?|x{0,4}[sml]t?|m[et]|lg|sm|os|o\/s|(?:x{1,3}-?)?(?:small|medium|large))(?:\/(?:\d{1,2}|\d?x{0,3}[sml]))?$/i.test(v));
  return /^colou?r$/.test(name)&&o.values.every(v=>typeof v==='string'&&v.length<=100&&v.trim()&&
   !/%|\b(?:fabric|blend|cotton|wool|linen|nylon|polyester|silk|organic|certified|gots|recycled|made in|fair trade|hemp|leather)\b/i.test(v));
 });
}

// Replay the import normalizer on the newly fetched page, including the
// approved vendor labels. Never choose the first of two competing parents.
export function prepare(queue,{feeds,sources},existing=inventory){
 if(queue.summary.source!=='merchant_feed')throw Error('Live merchant receipts required');
 const groups=new Map(),index=new Map(),seen=new Map(),pages=new Map();
 for(const r of queue.drafts){
  const k=r.product_id;
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(r);
 }
 for(const [key,s] of Object.entries(sources)){
  const receipt=queue.receipts.find(r=>r.id===key);
  if(s.url!==receipt?.source_url||!s.sha256?.match(/^[a-f0-9]{64}$/))throw Error('Unbound replay receipt');
  for(const id of s.product_ids)pages.set(receipt.storefront_id+':'+id,s);
 }
 for(const [m,products] of Object.entries(feeds)){
  const store=storefront(m);
  parsePage(store,products,{},seen,{});
  for(const p of products){
   const id=m+':'+p.id;
   index.set(id,index.has(id)?null:p);
  }
 }
 const jobs=[];
 for(const [product_id,rows] of groups){
  const r=rows[0],{maker_id,merchant_product_id}=r;
  const {maker,origin}=storefront(maker_id);
  const key=maker_id+':'+merchant_product_id;
  const raw=index.get(key),s=pages.get(key);
  const previous=existing.find(x=>x.sku_id===product_id||x.maker_id===maker_id&&x.merchant_product_id===merchant_product_id);
  const url=raw&&/^[a-z0-9][a-z0-9_-]{0,239}$/.test(raw.handle)?origin+'/products/'+raw.handle:origin;
  const row={maker_id,maker:maker.name,product_id,merchant_product_id,title:r.title,url,variant_count:rows.length,
   source:s&&{url:s.url,checked_at:s.checked_at,sha256:s.sha256},variant_ids:rows.map(r=>r.merchant_variant_id)};
  const job={row,raw,maker,previous};
  jobs.push(job);
  if(raw===null){job.stop=human('duplicate_merchant_id');continue}
  if(!raw||!s){job.stop=retry('feed_page_changed');continue}
  if(rows.length!==raw.variants?.length||new Set(row.variant_ids).size!==rows.length||
     rows.some(v=>v.merchant_product_id!==merchant_product_id||fieldKeys.some(k=>seen.get(v.sku_id)?.[k]!==v[k]))){
   job.stop=human('identity_or_variant_changed');continue
  }
  if(previous&&(previous.sku_id!==product_id||previous.merchant_product_id!==merchant_product_id)){
   job.stop=human('changed_listing_id');continue
  }
  const available=raw.variants.filter(v=>v.available===true);
  if(!available.length){
   job.stop=raw.variants.every(v=>v.available===false)?exclude('sold_out'):retry('availability_unknown');
   continue
  }
  job.target={sku_id:product_id,maker_id,maker:maker.name,category:category(maker_id),name:raw.title,
   origins:maker.origins,aliases:maker.aliases,availability_url:url,product_id:merchant_product_id,track_specification:true};
  if(previous&&previous.verification!=='feed')continue;
  if(/^(?:earrings|bracelets|necklaces|rings|gifts|jewelry gift bag|bookmarks|candle|box|merch)$/i.test(raw.product_type)||
     /\b(?:sample|sampler|gift box|mugs?|matcha bowl|hats?|tea tumblers?|cold brew filter)\b/i.test(raw.title)&&!apparel.has(maker_id)){
   job.stop=exclude('unsupported_goods');continue
  }
  if(apparel.has(maker_id)&&/\b(?:tote|notebook|swatch card|dog tank|sample pack|blanket|slipper)\b/i.test(raw.title)){
   job.stop=exclude('unsupported_goods');continue
  }
  const description=String(raw.body_html||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
  const partner=raw.title.match(/.{0,30}\s+x\s+.{1,70}/i)||description.match(/\b(?:in collaboration with|in partnership with|manufactured by|produced by)\b.{0,100}/i);
  if(partner){
   row.evidence=partner[0];job.stop=human('confirm_partner_identity');continue
  }
  if(/\b(?:origin|certification|fabric|material|made in)\b.{0,60}\b(?:may vary|varies by|depending on|depends on)\b/i.test(description)){
   job.stop=human('variant_dependent');continue
  }
  job.claim=apparel.has(maker_id)?apparelEvidence(raw,maker_id):goodsEvidence(raw,maker_id);
  if(job.claim.evidence)row.evidence=job.claim.evidence;
  if(job.claim.material_claims)row.material_claims=job.claim.material_claims;
 }
 return jobs;
}

export function evaluate(job,status,treasury,now=Date.now()){
 const {row,stop,previous,claim,raw,maker,target}=job;
 if(stop)return stop;
 if(!fresh(row.source.checked_at,now))return retry('new_feed_required');
 const names=screeningIds(row).map(id=>nameScreen(treasury,id,now));
 if(names.includes('review')||names.includes('possible'))return human('verify_organization_identity');
 if(status?.recall==='review')return human('possible_active_recall');
 if(status?.availability==='review'||(status?.product_id&&status.product_id!==row.merchant_product_id))return human('changed_listing_id');
 if(status?.link==='gone'||status?.availability==='gone')return exclude('broken_link');
 if(status?.availability==='sold_out')return exclude('sold_out');
 if(claim?.unsupported)return exclude(claim.reason);
 if(claim?.reason){
  if(['missing_material_spec','missing_composition'].includes(claim.reason))return decide('waiting',claim.reason);
  return human(claim.reason);
 }
 if(target.category==='apparel'&&claim&&!simpleApparelOptions(raw))return human('variant_dependent');
 if(maker.publication_hold)return human('maker_review');
 if(names.includes('unknown'))return retry('organization_check_due');
 const flags=checkStatus(status,now);
 if(!flags?.stock||!status?.product_id||!status.available_variants?.length)return retry('stock_check_due');
 if(!flags.screened||status.recall_source!==(target.category==='food'?'openfda':'cpsc'))return retry('recall_check_due');
 if(previous&&previous.verification!=='feed')return candidate(previous,'')?decide('existing','already_reviewed'):human('attribution_hold');
 const hash=specification(raw);
 if(!status.specification||!hash)return retry('specification_check_due');
 if(status.specification!==hash||previous&&previous.specification!==hash)return human('specification_changed');
 if(!claim?.evidence||!claim.type||!claim.material_claims?.length)return human('incomplete_product_evidence');
 if(status.available_variants.some(id=>!row.variant_ids.includes(id)))return human('unrecognized_variant');
 // Only variants seen in stock in BOTH official observations enter the allowlist.
 const eligible_variants=raw.variants.filter(v=>v.available===true&&status.available_variants.includes(String(v.id))).map(v=>String(v.id));
 if(!eligible_variants.length)return retry('stock_changed');
 const listing={maker_id:row.maker_id,maker:row.maker,merchant_product_id:row.merchant_product_id,category:target.category,
  name:raw.title,type:claim.type,tags:claim.tags,material_claims:claim.material_claims,product:row.url,availability_url:row.url,
  labor_source:maker.labor_url,last_verified:row.source.checked_at.slice(0,10),review_status:'published',
  verification:'feed',specification:hash,eligible_variants};
 const [entry]=publishedIndex([listing],{additional:true});
 if(!entry||!candidate(entry,''))return human('attribution_hold');
 return {...decide('publish','matched_product_and_options'),listing};
}

export function reviewBatch(jobs,states,treasury,now=Date.now()){
 const approved=[],rows=[],summary={};
 for(const job of jobs){
  const status=states[job.row.product_id];
  const {listing,...result}=evaluate(job,status,treasury,now);
  if(listing)approved.push(listing);
  rows.push({...job.row,...result,status,available_count:listing?.eligible_variants.length??status?.available_variants?.length});
  summary[result.verdict]=(summary[result.verdict]||0)+1;
 }
 return {rows,approved,summary};
}
