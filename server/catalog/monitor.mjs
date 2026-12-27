// Server-only checks. Product URLs come from the reviewed merchant ledger,
// never from camera text, request parameters, or the imported draft queue.
// Shopify Ajax Product API: https://shopify.dev/docs/api/ajax/reference/product
// CPSC: https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information
// Food: https://open.fda.gov/apis/food/enforcement/example-api-queries/
import {createHash} from 'node:crypto';
import {get} from 'node:https';
import {printedCodes} from '../../client/src/utils/labelMaterials.js';
// Compare the fields that determined approval across the feed and the live
// Ajax response. Exclude price, stock and presentation order from the digest.
export function specification(p){
 const text=p.body_html??p.description;
 if(!p.title||!p.vendor||!text||!Array.isArray(p.options)||!Array.isArray(p.variants))return;
 const canonical=[p.handle,p.title,p.vendor,text.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim(),
  p.options.map(o=>o.name),p.variants.map(v=>[String(v.id),v.title]).sort()];
 return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
const cpsc='https://www.saferproducts.gov/RestWebServices/Recall';
const fda='https://api.fda.gov/food/enforcement.json';
const unknown={availability:'unknown',link:'unknown'};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const id=value=>/^[1-9]\d{0,19}$/.test(String(value))&&
 (typeof value==='string'||Number.isSafeInteger(value)) ? String(value) : null;
function approved(value,origins){
 try{
  const url=new URL(value);
  if(url.protocol!=='https:'||url.port||url.username||url.password||
    !Array.isArray(origins)||!origins.includes(url.origin)||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||/\.(?:local|internal)$/i.test(url.hostname)||
    url.pathname==='/'||url.href.length>2048)return;
  url.hash='';
  return url;
 }catch{return}
}

// Bound the decoded response as well as the time including body consumption.
// Never follow merchant redirects to third parties or fetch arbitrary links
// returned in agency data. For ordinary HTML only response headers are needed.
async function read(url,limit,ctx){
 const options={
  method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(ctx.timeoutMs),
  headers:{Accept:limit?'application/json':'text/html','User-Agent':'EthicalAlt catalog monitor/1.0 (+https://ethicalalt-production.up.railway.app/)'}
 };
 let response;
 try{response=await ctx.fetcher(url.href,options)}
 catch(error){
  // Some Shopify HTML responses carry large preload and cookie headers.
  // Allow a bounded second read only for this public URL, never redirects.
  if(limit||error.cause?.code!=='UND_ERR_HEADERS_OVERFLOW'||ctx.fetcher!==globalThis.fetch)throw error;
  return new Promise((resolve,reject)=>{
   const request=get(url,{signal:options.signal,headers:options.headers,maxHeaderSize:65536},res=>{
    resolve({status:res.statusCode,location:res.headers.location});res.destroy();
   });
   request.on('error',reject);
  });
 }
 const {status}=response;
 const stop=async()=>{try{await response.body?.cancel()}catch{}};
 if(!limit||status!==200){
  await stop();
  return {status,location:response.headers?.get('location')};
 }
 if(Number(response.headers?.get('content-length'))>limit){await stop();throw Error('Body too large')}
 const chunks=[];
 let total=0;
 for await(const part of response.body){
  total+=part.byteLength;
  if(total>limit)throw Error('Body too large');
  chunks.push(part);
 }
 return {status,data:JSON.parse(Buffer.concat(chunks,total).toString('utf8'))};
}

function shopifyResult(data,handle){
 if(!id(data?.id)||data.handle!==handle||!Array.isArray(data.variants)||!data.variants.length||
   data.variants.some(v=>!id(v?.id)||typeof v.available!=='boolean'))return;
 if(new Set(data.variants.map(v=>id(v.id))).size!==data.variants.length)return;
 const offer=data.variants.filter(v=>v.available);
 if(typeof data.available==='boolean'&&data.available!==!!offer.length)return;
 const color=data.options?.find?.(o=>/^colou?r$/i.test(o?.name))?.position;
 const colors=color&&offer.map(v=>v.options?.[color-1]??v['option'+color]);
 return {availability:offer.length?'available':'sold_out',link:'reachable',product_id:id(data.id),
  available_variants:offer.map(v=>id(v.id)),
  ...(colors?.every(c=>typeof c==='string'&&c.length<=100)&&{available_colors:[...new Set(colors)]})};
}
function forVariant(snapshot,item,url){
 const variant=item.variant_id??url.searchParams.get('variant');
 if(snapshot.link==='gone')return snapshot;
 if(item.product_id!=null&&snapshot.product_id&&id(item.product_id)!==snapshot.product_id)
  return {availability:'review',link:snapshot.link};
 if(variant==null||!snapshot.available_variants)return snapshot;
 if(!id(variant)||url.searchParams.has('variant')&&String(variant)!==url.searchParams.get('variant'))
  return {...unknown,link:snapshot.link};
 return {...snapshot,availability:snapshot.available_variants.includes(String(variant))?'available':'sold_out'};
}

async function checkSite(entries,ctx,output){
 const cache=new Map();
 let next=0,blocked=false;
 async function request(url,limit){
  if(blocked)throw Error('Site cooling down');
  if(Date.now()<next)await pause(next-Date.now());
  next=Date.now()+ctx.spacingMs;
  try{
   const response=await read(url,limit,ctx);
   if([401,403,429].includes(response.status)||response.status>=500)blocked=true;
   return response;
  }catch(err){
   if(err.name==='TimeoutError'||err.name==='TypeError')blocked=true;
   throw err;
  }
 }
 async function inspect(url){
  const route=/^((?:\/[a-z]{2}(?:-[a-z]{2})?)?)(?:\/collections\/[\w-]+)?\/products\/([\w-]+)\/?$/i;
  const match=url.pathname.match(route);
  // Confirm the actual shopper-facing link first. A working .js endpoint
  // alone cannot establish that a collection or locale path still works.
  let live=url;
  for(let hops=0;;hops++){
   const {status,location}=await request(live,0);
   if(status===410||status===404)return {availability:'gone',link:'gone'};
   if(status===200)break;
   if(hops>=2||status<300||status>=400||!location)return unknown;
   const target=new URL(location,live);
   if(target.origin!==url.origin||target.username||target.password||target.pathname==='/')return unknown;
   if(match?target.pathname.match(route)?.[2]!==match[2]:
    target.pathname.replace(/\/$/,'')!==url.pathname.replace(/\/$/,''))return unknown;
   live=target;
  }
  if(match){
   try{
    const product=new URL(live.pathname.match(route)[1]+'/products/'+match[2]+'.js',url.origin);
    const {data}=await request(product,1024*1024);
    const result=shopifyResult(data,match[2]);
    if(result)return {...result,specification:specification(data)};
   }catch{ /* A store may not support the Ajax API. */ }
  }
  return {...unknown,link:'reachable'};
 }
 for(const [item,url] of entries){
  const key=new URL(url);
  key.searchParams.delete('variant');
  if(!cache.has(key.href)){
   const status=blocked?unknown:await inspect(url).catch(()=>unknown);
   cache.set(key.href,status);
  }
  const {specification:hash,...snapshot}=cache.get(key.href);
  const status=forVariant(snapshot,item,url);
  if((item.track_specification||item.specification)&&hash)status.specification=hash;
  if(item.specification&&snapshot.product_id&&item.specification!==hash)status.availability='review';
  Object.assign(output[item.sku_id],status);
  await ctx.onStatus?.(item.sku_id,output[item.sku_id]);
 }
}

const norm=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g,'')
 .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const tokens=s=>norm(s).split(' ').map(w=>w.length>4?w.replace(/s$/,''):w);
