import {makerIntake} from '../../client/src/utils/makerIntake.js';
// Offline only. No application route reads this queue. A storefront observation
// (including a positive stock signal) never changes a reviewed public listing.
import {createHash} from 'node:crypto';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {inventory} from './inventory.mjs';
import {makers} from '../../client/src/utils/makerLedger.js';

// Explicitly opted-in first-party Shopify origins. Both this table and the
// reviewed directory must agree. Feed vendor labels are leads, not aliases
// usable for legal findings. Never infer a manufacturer from the host.
const stores=new Map([
 ...makerIntake.map(m=>[m.entity_id,m.origin]),
 ['known-supply','https://knownsupply.com'],
 ['goex-apparel','https://goexapparel.com'],
 ['harvest-and-mill','https://harvestandmill.com'],
 ['faherty','https://fahertybrand.com'],
 ['equal-exchange','https://shop.equalexchange.coop'],
 ['mi-rancho','https://shop.mirancho.com'],
 ['deans-beans','https://deansbeans.com'],
 ['meliora-cleaning-products','https://meliorameansbetter.com']
]);
const extraLabels=new Map([
 ['little-red-cup-tea','Little Red Cup Tea'],
 ['goex-apparel','GOEXApparel'],
 ['deans-beans',"Dean's Beans Organic Coffee Company"]
]);
const maxBytes=8*1024*1024;
export function storefront(id){
 const maker=makers.find(m=>m.entity_id===id);
 const origin=stores.get(id);
 if(!origin||maker?.review_status!=='verified'||!maker.origins.includes(origin))
  throw Error('Unsupported or unreviewed storefront: '+id);
 return {maker,origin};
}
const plain=(s,n=250)=>typeof s==='string'?s.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,n):'';
function stableId(n){
 if(Number.isSafeInteger(n)&&n>0)return String(n);
 if(typeof n==='string'&&/^[1-9]\d{0,19}$/.test(n))return n;
 return null;
}
function bounded(x,max){
 if(!Number.isSafeInteger(x)||x<1||x>max)throw Error('Expected an integer between 1 and '+max);
 return x;
}

export async function getPage(url,fetcher){
 const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Accept:'application/json','User-Agent':'EthicalAlt/1.0 (catalog review)'}});
 if(response.status!==200||response.redirected||!response.body)throw Error('Unavailable feed (HTTP '+response.status+')');
 if(!/^application\/json\b/i.test(response.headers.get('content-type')||''))throw Error('Unexpected content type');
 const chunks=[];
 let size=0;
 for await(const chunk of response.body){
  size+=chunk.length;
  if(size>maxBytes)throw Error('Feed page exceeds size limit');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks);
}

function unassign(row,reason){
 return {...row,maker_id:null,sku_id:null,product_id:null,hold:reason};
}
export function parsePage(store,products,receipt,seen,skipped){
 const {maker,origin}=store;
 const id=maker.entity_id;
 const labels=[maker.name,extraLabels.get(id)].filter(Boolean).map(s=>s.toLowerCase());
 function skip(reason){skipped[reason]=(skipped[reason]||0)+1}
 let duplicates=0;
 for(const p of products){
  const product=stableId(p?.id);
  if(!product||!plain(p.title)||typeof p.handle!=='string'||!/^[a-z0-9][a-z0-9_-]{0,239}$/.test(p.handle)||
     !Array.isArray(p.variants)||!p.variants.length){
   skip('invalid_product');continue;
  }
  if(/\b(?:gift cards?|donations?)\b/i.test(plain(p.title))){skip('non_goods');continue}
  const vendor=plain(p.vendor);
  const linked=typeof p.vendor==='string'&&labels.includes(p.vendor.trim().toLowerCase());
  for(const v of p.variants){
   const variant=stableId(v?.id);
   if(!variant||stableId(v.product_id)!==product||!plain(v.title)){
    skip('invalid_variant');continue;
   }
   if(v.requires_shipping===false){skip('non_shipping');continue}
   const key=id+':shopify:'+variant;
   const row={
    sku_id:key,maker_id:id,product_id:id+':'+p.handle,
    storefront_id:id,merchant_product_id:product,merchant_variant_id:variant,
    merchant_sku:plain(v.sku,128)||null,title:plain(p.title),variant:plain(v.title),vendor,
    availability_url:origin+'/products/'+p.handle+'?variant='+variant,
    reported_available:typeof v.available==='boolean'?v.available:null,
    source_receipt:receipt.id,observed_at:receipt.observed_at,merchant_updated_at:plain(v.updated_at,50)||null,
    review_status:'draft',last_verified:null,material_claims:[],labor_citations:[],recall_status:'unchecked'
   };
   const prior=seen.get(key);
   if(prior){
    duplicates++;
    // Feed pagination can drift between requests. Retain one stable identity
    // and block inconsistent observations instead of trusting the last page.
    if(prior.merchant_product_id!==product||prior.availability_url!==row.availability_url||
       prior.vendor!==row.vendor||prior.merchant_sku!==row.merchant_sku||
       prior.variant!==row.variant||prior.title!==row.title||prior.reported_available!==row.reported_available){
     seen.set(key,{...unassign(prior,'conflicting_variant'),reported_available:null,conflicting_receipt:receipt.id});
    }
    continue;
   }
   seen.set(key,linked?row:unassign(row,'unresolved_vendor'));
  }
 }
 return duplicates;
}

