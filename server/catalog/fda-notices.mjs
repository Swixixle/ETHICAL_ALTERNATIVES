// Public company announcements from FDA's recall list. The table is a subset
// of recalls. Codes are leads for reading the announcement, never lot matches.
// https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts
import {setTimeout as pause} from 'node:timers/promises';
import {printedCodes} from '../../client/src/utils/labelMaterials.js';

const origin='https://www.fda.gov';
const index=origin+'/datatables-json/recalls-market-withdrawals.json';
const pathPattern=/^\/safety\/recalls-market-withdrawals-safety-alerts\/[a-z0-9-]{3,220}$/;
const day=86400000;
const stamp=ms=>new Date(ms).toISOString().slice(0,10);
const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',reg:'®',trade:'™'};
function plain(value){
 return value.replace(/<[^<>]*>/g,' ').replace(/&(#\d{1,7}|#x[\da-f]{1,6}|[a-z]{2,7});/gi,(s,name)=>{
  if(!name.startsWith('#'))return entities[name]??s;
  const n=name[1]==='x'?Number.parseInt(name.slice(2),16):Number(name.slice(1));
  return n>0&&n<=0x10ffff?String.fromCodePoint(n):s;
 }).replace(/\s+/g,' ').trim();
}

function entries(rows,since,until){
 if(!Array.isArray(rows)||!rows.length||rows.length>6000)throw Error('Invalid FDA announcement index');
 const list=new Map();
 for(const row of rows){
  if(!row||typeof row.path!=='string'||!pathPattern.test(row.path))continue;
  const type=plain(String(row.field_regulated_product_field));
  if(!['Food & Beverages','Cosmetics'].includes(type)||
    /\b(?:pet|cat|dog) (?:food|treats?)\b/i.test(row.field_product_description))continue;
  const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row.field_change_date_2);
  if(!m)continue;
  const date=m[3]+'-'+m[1]+'-'+m[2];
  if(date<since||date>until||!Number.isFinite(Date.parse(date))||stamp(Date.parse(date))!==date)continue;
  const changed=String(row.changed).match(/datetime="([0-9TZ+:.\-]{19,32})"/)?.[1];
  // An unversioned row should get one pass per day, not consume a slot
  // in every successive batch and starve the rows behind it.
  const revision=date+'|'+(changed&&Number.isFinite(Date.parse(changed))?changed:'daily:'+until);
  list.set(row.path,{path:row.path,date,revision});
 }
 if(!list.size)throw Error('No recent FDA food or cosmetics announcements');
 return [...list.values()].sort((a,b)=>b.date.localeCompare(a.date));
}

const codeLabel=/\b(?:u\.?p\.?c\.?s?(?:[- ]?a)?|gtin(?:[- ]?(?:12|13|14))?|ean(?:[- ]?13)?|bar ?code)\b(?: (?:codes?|numbers?|no\.?))?/i;
const column=new RegExp('^(?:(?:consumer|unit|retail|product|item|case|each|package) )?'+codeLabel.source+'[.: #]*$','i');
const exclusion=/\b(?:unaffected|not (?:being )?(?:included|recalled|impacted|affected|subject to|part of)|exclud(?:es|ed|ing))\b/i;
function addCode(value,codes){
 if(!/^\d(?:[ -]?\d){11,13}$/.test(value))return;
 const [valid]=printedCodes('UPC '+value);
 if(valid)codes.add(valid);
}

