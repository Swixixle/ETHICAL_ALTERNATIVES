// Server-only checks. Product URLs come from the reviewed merchant ledger,
// never from camera text, request parameters, or the imported draft queue.
// Shopify Ajax Product API: https://shopify.dev/docs/api/ajax/reference/product
// CPSC: https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information
// Food: https://open.fda.gov/apis/food/enforcement/example-api-queries/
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
 const response=await ctx.fetcher(url.href,{
  method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(ctx.timeoutMs),
  headers:{Accept:limit?'application/json':'text/html','User-Agent':'EthicalAlt catalog monitor/1.0 (+https://ethicalalt-production.up.railway.app/)'}
 });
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
    if(result)return result;
   }catch{ /* A store may not support the Ajax API. */ }
  }
  return {...unknown,link:'reachable'};
 }
 for(const [item,url] of entries){
  const key=new URL(url);
  key.searchParams.delete('variant');
  if(!cache.has(key.href)){
   if(blocked)continue;
   const status=await inspect(url).catch(()=>unknown);
   cache.set(key.href,status);
  }
  Object.assign(output[item.sku_id],forVariant(cache.get(key.href),item,url));
 }
}

const norm=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g,'')
 .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const tokens=s=>norm(s).split(' ').map(w=>w.length>4?w.replace(/s$/,''):w);
const contains=(hay,word)=>word&&(' '+hay+' ').includes(' '+word+' ');
const generic=new Set(('and the with for organic recycled natural white black grey gray green blue red navy womens mens unisex classic original cotton wool fleece leather polyester canvas unscented organic fair trade pack set dark milk').split(' '));
function notice(names,product,upcs,url){
 return {names:norm(names),terms:new Set(tokens(product)),upcs:new Set(upcs),url};
}
function matcher(item){
 const upc=/^\d{8,14}$/.test(item.upc)?String(item.upc):null;
 const maker=norm(item.maker);
 // Co-occurrence with a shop or distributor isn't enough. A product term
 // must also match. This routes to review, never an automatic recall claim.
 const terms=tokens(item.name).filter(word=>word.length>=3&&/[a-z]/.test(word)&&
  !generic.has(word)&&!contains(maker,word));
 return row=>(upc&&row.upcs.has(upc))||
  (maker.length>=3&&contains(row.names,maker)&&terms.some(word=>row.terms.has(word)));
}
function checkDate(date,since,day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<since||date>day||
    new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid feed window');
}
async function loadCpsc(since,day,ctx){
 const url=new URL(cpsc);
 url.search=new URLSearchParams({format:'json',RecallDateStart:since});
 const {data}=await read(url,8*1024*1024,ctx);
 if(!Array.isArray(data)||!data.length)throw Error('Missing CPSC result set');
 const seen=new Set();
 return data.map(r=>{
  checkDate(r.RecallDate.slice(0,10),since,day);
  if(!r.RecallNumber||!r.Title||!Array.isArray(r.Products)||seen.has(r.RecallNumber))
   throw Error('Incomplete CPSC notice');
  seen.add(r.RecallNumber);
  const link=approved(r.URL,['https://www.cpsc.gov','https://cpsc.gov']);
  if(!link)throw Error('Unexpected notice URL');
  const product=[r.Title,...r.Products.map(p=>p.Name)].join(' ');
  return notice([product,...(r.Manufacturers||[]).map(m=>m.Name)].join(' '),product,
   (r.ProductUPCs||[]).map(u=>u.UPC),link.href);
 });
}
async function loadFood(since,day,ctx){
 const notices=[],seen=new Set();
 const search='report_date:['+since.replaceAll('-','')+' TO '+day.replaceAll('-','')+']';
 let expected;
 for(let page=0;page<6;page++){
  const url=new URL(fda);
  url.search=new URLSearchParams({search,limit:'1000',skip:String(notices.length)});
  const {data}=await read(url,8*1024*1024,ctx);
  const meta=data?.meta?.results;
  if(!Number.isSafeInteger(meta?.total)||meta.total<1||meta.skip!==notices.length||
   !Array.isArray(data.results)||!data.results.length)throw Error('Incomplete openFDA response');
  expected??=meta.total;
  if(expected!==meta.total)throw Error('Changed food result set');
  for(const r of data.results){
   // Some newly published FDA entries have an event ID but no recall number.
   // Preserve their distinct product lines and link to the whole event.
   checkDate(r.report_date.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'),since,day);
   const number=/^[A-Z]+-\d+-\d+$/.test(r.recall_number);
   const search=number?'recall_number:"'+r.recall_number+'"':'event_id:'+id(r.event_id);
   const key=number?search:JSON.stringify([search,r.product_description,r.code_info]);
   if((!number&&!id(r.event_id))||!r.recalling_firm||!r.product_description||
      seen.has(key))throw Error('Incomplete food notice');
   seen.add(key);
   const link=new URL(fda);
   link.search=new URLSearchParams({search,limit:number?'1':'100'});
   notices.push(notice(r.recalling_firm+' '+r.product_description,r.product_description,[],link.href));
  }
  if(notices.length===expected)return notices;
  if(ctx.spacingMs)await pause(ctx.spacingMs);
 }
 throw Error('Truncated food result set');
}

export async function checkCatalog(items,{fetcher=globalThis.fetch,timeoutMs=10000,spacingMs=250,
 concurrency=4,now=new Date()}={}){
 const ctx={fetcher,timeoutMs,spacingMs};
 const stamp=now.toISOString(),day=stamp.slice(0,10);
 const since=new Date(now.getTime()-365*86400000).toISOString().slice(0,10);
 const output=Object.create(null),sites=new Map(),buckets={cpsc:[],openfda:[]};
 for(const item of items){
  if(!item.sku_id||Object.hasOwn(output,item.sku_id))throw Error('Invalid or duplicate sku_id');
  const agency=item.category==='food'?'openfda':'cpsc';
  output[item.sku_id]={...unknown,checked_at:stamp,recall:'unknown',recall_source:agency,
   recall_since:since,recall_checked_at:stamp};
  buckets[agency].push(item);
  const url=approved(item.availability_url,item.origins);
  if(!url)continue;
  if(!sites.has(url.origin))sites.set(url.origin,[]);
  sites.get(url.origin).push([item,url]);
 }
 async function screen(agency,list){
  if(!list.length)return;
  const rows=await (agency==='cpsc'?loadCpsc(since,day,ctx):loadFood(since,day,ctx)).catch(()=>null);
  if(!rows)return;
  for(const item of list){
   if(!item.maker||!item.name)continue;
   const hit=rows.find(matcher(item));
   Object.assign(output[item.sku_id],hit?{recall:'review',recall_url:hit.url}:{recall:'no_match'});
  }
 }
 const queue=[...sites.values()];
 const worker=async()=>{while(queue.length)await checkSite(queue.shift(),ctx,output)};
 await Promise.all([...Object.entries(buckets).map(([agency,list])=>screen(agency,list)),
  ...Array.from({length:Math.min(queue.length,Math.max(1,Math.min(8,concurrency)))},worker)]);
 return output;
}