// A fixture is the original Shopify JSON response, never a URL to request.
// Production refreshes and local replays remain visibly distinct.
export async function collect({makerId,pages=1,limit=40,fixture,fetcher=fetch}={}){
 bounded(pages,20); bounded(limit,100);
 if(fixture!=null&&(!makerId||pages!==1))throw Error('Fixture replay requires one maker and one page');
 const selected=makerId?[makerId]:[...stores.keys()];
 const receipts=[],failures=[],skipped={},seen=new Map();
 let duplicates=0;
 for(const id of selected){
  const store=storefront(id);
  for(let page=1;page<=pages;page++){
   const url=store.origin+'/products.json?limit='+limit+'&page='+page;
   try{
    const bytes=fixture==null?await getPage(url,fetcher):Buffer.from(fixture);
    if(bytes.length>maxBytes)throw Error('Fixture exceeds size limit');
    const {products}=JSON.parse(bytes.toString('utf8'));
    if(!Array.isArray(products)||products.length>(fixture==null?limit:250))throw Error('Invalid product page');
    const receipt={id:id+'#'+page,storefront_id:id,source_url:fixture==null?url:null,
     sha256:createHash('sha256').update(bytes).digest('hex'),observed_at:new Date().toISOString(),products:products.length};
    receipts.push(receipt);
    duplicates+=parsePage(store,products,receipt,seen,skipped);
    if(fixture!=null||products.length<limit)break;
   }catch(e){
    failures.push({storefront_id:id,page,reason:e instanceof SyntaxError?'Invalid JSON':plain(e.message)});
    break; // No rapid retries or fallback scraping.
   }
  }
 }
 const rows=[...seen.values()];
 const drafts=rows.filter(r=>r.maker_id);
 const unresolved=rows.filter(r=>!r.maker_id);
 const summary={
  source:fixture==null?'merchant_feed':'local_fixture',storefronts:selected.length,pages:receipts.length,
  failures:failures.length,products:new Set(drafts.map(r=>r.product_id)).size,
  draft_variants:drafts.length,unresolved_variants:unresolved.length,
  reported_available:drafts.filter(r=>r.reported_available===true).length,
  duplicates,skipped,published:0
 };
 return {summary,receipts,failures,drafts,unresolved};
}

