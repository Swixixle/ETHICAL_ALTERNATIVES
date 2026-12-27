// Selected USDA FSIS recall announcements. Only published consumer identifiers
// enter the index. There is no implication that a case is open or exhaustive.
import {printedCodes} from '../../client/src/utils/labelMaterials.js';

const api='https://www.fsis.usda.gov/fsis/api/recall/v/1';
const feed='https://content.govdelivery.com/accounts/USFSIS/feed.rss';
const bulletin=/^https:\/\/content\.govdelivery\.com\/accounts\/USFSIS\/bulletins\/[0-9a-f]{6,12}$/;
const release=/^https:\/\/www\.fsis\.usda\.gov\/recalls-alerts\/[a-z0-9-]{4,300}$/;
const iso=ms=>new Date(ms).toISOString().slice(0,10);
const plain=s=>typeof s==='string'?s.replace(/<[^>]{1,1800}>/g,' ')
 .replace(/&(?:quot|ldquo|rdquo|nbsp|#34|#160|#8220|#8221);|[“”"‘’]/gi,' ')
 .replace(/&(?:apos|#39);/gi,"'").replace(/&amp;/gi,'&')
 .replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim():'';

// Two fixed public endpoints, no redirects, no requests to links in the feed.
// Count decoded bytes as well as checking Content-Length before buffering.
async function read(url,limit,fetcher,timeoutMs){
 const response=await fetcher(url,{
  headers:{Accept:url===api?'application/json':'application/rss+xml','User-Agent':'EthicalAlt/1.0 (+https://ethicalalt-production.up.railway.app/)'},
  signal:AbortSignal.timeout(timeoutMs),redirect:'error'
 });
 if(response.status!==200||response.redirected||Number(response.headers.get('content-length'))>limit){
  await response.body?.cancel();
  throw Error('USDA response unavailable');
 }
 const chunks=[];
 let bytes=0;
 for await(const chunk of response.body){
  bytes+=chunk.length;
  if(bytes>limit)throw Error('USDA response too large');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks).toString('utf8');
}

function publishedCodes(text){
 const codes=new Set();
 // Explicit UPC/GTIN context is essential. Phone numbers, lots, dates or
 // arbitrary 12-digit identifiers never become product-level signals.
 for(const match of text.matchAll(/\b(?:UPC(?:-A)?|GTIN(?:-1[234])?|EAN(?:-13)?)\b(?: (?:code|number|no\.?))?(?: of)?[:# ]+(\d(?:[ -]?\d){11,13})(?![a-z0-9-]| \d)/gi)){
  const code=match[1].replace(/[ -]/g,'');
  if(printedCodes(code).length)codes.add(code);
 }
 return [...codes];
}

function pairedLots(text){
 // Do not assign every lot to every establishment on a multi-plant notice.
 // Restrict to one explicit, unambiguous USDA establishment designation.
 const mentions=[...text.matchAll(/\bestablishment numbers?\b/gi)];
 if(mentions.length!==1||/numbers$/i.test(mentions[0][0]))return;
 const tail=text.slice(mentions[0].index+mentions[0][0].length).toUpperCase();
 const id=tail.match(/^[:# ]+(?:EST\.? *)?([PM]?[ -]?\d{1,6}(?:-?[A-Z])?)(?= (?:INSIDE|ON|PRINTED|WITHIN|IN THE|UNDER|LOCATED)\b|\.?$)/);
 if(!id)return;
 const lots=new Set();
 for(const m of text.toUpperCase().matchAll(/\bLOT\b(?: (?:CODE|NUMBER|NO\.?))?(?: OF)?[ #:=]+([A-Z0-9][A-Z0-9-]{1,23}[A-Z0-9])(?![A-Z0-9/-])/g)){
  if(!/\d/.test(m[1])||/^\d+-\d+$/.test(m[1]))continue;
  const rest=text.slice(m.index+m[0].length);
  if(/^ *(?:through\b|to\b|[-/]\s*\d|\d|\.\d)/i.test(rest))continue;
  lots.add(m[1]);
 }
 if(lots.size)return {lots:[...lots],establishments:[id[1].replace(/[ -]/g,'')]};
}

function notice(title,url,date,rawNumber,body,window){
 if(!title||!body||!/\brecalls?\b/i.test(title)||/\b(?:retracts?|withdraws?|rescinds?|public health alert)\b/i.test(title))return;
 const id=/^(?:FSIS-RC-)?(\d{3})-(\d{4})$/i.exec(rawNumber);
 if(!id||!/^\d{4}-\d\d-\d\d$/.test(date)||id[2]!==date.slice(0,4)||
   date<window.since||date>window.until||!Number.isFinite(Date.parse(date))||iso(date)!==date)return;
 const upcs=publishedCodes(body),pair=pairedLots(body);
 if(!upcs.length&&!pair)return;
 return {title:title.slice(0,240),url,date,number:'FSIS-RC-'+id[1]+'-'+id[2],upcs,...pair};
}

// https://catalog.data.gov/dataset/recall-api
function fromApi(raw,window){
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Invalid USDA recall data');
 const results=[];
 for(const row of rows){
  if(!row||row.langcode&&row.langcode!=='en'||typeof row.field_recall_url!=='string')continue;
  let url=row.field_recall_url.trim();
  if(url.startsWith('/recalls-alerts/'))url='https://www.fsis.usda.gov'+url;
  if(!release.test(url))continue;
  const date=plain(row.field_recall_date).split(/[T ]/)[0];
  const text=[row.field_product_items,row.field_summary,row.field_press_release].map(plain).filter(Boolean).join(' ');
  const entry=notice(plain(row.field_title),url,date,plain(row.field_recall_number),text,window);
  if(entry)results.push(entry);
 }
 return results;
}

// FSIS publishes its own full press releases in the USFSIS bulletin feed.
// This remains useful when the separate JSON service is unavailable.
function fromRss(raw,window){
 if(!/<channel>\s*<title>Food Safety and Inspection Service<\/title>/.test(raw)||
    !/<\/channel>\s*<\/rss>\s*$/.test(raw))throw Error('Invalid USDA feed');
 const results=[];
 for(const [item] of raw.matchAll(/<item>[\s\S]*?<\/item>/g)){
  const url=item.match(/<link>([^<]+)<\/link>/)?.[1];
  if(!bulletin.test(url))continue;
  const title=plain(item.match(/<title>([^<]+)<\/title>/)?.[1]);
  const time=Date.parse(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1]);
  if(!Number.isFinite(time))continue;
  const body=plain(item.match(/<description>\s*<!\[CDATA\[([\s\S]+?)\]\]>\s*<\/description>/)?.[1]);
  const number=body.match(/\bFSIS-RC-\d{3}-\d{4}\b/i)?.[0];
  const entry=notice(title,url,iso(time),number,body,window);
  if(entry)results.push(entry);
 }
 return results;
}

export async function refreshUsda(previous,options={}){
 const {fetcher=options.fetch??globalThis.fetch,timeoutMs=12000,now=Date.now()}=options;
 const stamp=new Date(now).toISOString();
 const window={since:iso(Date.parse(stamp)-365*86400000),until:stamp.slice(0,10)};
 const timeout=Math.min(20000,Math.max(1,Math.floor(timeoutMs)));
 const feeds=await Promise.allSettled([
  read(api,32*1024*1024,fetcher,timeout).then(raw=>fromApi(raw,window)),
  read(feed,3*1024*1024,fetcher,timeout).then(raw=>fromRss(raw,window))
 ]);
 const updates=feeds.flatMap(result=>result.status==='fulfilled'?result.value:[]);
 if(!updates.length){
  if(previous?.checked_at)return previous;
  throw Error('No usable USDA notices and no saved snapshot');
 }
 // Keep older observations outside the rolling RSS page. Replace a whole
 // case at once so a new lot cannot inherit a previous plant identifier.
 const cases=new Map();
 for(const entry of [...(previous?.notices||[]),...updates]){
  if(entry.date>=window.since&&entry.date<=window.until&&(bulletin.test(entry.url)||release.test(entry.url)))
   cases.set(entry.number,entry);
 }
 const notices=[...cases.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.number.localeCompare(b.number));
 return {agency:'USDA',checked_at:stamp,since:notices.at(-1).date,until:window.until,notices};
}