const contains=(hay,word)=>word&&(' '+hay+' ').includes(' '+word+' ');
const generic=new Set(('and the with for organic recycled natural white black grey gray green blue red navy womens mens unisex classic original cotton wool fleece leather polyester canvas unscented organic fair trade pack set dark milk').split(' '));
function notice(names,product,upcs,url,date,event){
 return {names:norm(names),description:norm(product),terms:new Set(tokens(product)),upcs:new Set(upcs.map(String)),url,date,event};
}
function matcher(item){
 // The food enforcement data used here has no structured UPC field.
 const upc=item.category!=='food'&&/^\d{8,14}$/.test(item.upc)?String(item.upc):null;
 const maker=norm(item.maker);
 const names=[maker,...(item.aliases||[]).map(norm)].filter(s=>s.length>=3);
 // Co-occurrence with a shop or distributor isn't enough. A product term
 // must also match. This routes to review, never an automatic recall claim.
 const terms=tokens(item.name).filter(word=>word.length>=3&&/[a-z]/.test(word)&&
  !generic.has(word)&&!contains(maker,word));
 // Preserve a two-part product name such as Yu Lu. Neither syllable
 // on its own, nor a pair taken from the maker name, is a match.
 const pair=norm(item.name).match(/\b[a-z]{2} [a-z]{2}\b/)?.[0];
 const phrase=pair&&!names.some(n=>contains(n,pair))&&!/\b(?:of|on|in|to|or|it|is|by|at|an|as|no|oz|lb|ml)\b/.test(pair)?pair:null;
 if(!upc&&(maker.length<3||(!terms.length&&!phrase)))return null;
 return row=>(upc&&row.upcs.has(upc))||
  (names.some(n=>contains(row.names,n))&&
   (terms.some(word=>row.terms.has(word))||!!phrase&&contains(row.description,phrase)));
}
function checkDate(date,since,day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<since||date>day||
    new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid feed window');
}
async function agencyData(url,ctx){
 const {status,data}=await read(url,8*1024*1024,ctx);
 if([401,403,429].includes(status))ctx.blocked=true;
 if(status!==200)throw Error('Agency unavailable');
 return data;
}
// Reviewed against the published CPSC tables on 2026-12-27. The structured
// feed and official notices disagree on these specific fields. Never guess
// missing digits or reuse these corrections on another notice.
function reviewedCpsc(row,href,date){
 const id=String(row.RecallNumber),path=new URL(href).pathname;
 const codes=new Set((row.ProductUPCs||[]).map(u=>String(u.UPC)));
 const printed=new Set(String(row.Description||'').match(/\b\d{12,14}\b/g)||[]);
 let title=row.Title;
 if(id==='26386'&&date==='2026-04-09'&&path.startsWith('/Recalls/2026/Vitaquest-International-Recalls-Multiple-Iron-Supplement-')){
  // Bari Life Watermelon, 60 count. All four lots use the same UPC.
  if(codes.delete('860012923930')&&printed.has('860012913930'))codes.add('860012913930');
 }
 if(id==='26419'&&date==='2026-04-16'&&path==='/Recalls/2026/Free-Standing-Professional-Gas-Ranges-Recalled-Due-to-Risk-of-Burn-Hazard-Manufactured-by-Fisher-and-Paykel'){
  // The feed includes three pool UPCs from 26-227 but omits RGV3-366-N.
  for(const code of ['191127003606','191127003613','191127003804'])codes.delete(code);
  if(printed.has('822843820023'))codes.add('822843820023');
 }
 if(id==='26227'&&date==='2026-01-29'&&path==='/Recalls/2026/Sunneday-and-Blue-Bay-Above-Ground-Pools-48-Inches-and-Taller-Recalled-Due-to-Drowning-Hazard-Manufactured-by-Starmatrix-Group'&&
    title.startsWith('Hobby Lobby Recalls Giraffe and Llama')){
  title='Sunneday and Blue Bay above-ground pools 48 inches and taller · Starmatrix Group';
 }
 const upcs=[...codes].filter(c=>/^\d{12,14}$/.test(c)&&printedCodes(c).includes(c));
 return {title,upcs};
}
async function loadCpsc(since,day,ctx){
 const url=new URL(cpsc);
 url.search=new URLSearchParams({format:'json',RecallDateStart:since,RecallDateEnd:day});
 const data=await agencyData(url,ctx);
 if(!Array.isArray(data)||!data.length)throw Error('Missing CPSC result set');
 const seen=new Set();
 return data.map(r=>{
  const date=r.RecallDate.slice(0,10);
  checkDate(date,since,day);
  if(!r.RecallNumber||!r.Title||!Array.isArray(r.Products)||seen.has(r.RecallNumber))
   throw Error('Incomplete CPSC notice');
  seen.add(r.RecallNumber);
  const link=approved(r.URL,['https://www.cpsc.gov','https://cpsc.gov']);
  if(!link)throw Error('Unexpected notice URL');
  const {title,upcs}=reviewedCpsc(r,link.href,date);
  const product=[title,...r.Products.map(p=>p.Name)].join(' ');
  return {...notice([product,...(r.Manufacturers||[]).map(m=>m.Name)].join(' '),product,
   upcs,link.href,date,String(r.RecallNumber)),title};
 });
}
async function loadFood(since,day,ctx){
 const notices=[],seen=new Set();
 const search='report_date:['+since.replaceAll('-','')+' TO '+day.replaceAll('-','')+']';
 let expected;
 for(let page=0;page<6;page++){
  const url=new URL(fda);
  url.search=new URLSearchParams({search,limit:'1000',skip:String(notices.length)});
  const data=await agencyData(url,ctx);
  const meta=data?.meta?.results;
  if(!Number.isSafeInteger(meta?.total)||meta.total<1||meta.total>6000||meta.skip!==notices.length||
   !Array.isArray(data.results)||!data.results.length||data.results.length>1000||
   notices.length+data.results.length>meta.total)throw Error('Incomplete openFDA response');
  expected??=meta.total;
  if(expected!==meta.total)throw Error('Changed food result set');
  for(const r of data.results){
   // Some newly published FDA entries have an event ID but no recall number.
   // Preserve their distinct product lines and link to the whole event.
   const date=r.report_date.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
   checkDate(date,since,day);
   const number=/^[A-Z]+-\d+-\d+$/.test(r.recall_number);
   const search=number?'recall_number:"'+r.recall_number+'"':'event_id:'+id(r.event_id);
   const key=number?search:JSON.stringify([search,r.product_description,r.code_info]);
   if((!number&&!id(r.event_id))||!r.recalling_firm||!r.product_description||
      seen.has(key))throw Error('Incomplete food notice');
   seen.add(key);
   const link=new URL(fda);
   link.search=new URLSearchParams({search,limit:number?'1':'100'});
   // FDA food lines can share an enforcement event. Count it once and
   // retain the link to a matching product line, not a company-wide query.
   notices.push(notice(r.recalling_firm+' '+r.product_description,r.product_description,[],link.href,
    date,id(r.event_id)||r.recall_number));
  }
  if(notices.length===expected)return notices;
  if(ctx.spacingMs)await pause(ctx.spacingMs);
 }
 throw Error('Truncated food result set');
}