const reviewed=new Map(inventory.filter(p=>p.merchant_product_id).map(p=>[p.maker_id+':'+p.merchant_product_id,p]));
// Hand off one listing at a time without implying variant approval. A held
// vendor or a changed URL may not borrow a listing's review.
export function priority(group){
 const r=group[0],p=reviewed.get(r.storefront_id+':'+r.merchant_product_id);
 if(r.hold||!r.maker_id)return 3;
 if(p&&p.sku_id===r.product_id)return 2;
 return group.some(row=>row.reported_available===true)?0:1;
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Local overview groups variants for triage. The JSON retains every variant
// and receipt. External links can only come from allowlisted URL builders.
export function reviewHtml({summary:s,receipts,drafts,unresolved,failures}){
 const groups=new Map();
 for(const r of [...drafts,...unresolved]){
  const id=[r.hold,r.storefront_id,r.merchant_product_id].join(':');
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(r);
 }
 const sections=[];
 const labels=['Ready to check','Availability unconfirmed or sold out','Already listed · verify variants','Resolve vendor first'];
 for(const [rank,title] of labels.entries()){
  const bucket=[...groups.values()].filter(g=>priority(g)===rank);
  if(!bucket.length)continue;
  const byStore=[];
  for(const store of new Set(receipts.map(r=>r.storefront_id))){
   const rows=bucket.filter(g=>g[0].storefront_id===store);
   if(!rows.length)continue;
   byStore.push('<details><summary>'+escape(storefront(store).maker.name)+' · '+rows.length+' listings</summary>'+
    rows.map(group=>{
     const r=group[0],url=storefront(store).origin+new URL(r.availability_url).pathname;
     const count=group.filter(v=>v.reported_available===true).length;
     const label=r.hold==='conflicting_variant'?'Conflicting observations':r.hold?'Confirm vendor':'Check materials, labor and recalls';
     return '<p><a rel="noreferrer" href="'+escape(url)+'">'+escape(r.title)+'</a> · '+count+' of '+group.length+' variants reported available<br><small>'+
       escape(r.vendor||'No vendor')+' · '+label+' · ID '+escape(r.merchant_product_id)+'</small></p>';
    }).join('')+'</details>');
  }
  sections.push('<h2>'+title+' · '+bucket.length+'</h2>'+byStore.join(''));
 }
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'">'+
  '<title>EthicalAlt · Review catalog imports</title><style>body{max-width:50rem;margin:3rem auto;padding:0 1rem;font:16px/1.5 system-ui;color:#16382c;background:#faf9f3}summary{cursor:pointer;font-weight:650}a{color:#006449}details,p{padding:10px 0;border-bottom:1px solid #d5ded6}small{color:#485d53}</style>'+
  '<h1>Catalog review · '+(s.source==='local_fixture'?'fixture':'storefront feeds')+'</h1>'+
  '<p>'+s.products+' product candidates · '+s.draft_variants+' draft variants · '+s.unresolved_variants+' variants held for identity review · 0 published</p>'+
  '<p>Confirm the manufacturer first. Check the exact variant and supporting evidence before separate publication review. Feed stock can change. See review-queue.json for receipts and source IDs.</p>'+
  failures.map(f=>'<p>Incomplete feed · '+escape(f.storefront_id)+' · '+escape(f.reason)+'</p>').join('')+sections.join('')+'</html>';
}

async function main(args){
 const options={};
 for(let i=0;i<args.length;i+=2){
  const value=args[i+1];
  if(!value)throw Error('Missing value for '+args[i]);
  switch(args[i]){
   case '--limit': options.limit=Number(value);break;
   case '--pages': options.pages=Number(value);break;
   case '--maker': options.makerId=value;break;
   case '--fixture':
    if((await stat(value)).size>maxBytes)throw Error('Fixture exceeds size limit');
    options.fixture=await readFile(value);break;
   default: throw Error('Unknown option '+args[i]);
  }
 }
 const queue=await collect(options);
 const root=fileURLToPath(new URL('../../../EthicalAlt-Catalog/',import.meta.url));
 await mkdir(root,{recursive:true,mode:0o700});
 const directory=join(root,new Date().toISOString().replaceAll(':','-'));
 await mkdir(directory,{mode:0o700});
 await writeFile(join(directory,'review-queue.json'),JSON.stringify(queue,null,2)+'\n',{mode:0o600,flag:'wx'});
 await writeFile(join(directory,'review.html'),reviewHtml(queue),{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({directory,...queue.summary,errors:queue.failures},null,2));
 if(queue.failures.length)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
}
