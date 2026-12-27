// Organization-only SDN review leads. An exact or approximate name match
// never establishes the identity, status or ownership of a company.
// Schema https://ofac.treasury.gov/recent-actions/20240507_44
const root='https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
const source=root+'SDN.XML';
const publisher='https://wc2h-sls-prod-public-published.s3.us-gov-west-1.amazonaws.com';
const maxBytes=64*1024*1024;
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

// Strong organization aliases are eligible. A weak AKA on its own cannot
// trigger a hold (OFAC FAQ 122). No retailer, officer or narrative matching.
const primaryKey=s=>s.normalize('NFKC').toLowerCase().replace(/&/g,' and ')
 .replace(/[.'’]/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
 .replace(/\bincorporated$/,'inc').replace(/\bcorporation$/,'corp')
 .replace(/\blimited$/,'ltd').replace(/\blimited liability company$/,'llc');
const suffix=/ (?:llc|ltd|inc|corp|company|co|plc|gmbh|ag|sa|sarl|bv|nv|srl|spa|llp|limited)$/;
const common=new Set([
 'the and international national transport transportation transit services service trading trade group',
 'industrial industry industries development capital holdings holding general global united american',
 'technology technologies enterprises enterprise investment investments management financial bank trust',
 'supply energy logistics oil power markets market marketing business company construction manufacturing',
 'shipping import export retail products food foods fashion apparel clothing brands solutions central first',
 'east west north south new asia middle eastern city state china limited systems commercial partners',
 'resources production sales insurance electronics communications engineering distribution corporation',
 'natural design india california security associates'
].join(' ').split(' '));
const distinctive=t=>t.length>=4&&!common.has(t)&&/\p{L}/u.test(t);
const cyrillic={
 а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',
 м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',
 щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya',і:'i',ї:'yi',є:'ye',ґ:'g'
};
function roman(s){
 // Limited Latin accent folding and Cyrillic transliteration. Keep other
 // scripts intact. Where published, strong native-script names still match.
 return s.replace(/[а-яёіїєґ]/gu,c=>cyrillic[c])
  .replace(/[ßøæœłđ]/g,c=>({ß:'ss',ø:'o',æ:'ae',œ:'oe',ł:'l',đ:'d'})[c])
  .normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1').normalize('NFC');
}
function keys(s){
 const direct=primaryKey(s);
 const folded=roman(direct);
 const stem=folded.replace(/^ooo /,'').replace(suffix,'').replace(suffix,'');
 const parts=stem.split(' ').sort(),anchors=[...new Set(parts.filter(distinctive))];
 return {direct,folded,stem,parts,anchors};
}
// Only one insertion, deletion, substitution or adjacent transposition.
function oneEdit(a,b){
 if(Math.min(a.length,b.length)<6||Math.abs(a.length-b.length)>1||
    !/^[a-z]+$/.test(a)||!/^[a-z]+$/.test(b)||!distinctive(a)||!distinctive(b))return false;
 let i=0;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+(a.length>b.length))===b.slice(i+(b.length>a.length));
 return a.slice(i+1)===b.slice(i+1)||
  (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function changedToken(a,b){
 if(a.parts.length!==b.parts.length||a.parts.length>12)return false;
 // Exact distinctive anchor plus exactly one different distinctive token.
 const leftover=[...b.parts],removed=[];
 for(const token of a.parts){
  const i=leftover.indexOf(token);
  if(i===-1)removed.push(token);
  else leftover.splice(i,1);
 }
 return removed.length===1&&oneEdit(removed[0],leftover[0]);
}
function add(map,key,value){
 if(!key)return;
 if(!map.has(key))map.set(key,new Set());
 map.get(key).add(value);
}
function indexSubjects(entities){
 const direct=new Map(),folded=new Map(),anchors=new Map(),ids=new Map(),leis=new Map();
 for(const row of entities){
  const id=row?.entity_id;
  if(typeof id!=='string'||!id.trim())throw Error('Missing public identity');
  const all=[row.registered_name,...(row.names||[]),...(row.aliases||[]),...(row.dbas||[])].filter(s=>s!==undefined);
  if(!all.length||[row.names,row.aliases,row.dbas].some(v=>v!==undefined&&!Array.isArray(v)))
   throw Error('Missing public name');
  if(row.ofac_uid!==undefined){
   if(!/^[1-9]\d{0,12}$/.test(row.ofac_uid))throw Error('Invalid OFAC identifier');
   add(ids,String(row.ofac_uid),id);
  }
  if(row.lei!==undefined){
   if(typeof row.lei!=='string'||!/^[A-Z0-9]{18}\d{2}$/i.test(row.lei))throw Error('Invalid LEI');
   add(leis,row.lei.toUpperCase(),id);
  }
  for(const name of new Set(all)){
   if(typeof name!=='string'||name.length>512)throw Error('Invalid name');
   for(const part of name.split(/\s+(?:d[./]?b[./]?a\.?|doing business as)\s+/i)){
    const k=keys(part);
    if(!k.direct)throw Error('Missing name');
    add(direct,k.direct,id);
    add(folded,k.folded,id);
    const candidate={...k,id};
    for(const token of k.anchors)add(anchors,token,candidate);
   }
  }
 }
 if(!direct.size)throw Error('No screening subjects');
 return {direct,folded,anchors,ids,leis};
}
function checkOrganization(text,uid,primary,index,hits){
 const match=(id,reason,level='review')=>{
  const key=JSON.stringify([uid,id]);
  const prior=hits.get(key);
  if(!prior||prior.level==='possible'&&level==='review')
   hits.set(key,{entity_id:id,ofac_uid:uid,level,reason});
 };
 for(const id of index.ids.get(uid)||[])match(id,'ofac_uid');
 for(const [,record] of text.matchAll(/<id>([\s\S]*?)<\/id>/g)){
  if(!/<idType>Legal Entity (Number|Identifier(?: \(LEI\))?)<\/idType>/.test(record))continue;
  const lei=record.match(/<idNumber>([a-zA-Z0-9]{18}\d{2})<\/idNumber>/)?.[1];
  if(lei)for(const id of index.leis.get(lei.toUpperCase())||[])match(id,'lei');
 }
 function compare(name,reason){
  const k=keys(name);
  for(const id of index.direct.get(k.direct)||[])match(id,reason);
  if(k.anchors.length>=2||k.anchors.some(a=>a.length>=5))
   for(const id of index.folded.get(k.folded)||[])match(id,'transliteration','possible');
  for(const anchor of k.anchors)for(const subject of index.anchors.get(anchor)||[]){
   if(k.stem===subject.stem&&(k.anchors.length>=2||anchor.length>=8))
    match(subject.id,'legal_form','possible');
   if(k.anchors.length<2||subject.anchors.length<2)continue;
   if(k.parts.join(' ')===subject.parts.join(' '))match(subject.id,'token_order','possible');
   else if(changedToken(k,subject))match(subject.id,'one_edit','possible');
  }
 }
 compare(primary,'primary_name');
 const aliases=text.split('<aka>');
 if(aliases.length!==text.split('</aka>').length)throw Error('Incomplete alias list');
 for(const block of aliases.slice(1)){
  const alias=block.slice(0,block.indexOf('</aka>'));
  const category=alias.match(/<category>(strong|weak)<\/category>/)?.[1];
  const name=alias.match(/<lastName>([^<]+)<\/lastName>/)?.[1];
  if(!category||!name||alias.includes('<firstName>'))throw Error('Invalid organization alias');
  if(category==='strong')compare(decode(name),'strong_alias');
 }
}

async function screen(body,index,now){
 let size=0,count=0,expected=null,carry='',entities=0;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 const hits=new Map(),organizationIds=new Set();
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
   const name=decode(primary[2]).trim();
   if(!name)throw Error('Missing organization name');
   entities++;
   checkOrganization(text,primary[1],name,index,hits);
  }
 }
 if(!/^\s*<\/sdnList>\s*$/.test(carry+decoder.decode())||count!==expected||!entities)
  throw Error('Incomplete SDN XML');
 return [...hits.values()];
}

export async function screenTreasury(entities,{fetcher=globalThis.fetch,now=new Date(),onMatch}={}){
 const checked_at=now.toISOString();
 try{
  const index=indexSubjects(entities);
  const hits=await screen(await download(fetcher),index,now);
  const reviews=new Set(),possible=new Set();
  for(const hit of hits){
   (hit.level==='review'?reviews:possible).add(hit.entity_id);
   // No partial callbacks on a malformed feed. Only the offline reviewer
   // can request official IDs, never names, aliases or personal details.
   if(onMatch)await onMatch({...hit});
  }
  for(const id of reviews)possible.delete(id);
  return {checked_at,source,status:'ok',reviews:[...reviews].sort(),possible:[...possible].sort()};
 }catch{
  return {checked_at,source,status:'unknown',reviews:[],possible:[]};
 }
}