function blank(items){
 const result=Object.create(null);
 for(const item of items){
  if(!item.sku_id||Object.hasOwn(result,item.sku_id))throw Error('Invalid or duplicate sku_id');
  result[item.sku_id]={};
 }
 return result;
}

// The caller schedules independent stock tiers. Within a tier at most one
// worker touches a given storefront. Partial progress is available per SKU.
export async function checkStock(items,{fetcher=globalThis.fetch,timeoutMs=10000,spacingMs=250,
 concurrency=4,now=new Date(),onStatus}={}){
 const ctx={fetcher,timeoutMs,spacingMs,onStatus};
 const stamp=new Date(now).toISOString();
 const output=blank(items),sites=new Map();
 for(const item of items){
  output[item.sku_id]={...unknown,checked_at:stamp};
  const url=approved(item.availability_url,item.origins);
  if(!url){await onStatus?.(item.sku_id,output[item.sku_id]);continue}
  if(!sites.has(url.origin))sites.set(url.origin,[]);
  sites.get(url.origin).push([item,url]);
 }
 const queue=[...sites.values()];
 const worker=async()=>{while(queue.length)await checkSite(queue.shift(),ctx,output)};
 await Promise.all(Array.from({length:Math.min(queue.length,Math.max(1,Math.min(8,concurrency)))},worker));
 return output;
}

