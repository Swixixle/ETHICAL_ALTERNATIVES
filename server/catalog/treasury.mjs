// Limited screen against the primary names of OFAC's SDN "Entity" entries.
// No fuzzy matching, OFAC aliases, ownership inference or identity assertions.
// Schema https://ofac.treasury.gov/recent-actions/20240507_44
const root='https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
const source=root+'SDN.XML';
const publisher='https://wc2h-sls-prod-public-published.s3.us-gov-west-1.amazonaws.com';
const maxBytes=64*1024*1024;
const sameName=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const escapes={amp:'&',lt:'<',gt:'>',apos:"'",quot:'"'};
function decode(name){
 if(/&(?!(?:amp|lt|gt|apos|quot|#\d+|#x[\da-fA-F]+);)/.test(name))throw Error('Unexpected XML reference');
 return name.replace(/&([^;]+);/g,(_,symbol)=>Object.hasOwn(escapes,symbol)?escapes[symbol]:
  String.fromCodePoint(symbol.startsWith('#x')?parseInt(symbol.slice(2),16):Number(symbol.slice(1))));
}

async function download(fetcher){
 const options={redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(45000),
  headers:{Accept:'text/xml, application/xml','User-Agent':'EthicalAlt catalog monitor/1.0'}};
 let res=await fetcher(source,options);
 // SLS currently issues a temporary URL for a Treasury GovCloud object.
 // Only the fixed public export URL is ever returned or logged.
 if([301,302,303,307,308].includes(res.status)){
  await res.body?.cancel();
  const target=new URL(res.headers.get('location'));
  if(target.origin!==publisher||target.username||target.password||
     !/^\/Published\/[\da-f-]+\/\d{4}-\d{2}-\d{2}\/[\da-f-]+\/SDN\.XML$/i.test(target.pathname))
   throw Error('Unexpected publication location');
  res=await fetcher(target.href,options);
 }
 if(res.status!==200||res.redirected||!res.body||Number(res.headers.get('content-length'))>maxBytes||
    !/^(?:text|application)\/xml\b/i.test(res.headers.get('content-type')||'')){
  await res.body?.cancel();
  throw Error('Missing SDN XML');
 }
 return res.body;
}

// Consume the fixed SLS XML layout a record at a time. Treat unrecognized
// formats, incomplete downloads and missing publication metadata as failures.
function header(text,now){
 if(text.length>4096||!text.includes('xmlns="'+root+'XML"'))throw Error('Wrong SDN namespace');
 const h=text.match(/^\s*(?:<\?xml [^?]*\?>\s*)?<sdnList [^>]+>\s*<publshInformation>\s*<Publish_Date>(\d\d)\/(\d\d)\/(\d{4})<\/Publish_Date>\s*<Record_Count>([1-9]\d{0,5})<\/Record_Count>\s*<\/publshInformation>\s*$/);
 if(!h)throw Error('Invalid publication header');
 const date=h[3]+'-'+h[1]+'-'+h[2];
 const published=new Date(date);
 if(published.toISOString().slice(0,10)!==date||published>now||now-published>45*86400000)
  throw Error('Stale publication');
 return Number(h[4]);
}

async function screen(body,names,now){
 let size=0,count=0,expected=null,carry='',entities=0;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 const hits=new Set(),organizationIds=new Set();
 for await(const chunk of body){
  size+=chunk.byteLength;
  if(size>maxBytes)throw Error('Oversized list');
  const records=(carry+decoder.decode(chunk,{stream:true})).split('</sdnEntry>');
  carry=records.pop();
  if(carry.length>262144)throw Error('Oversized record');
  for(let text of records){
   if(expected===null){
    const start=text.indexOf('<sdnEntry>');
    expected=header(text.slice(0,start),now);
    text=text.slice(start);
   }
   if(++count>expected||text.length>262144||text.includes('<!')||
      !/^\s*<sdnEntry>\s*<uid>\d+<\/uid>/.test(text)||
      text.indexOf('<sdnEntry>')!==text.lastIndexOf('<sdnEntry>')||
      text.indexOf('<sdnType>')!==text.lastIndexOf('<sdnType>'))throw Error('Invalid record');
   const type=text.match(/<sdnType>(Individual|Entity|Vessel|Aircraft)<\/sdnType>/)?.[1];
   if(!type)throw Error('Unknown listing type');
   if(type!=='Entity')continue;
   const primary=text.match(/^\s*<sdnEntry>\s*<uid>(\d+)<\/uid>\s*<lastName>([^<]+)<\/lastName>\s*<sdnType>Entity<\/sdnType>/);
   if(!primary||organizationIds.has(primary[1]))throw Error('Missing or repeated organization');
   organizationIds.add(primary[1]);
   const name=sameName(decode(primary[2]));
   if(!name)throw Error('Missing organization name');
   entities++;
   for(const entity of names.get(name)||[])hits.add(entity);
  }
 }
 if(!/^\s*<\/sdnList>\s*$/.test(carry+decoder.decode())||count!==expected||!entities)
  throw Error('Incomplete SDN XML');
 return [...hits].sort();
}

export async function screenTreasury(entities,{fetcher=globalThis.fetch,now=new Date()}={}){
 const checked_at=now.toISOString();
 try{
  const names=new Map();
  for(const row of entities){
   if(!row?.entity_id||typeof row.entity_id!=='string'||!Array.isArray(row.names)||!row.names.length)
    throw Error('Missing public identity');
   for(const raw of row.names){
    if(typeof raw!=='string'||!raw.trim())throw Error('Missing name');
    const name=sameName(raw);
    if(!names.has(name))names.set(name,new Set());
    names.get(name).add(row.entity_id);
   }
  }
  if(!names.size)throw Error('No screening subjects');
  const reviews=await screen(await download(fetcher),names,now);
  return {checked_at,source,status:'ok',reviews};
 }catch{
  return {checked_at,source,status:'unknown',reviews:[]};
 }
}
