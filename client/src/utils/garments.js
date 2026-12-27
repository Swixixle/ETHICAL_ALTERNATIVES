import {publishedIndex,candidate} from './productLedger.js';
import {suggestions} from './scanCatalog.js';
import index from './garmentIndex.js';
import {clothing} from './scanClothing.js';
const known=clothing.find(c=>c.maker==='KNOWN SUPPLY');
const goex=clothing.find(c=>c.maker==='GOEX Apparel');
const faherty={
 maker:'Faherty',product:'https://fahertybrand.com',proof:'https://fahertybrand.com/pages/impact',
 source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/faherty-brand-llc/']
};
// B Lab profiles linked on each product, snapshot Dec 27 2026.
const evidence={
 'Faherty':{workers:22.5,environment:25,governance:15.5},
 'GOEX Apparel':{workers:22.8,environment:14.9,governance:18.3},
 'KNOWN SUPPLY':{workers:17,environment:20.8,governance:14.8}
};
const organic='100% organic cotton';
const recycled='100% recycled polyester';
function listing(maker,kind,name,colors,fabric,price,handle){
 const product=new URL('/products/'+handle,maker.product).href;
 return {maker:maker.maker,evidence:evidence[maker.maker],source:maker.source,proof:maker.proof,kind,name,colors:colors.split(' '),fabric,price,product,blend:readBlend(fabric).blend};
}
// USD product snapshot, Dec 27 2026. Color families refer to selected variants.
export const garments=publishedIndex([
 listing(faherty,'T-shirt','Women’s recycled cotton vintage crew tee','black','70% organic cotton, 30% recycled cotton',49,'recycled-cotton-vintage-tee-washed-black'),
 listing(faherty,'Hoodie','Men’s Legend sweater hoodie','black','59% organic cotton, 39% viscose, 2% elastane',148,'legend-sweater-hoodie-heathered-black-twill-3'),
 listing(faherty,'Sweatshirt','Women’s Legend Lounge half-zip sweatshirt','white','59% organic cotton, 39% viscose, 2% elastane',168,'legend-lounge-half-zip-sweatshirt-off-white-1'),
 listing(known,'T-shirt','Unisex crew tee','black',organic,32,'unisex-t-shirt-black'),
 listing(known,'T-shirt','Unisex crew tee · Athletic Heather','gray',organic,32,'unisex-t-shirt-5'),
 listing(known,'T-shirt','Standard tee · Washed Black','black',organic,34,'unisex-standard-tee-washed-black'),
 listing(known,'T-shirt','Standard tee · Butter','yellow',organic,34,'unisex-standard-tee-butter'),
 listing(known,'T-shirt','Standard tee · Salmon','pink',organic,34,'unisex-standard-tee-salmon'),
 listing(goex,'T-shirt','Eco-Cotton tee · Ivory only','cream','50% organic cotton, 50% upcycled cotton',25,'unisex-eco-cotton-short-sleeve-tee'),
 listing(goex,'T-shirt','Eco-Triblend tee · Core colors','gray navy blue red green white','50% polyester, 37% cotton, 13% Tencel',25,'unisex-eco-triblend-tee-core-colors'),
 listing(goex,'T-shirt','Heavyweight cotton tee','black white cream','100% cotton',25,'unisex-heavy-weight-cotton-tee'),
 listing(goex,'T-shirt','Short sleeve performance tee','black yellow gray navy',recycled,18,'unisex-polyester-short-sleeve-tee'),
 listing(goex,'Long sleeve','Long sleeve performance tee','black orange yellow',recycled,25,'unisex-polyester-long-sleeve-tee'),
 listing(known,'Sweatshirt','Crewneck fleece','navy',organic,56,'unisex-crewneck-sweatshirt-2'),
 listing(known,'Sweatshirt','Pocket crewneck · French terry','red',organic,64,'unisex-pocket-crewneck-sweatshirt-1'),
 listing(known,'Hoodie','Pullover fleece','black',organic,64,'unisex-hoodie-black'),
 listing(known,'Hoodie','Pullover fleece · Forest','green',organic,64,'unisex-hoodie-1'),
 listing(known,'Hoodie','Zip hoodie · Taupe','brown',organic,68,'unisex-zip-hoodie-1'),
 listing(goex,'Hoodie','Heathered full zip','gray green','50% cotton, 50% polyester',50,'unisex-heathered-full-zip-hoodie')
]);
export function readBlend(raw){
 const blend={},notes=new Set();
 let body=true;
 for(const line of raw.toLowerCase().split(/\n|;|(?=\b(?:shell|body|lining|trim|collar|ribbing|fill|sleeves)\b)/)){
  if(/^(lining|trim|collar|ribbing|fill|sleeves)\b/.test(line))body=false;
  if(/^(shell|body|main)\b/.test(line))body=true;
  if(!body)continue;
  const rest=line.replace(/(\d+(?:\.\d+)?)\s*%\s*(?:(?:organic|recycled|upcycled|combed|ringspun|pima)\s+)*([a-z]+)/g,(_,n,key)=>{
   const fiber=({elastane:'spandex',lycra:'spandex',polyamide:'nylon',poly:'polyester',pet:'polyester',merino:'wool',lambswool:'wool'})[key]||key;
   if(!/^(cotton|spandex|nylon|polyester|tencel|wool|alpaca|cashmere|mohair|angora|linen|silk|viscose|rayon|modal|lyocell|acrylic|hemp)$/.test(fiber)||+n<=0)notes.add('Check '+_);
   else blend[fiber]=(blend[fiber]||0)+Number(n);
   return '';
  });
  if(rest.includes('%'))notes.add('Check unreadable percentages');
 }
 const total=Object.values(blend).reduce((sum,n)=>sum+n,0);
 if(Math.abs(total-100)>.001)notes.add('Body fibers must total 100%');
 return {blend:notes.size?null:blend,warning:[...notes].join(' · ')};
}
const families={charcoal:'gray',grey:'gray',heather:'gray',ivory:'cream',olive:'green',forest:'green',sand:'cream',taupe:'brown',salmon:'pink',butter:'yellow',wine:'red',teal:'blue',royal:'blue'};
function family(color){
 if(color==='Heathered Black Twill')return 'black';
 const last=color.toLowerCase().split(' ').pop();
 return families[last]||last;
}
const variants=garments.flatMap(p=>(index[p.product.split('/').pop()]||[]).map(v=>({
 ...v,kind:p.kind,product:p.product,family:family(v.color),vector:Int8Array.from(atob(v.features),c=>c.charCodeAt(0))
})));
export function similarity(vector,other){
 let dot=0,a=0,b=0;
 for(let i=0;i<vector.length;i++){
  dot+=vector[i]*other[i];a+=vector[i]**2;b+=other[i]**2;
 }
 return dot/Math.sqrt(a*b)||0;
}
export function visualMatches(vector){
 return variants.map(v=>({...v,similarity:similarity(vector,v.vector)})).sort((a,b)=>b.similarity-a.similarity);
}
const fiberOverlap=(blend,other)=>blend&&other?
 Object.keys(blend).reduce((n,k)=>n+Math.min(blend[k],other[k]||0),0):null;