// UTC windows use inclusive start and end dates. The current screen preserves
// the preceding 365-day cut-off. The two earlier years are context only.
// Incomplete windows stay unknown even if a different window succeeds.
export async function checkRecalls(items,{fetcher=globalThis.fetch,timeoutMs=10000,spacingMs=250,
 now=new Date(),includeHistory=true,historyOnly=false,onConsumerCodes}={}){
 const stamp=new Date(now).toISOString();
 const ago=days=>new Date(Date.parse(stamp)-days*86400000).toISOString().slice(0,10);
 const since=ago(365),day=ago(0);
 const historySince=ago(1095),historyUntil=ago(366);
 const output=blank(items),buckets={cpsc:[],openfda:[]};
 for(const item of items){
  const agency=item.category==='food'?'openfda':'cpsc';
  if(!historyOnly)Object.assign(output[item.sku_id],{
   recall:'unknown',recall_source:agency,recall_since:since,recall_until:day,recall_checked_at:stamp
  });
  if(includeHistory||historyOnly)Object.assign(output[item.sku_id],{
   history:'unknown',history_source:agency,history_count:null,
   history_since:historySince,history_until:historyUntil,history_checked_at:stamp
  });
  const matches=matcher(item);
  if(matches)buckets[agency].push({matches,status:output[item.sku_id]});
 }
 async function screen(agency,list){
  if(!list.length)return;
  const ctx={fetcher,timeoutMs,spacingMs};
  const load=agency==='cpsc'?loadCpsc:loadFood;
  async function inspect(from,to,history){
   const rows=await load(from,to,ctx).catch(()=>null);
   if(!rows)return;
   rows.sort((a,b)=>b.date.localeCompare(a.date));
   // Share only validated codes from a complete yearly CPSC response.
   if(agency==='cpsc'&&!history&&onConsumerCodes){
    const notices=rows.map(r=>({
     upcs:[...r.upcs],title:String(r.title).slice(0,240),
     url:r.url,date:r.date,number:r.event
    })).filter(r=>r.upcs.length);
    onConsumerCodes({since,until:day,checked_at:stamp,latest:rows[0].date,notices});
   }
   for(const {matches,status} of list){
    if(history){
     const events=rows.filter(matches);
     const first=events[0];
     Object.assign(status,{history:first?'possible':'no_match',
      history_count:new Set(events.map(r=>r.event)).size,
      ...(first&&{history_url:first.url,history_date:first.date})});
    }else{
     const first=rows.find(matches);
     Object.assign(status,first?{recall:'review',recall_url:first.url,recall_date:first.date}:{recall:'no_match'});
    }
   }
  }
  if(!historyOnly)await inspect(since,day,false);
  if(!ctx.blocked&&(historyOnly||includeHistory)){
   if(!historyOnly&&spacingMs)await pause(spacingMs);
   await inspect(historySince,historyUntil,true);
  }
 }
 await Promise.all(Object.entries(buckets).map(([agency,list])=>screen(agency,list)));
 return output;
}

export async function checkCatalog(items,options={}){
 const [stock,recalls]=await Promise.all([checkStock(items,options),checkRecalls(items,options)]);
 for(const key of Object.keys(stock))Object.assign(stock[key],recalls[key]);
 return stock;
}
