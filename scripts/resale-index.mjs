// One global extract. Do not send shopper coordinates to Overpass.
// node scripts/resale-index.mjs [local Overpass TSV]
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const query=String.raw`[out:csv(::type,::id,::lat,::lon,name,shop,clothes,second_hand,"addr:housenumber","addr:street","addr:city","addr:state","addr:country",brand,"contact:phone",phone;true;"\t")][timeout:120];
(nw["shop"="second_hand"]["name"];nw["shop"="charity"]["name"];nw["second_hand"~"^(yes|only)$"]["shop"="clothes"]["name"];);
out center;`;
async function extract(){
 const response=await fetch('https://overpass-api.de/api/interpreter?'+new URLSearchParams({data:query}),{
  signal:AbortSignal.timeout(150000),headers:{'User-Agent':'EthicalAlt/1.0 (https://ethicalalt-production.up.railway.app/scan)'}
 });
 if(!response.ok)throw Error('Overpass '+response.status);
 return response.text();
}
const raw=process.argv[2]?readFileSync(process.argv[2],'utf8'):await extract();
const rows=[];
const clean=value=>value.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,110);
const excluded=/\b(books?|bookshop|bookstore|furniture|mattress|bikes?|bicycles?|cycles?|restore|habitat for humanity|donation (station|point|cent(er|re)|drop)|drop[ -]?off|outlet bins|toys?|electronics|computers?|antique[s]?|records|vinyl|music|automotive|appliances|hardware|sporting goods|used cars|motor(s|cycles?)?|pawn|jewell?ery|kids?|children|baby|babies|bridal|brides?|wedding|once upon a child|bücher|möbel|livres|meubles|librairie)\b/i;
for(const line of raw.split('\n').slice(1)){
 const parts=line.split('\t').map(clean);
 if(parts.length!==16)continue;
 const [type,id,y,x,name,shop,clothes,second,number,street,city,state,country,brand]=parts;
 const lat=Number(y),lng=Number(x);
 if(!['node','way'].includes(type)||!/^\d+$/.test(id)||!name||!x||!y||!(Math.abs(lat)<=90&&Math.abs(lng)<=180))continue;
 if(excluded.test(name+' '+brand)||clothes==='no'||second==='no'||/^(children|babies|wedding|shoes|underwear)(;(children|babies|wedding|shoes|underwear))*$/.test(clothes))continue;
 const category=shop==='clothes'||clothes?'clothes':shop;
 if(!['clothes','charity','second_hand'].includes(category))continue;
 const address=[[number,street].filter(Boolean).join(' '),city,state,country].filter(Boolean).join(', ');
 // Leave phone numbers out of the snapshot. Link to the source record.
 rows.push([type[0]+id,+lat.toFixed(5),+lng.toFixed(5),name,category,address]);
}
if(rows.length<30000||/runtime error:|<remark>/i.test(raw))throw Error('Check completeness of the store extract');
const data={source:'© OpenStreetMap contributors · https://www.openstreetmap.org/copyright',
 license:'ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/',date:new Date().toISOString().slice(0,10),
 fields:['osmId','latitude','longitude','name','category','address'],rows};
const bytes=gzipSync(JSON.stringify(data),{level:9});
writeFileSync('client/src/utils/resale.json.gz',bytes);
console.log(rows.length,bytes.length);