function readTable(table,codes){
 // A brand or date may span several rows. Track those occupied columns,
 // never infer a header for a shifted cell or a combined "lot / UPC" field.
 if(/\bcolspan\s*=|<caption\b[^>]*>[^<]*not affected/i.test(table))return;
 const occupied=[],found=new Set();
 const merged=/\browspan\s*=/i.test(table);
 let headers,rowNumber=0;
 for(const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const cells=[];
  let col=0;
  for(const [,attributes,content] of row[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)){
   while(occupied[col]>rowNumber)col++;
   if(col>=60)return;
   if(/\browspan\s*=/i.test(attributes)){
    const span=Number(attributes.match(/\browspan\s*=\s*["']?(\d{1,3})(?=["'\s]|$)/i)?.[1]);
    if(!span||!headers||headers[col])return;
    occupied[col]=rowNumber+span;
   }
   cells[col++]=plain(content.replace(/<br\s*\/?>/gi,','));
  }
  while(occupied[col]>rowNumber)col++;
  rowNumber++;
  if(!headers){headers=cells.map(v=>column.test(v));continue}
  if(col!==headers.length){if(merged)return;continue}
  if(cells.some(v=>exclusion.test(v)))continue;
  cells.forEach((v,i)=>{
   if(!headers[i])return;
   const printed=v.split(/ (?:located|printed|found) (?:on|at|under) /i,1)[0];
   for(const code of printed.split(/[,;/]|\band\b/i))addCode(code.trim(),found);
  });
 }
 if(!occupied.some(value=>value>rowNumber))for(const code of found)codes.add(code);
}

// In prose, require the label directly before the value. Never pass free
// paragraphs, unknown columns, bare numbers or potential lot numbers to OCR.
const explicit=new RegExp(codeLabel.source+'(?: (?:of|are|is))?[ #:.–-]*[(]?([0-9](?:[ -]?[0-9]){11,13})(?![a-z0-9]|[ -]?[0-9])','gi');
export function announcementCodes(markup){
 const codes=new Set();
 const text=markup.replace(/<!--[^]*?-->|<script\b[^]*?<\/script>|<style\b[^]*?<\/style>/gi,' ')
  .replace(/<table\b[^]*?<\/table>/gi,t=>{readTable(t,codes);return '\n'})
  .replace(/<\/(?:p|li|tr|td|th|div)>|<br\s*\/?>/gi,'\n');
 for(const block of text.split('\n')){
  const words=plain(block);
  if(!words||exclusion.test(words))continue;
  for(const m of words.matchAll(explicit))addCode(m[1],codes);
 }
 return [...codes];
}

function announcement(html,url){
 const canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
 const title=plain(html.match(/<h1\b[^>]*>([^]*?)<\/h1>/i)?.[1]||'');
 const date=html.match(/FDA Publish Date:<\/dt>\s*<dd\b[^>]*>\s*<time\b[^>]*datetime=["'](\d{4}-\d{2}-\d{2})/i)?.[1];
 const body=html.match(/<h2\b[^>]*id=["']recall-announcement["'][^>]*>[^]*?<\/h2>([^]*?)(?=<h2\b[^>]*>\s*Company Contact Information|<h2\b[^>]*id=["']recall-photos|<\/article>)/i)?.[1];
 if(canonical!==url||!title||title.length>600||!date||!body||plain(body).length<30||
   !Number.isFinite(Date.parse(date))||stamp(Date.parse(date))!==date)throw Error('Unrecognized FDA page');
 // The public page has no recall number. FDA's page ID is not one.
 return {title,url,date,number:'',upcs:announcementCodes(body)};
}

async function read(url,limit,fetcher,timeoutMs){
 const res=await fetcher(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(timeoutMs),
  headers:{Accept:url===index?'application/json':'text/html','User-Agent':'EthicalAlt catalog monitor/1.0 (+https://ethicalalt-production.up.railway.app/)'}});
 if(res.status!==200||res.redirected||Number(res.headers.get('content-length'))>limit){
  await res.body?.cancel();
  throw Object.assign(Error('FDA request failed'),{status:res.status});
 }
 const chunks=[];
 let size=0;
 for await(const chunk of res.body){
  size+=chunk.byteLength;
  if(size>limit)throw Error('Oversize FDA document');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks,size).toString('utf8');
}

const bound=(value,fallback,max)=>Number.isSafeInteger(value)&&value>=0?Math.min(value,max):fallback;

// Run in the background and persist the entire result between updates.
// FDA's robots.txt asks crawlers to wait 30 seconds between URL requests.
// Day range describes the index filter, not exhaustive coverage. Retain the
// revision of every parsed page, including those without printed codes.
export async function refreshFda(previous,options={}){
 const {fetcher=options.fetch??globalThis.fetch}=options;
 const now=new Date(options.now??Date.now()).getTime();
 const spacing=fetcher===globalThis.fetch?30000:bound(options.spacingMs,0,30000);
 const maxPages=bound(options.maxPages,8,24);
 const timeoutMs=bound(options.timeoutMs,10000,15000);
 const end=Date.now()+bound(options.budgetMs,340000,1000000);
 const until=stamp(now),since=stamp(now-365*day);
 const get=(url,limit)=>read(url,limit,fetcher,Math.max(1,Math.min(timeoutMs,end-Date.now())));
 let list;
 try{
  list=entries(JSON.parse(await get(index,3*1024*1024)),since,until);
 }catch(error){
  if(previous?.checked_at)return previous;
  throw error;
 }
 const old=previous?.checked_pages||{};
 const positives=new Map();
 for(const n of previous?.notices||[]){
  if(n.date>=since&&n.date<=until&&typeof n.url==='string'&&n.url.startsWith(origin+'/')&&
    pathPattern.test(n.url.slice(origin.length)))positives.set(n.url,n);
 }
 const checked_pages={};
 const pending=[],unread=[],retry=[];
 for(const entry of list){
  if(old[entry.path]===entry.revision)checked_pages[entry.path]=entry.revision;
  else if(previous?.deferred?.[entry.path]===entry.revision)retry.push(entry);
  else if(old[entry.path]||positives.has(origin+entry.path))pending.push(entry);
  else unread.push(entry);
 }
 // Re-check corrections to known notices before working back through the archive.
 const waiting=new Map(Object.keys(previous?.deferred||{}).map((key,i)=>[key,i]));
 retry.sort((a,b)=>waiting.get(a.path)-waiting.get(b.path));
 pending.push(...unread,...retry);
 const deferred=Object.fromEntries(retry.map(e=>[e.path,e.revision]));
 let completed=0,failed=0;
 const snapshot=()=>{
  const notices=[...positives.values()].sort((a,b)=>b.date.localeCompare(a.date));
  return {agency:'FDA',checked_at:new Date(now).toISOString(),since:notices.at(-1)?.date??until,until,
   notices,index_since:since,eligible:list.length,pending:pending.length-completed,failed,
   deferred:{...deferred},checked_pages:{...checked_pages}};
 };
 for(const {path,revision} of pending.slice(0,maxPages)){
  if(Date.now()+spacing>=end)break;
  if(spacing)await pause(spacing);
  const url=origin+path;
  try{
   const notice=announcement(await get(url,1536*1024),url);
   if(notice.date<since||notice.date>until)throw Error('FDA date outside window');
   if(notice.upcs.length)positives.set(url,notice);
   else if(positives.has(url))throw Error('Previously identified FDA codes are missing');
   checked_pages[path]=revision;
   delete deferred[path];
   completed++;
  }catch(error){
   failed++;
   if([401,403,429].includes(error.status)||error.status>=500||error.name==='TimeoutError')break;
   delete deferred[path];
   deferred[path]=revision;
   continue;
  }
  // A failed save must stop this batch. Do not mistake it for a failed
  // source page and consume the rest of the queue without a checkpoint.
  if(options.onProgress)await options.onProgress(snapshot());
 }
 if(pending.length&&!completed){
  // A batch of broken pages must not block every later announcement.
  // Rotate those retries without changing the evidence observation date.
  if(previous?.checked_at&&failed)options.onDeferred?.(deferred);
  if(previous?.checked_at)return previous;
  throw Error('FDA notice pages unavailable');
 }
 return snapshot();
}