const photoListings=new Set(garments.map(p=>p.sku_id));
// Additional listings have seller specifications, but no photo vector or price.
// Only the garment type goes into catalog search. Label text stays local.
export function fabricMatches({kind,color,tag='',brand='',budget,preference,priority,style=''},policy){
 if(!policy?.items||budget||priority||!['T-shirt','Long sleeve','Sweatshirt','Hoodie'].includes(kind))return [];
 const {blend}=readBlend(tag);
 const terms=new Set(style.toLowerCase().split(/\W+/).filter(t=>t.length>2));
 const long=kind==='Long sleeve';
 const ranked=[];
 for(const p of suggestions(long?'long sleeve t-shirt':kind,brand,policy)){
  if(p.verification!=='feed'||!p.offer_url||photoListings.has(p.sku_id)||p.tags.includes('kids'))continue;
  if(p.type==='t-shirt'&&long!==/\blong[- ]?sleeve(?:d|s)?\b/i.test(p.name))continue;
  const fabric=p.material_claims.join(', ');
  const other=readBlend(fabric).blend;
  const overlap=fiberOverlap(blend,other);
  if(blend&&!overlap)continue;
  if(preference==='organic'&&!/\borganic cotton\b/i.test(fabric)||
     preference==='recovered'&&!/\b(?:upcycled|recycled)\b/i.test(fabric)||
     preference==='plastic'&&(!other||other.polyester))continue;
  const exact=!!color&&p.tags.some(t=>family(t)===color);
  const styleHits=p.tags.filter(t=>terms.has(t)).length;
  ranked.push({product:p,overlap,exact,styleHits});
 }
 return ranked.sort((a,b)=>b.overlap-a.overlap||Number(b.exact)-Number(a.exact)||b.styleHits-a.styleHits).slice(0,2);
}
export function matches({kind,color,tag,brand='',budget,preference,style='',visual=[],priority=''},policy){
 const {blend}=readBlend(tag);
 const norm=s=>s.toLowerCase().replace(/[^a-z]+/g,' ').trim().replace(/( (inc|apparel|llc|brand|co|company|corp|corporation))+$/,'').replaceAll(' ','');
 const terms=[...new Set(style.toLowerCase().split(/\W+/).filter(t=>t.length>2))];
 return garments.filter(p=>(!kind||p.kind===kind)&&(!budget||p.price<=Number(budget))&&
 norm(brand)!==norm(p.maker)&&
 (preference!=='organic'||p.fabric.includes('organic'))&&
 (preference!=='plastic'||!p.blend.polyester)&&
 (preference!=='recovered'||/upcycled|recycled/.test(p.fabric)))
 .map(p=>candidate(p,brand,policy)).filter(Boolean)
 .map(p=>{
  const overlap=fiberOverlap(blend,p.blend);
  const scored=visual.filter(v=>v.product===p.product);
  const ids=p.check.status?.available_variants;
  const options=(scored.length?scored:variants.filter(v=>v.product===p.product))
   .filter(v=>!Array.isArray(ids)||ids.includes(String(v.id)));
  const chosen=options.find(v=>v.family===color)||options[0];
  if(!chosen)return null;
  const exact=chosen.family===color;
  const words=p.name.toLowerCase().split(/\W+/);
  const details=terms.filter(t=>words.includes(t));
  const score=(overlap??0)*.45+(exact?24:0)+Math.min(20,details.length*10)+36*(chosen.similarity||0);
  const tradeoffs=[];
  if(blend?.spandex&&!p.blend.spandex)tradeoffs.push('No elastane listed. Stretch may differ.');
  if(blend&&!blend.polyester&&p.blend.polyester)tradeoffs.push('Adds polyester.');
  if(overlap===0)tradeoffs.push('No shared body fibers.');
  const similarPhoto=chosen.similarity>=.55;
  const weak=overlap===0||(!exact&&!details.length&&!similarPhoto&&!(overlap>=50));
  // A company preference can break a close tie, never outweigh a big loss in fit.
  const bonus=['workers','governance','environment'].includes(priority)?p.evidence[priority]*.7:0;
  // Explicit fiber sourcing is a tie-breaker, never an environmental impact estimate.
  const sourced=/organic|recycled|upcycled/.test(p.fabric);
  return {...p,overlap,exact,details,tradeoffs,weak,similarPhoto,sourced,score:score+bonus,variantId:chosen.id,
   shade:chosen.color,image:chosen.image,url:p.product+'?variant='+chosen.id};
 }).filter(Boolean).sort((a,b)=>Number(a.weak)-Number(b.weak)||b.score-a.score||Number(b.sourced)-Number(a.sourced)||a.price-b.price);
}

// Separate rating system. Never infer a comparison against a B Lab score.
const directory=new Map([
 ['nike',["It's a start",'Jan 2026']],['adidas',["It's a start",'Jan 2026']],
 ['jordan',["It's a start",'Feb 2026']],['new-balance',["It's a start",'Jan 2026']],
 ['puma',['Good','Nov 2026']],['the-north-face',['Good','Nov 2026']],
 ['fila',['Not good enough','Mar 2026']],['under-armour',['Not good enough','Feb 2026']],
 ['reebok',['We avoid','Apr 2023']],['known-supply',['Good','Jun 2023']]
]);
export function rating(brand){
 const key=brand.toLowerCase().replace(/\s+inc\.?$/,'').trim().replace(/\s+/g,'-');
 const entry=directory.get(key);
 return entry?{label:entry[0],date:entry[1],url:'https://directory.goodonyou.eco/brand/'+key}:null;
}
