// Offline extraction, independent of seller identity, stock and publication.
// A feed's title can identify a garment, but only its own body can supply a blend.
import {makerIntake} from '../../client/src/utils/makerIntake.js';
const intake=new Set(makerIntake.filter(m=>m.category==='apparel').map(m=>m.entity_id));
const apparelMakers=new Set(['known-supply','goex-apparel','harvest-and-mill','faherty',...intake]);
const entities={nbsp:' ',amp:'&',reg:'®',trade:'™',ndash:'–',mdash:'—',quot:'"',apos:"'"};
function linesOf(body){
 return body.replace(/<!--[\s\S]*?-->/g,' ')
  .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  .replace(/<\/(?:p|li|div|td|h[1-6])\s*>|<br\b[^>]*>/gi,'\n')
  .replace(/<[^>]+>/g,'')
  .replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(_,key)=>{
   if(!key.startsWith('#'))return entities[key.toLowerCase()]||' ';
   const n=Number(key.slice(1).replace(/^x/i,'0x'));
   return n<=0x10ffff ? String.fromCodePoint(n) : ' ';
  }).split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean);
}
const normalized=text=>text.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// Multiword types take priority, e.g. a sweater dress is a dress.
function garmentType(text){
 const s=normalized(text);
 if(/\b(?:gifts?|sample|swatch|dog|pet|tote|bag|blanket|apron|fabric by the yard)\b/.test(s))return '';
 if(/\b(?:boyshorts?|boxers?|briefs?|thong|cheeky|bikini underwear)\b/.test(s))return 'underwear';
 if(/\b(?:bralette|bra)\b/.test(s))return 'bra';
 if(/\bsocks?\b/.test(s))return 'socks';
 if(/\b(?:ballcap|hat|cap(?! sleeve))\b/.test(s))return 'hat';
 if(/\bbeanie\b/.test(s))return 'beanie';
 if(/\bscarf\b/.test(s))return 'scarf';
 if(/\bdress(?:es)?\b/.test(s)&&!/\bdress shirt\b/.test(s))return 'dress';
 if(/\bskirts?\b/.test(s))return 'skirt';
 if(/\bskort\b/.test(s))return 'skort';
 if(/\bromper\b/.test(s))return 'romper';
 if(/\boveralls?\b/.test(s))return 'overalls';
 if(/\bjeans\b/.test(s))return 'jeans';
 if(/\b(?:pants?|sweatpants?|trousers?|joggers?)\b/.test(s))return 'pants';
 if(/\b(?:shorts|sweatshorts?)\b|\bshort(?:$| \d)/.test(s))return 'shorts';
 if(/\b(?:coats?|topcoat|parka)\b/.test(s))return 'coat';
 if(/\b(?:jackets?|shacket)\b/.test(s))return 'jacket';
 if(/\bvest\b/.test(s))return 'vest';
 if(/\b(?:hoodies?|hooded sweatshirt|fleece hood|zip hood)\b/.test(s))return 'hoodie';
 if(/\b(?:sweatshirts?|fleece crew|fleece pullover)\b/.test(s))return 'sweatshirt';
 if(/\bcardigan\b/.test(s))return 'cardigan';
 if(/\btank\b/.test(s))return 'tank top';
 if(/\bpolo\b/.test(s)&&!/\bpolo sweater\b/.test(s))return 'polo';
 if(/\b(?:tees?|t shirts?|tshirts?)\b/.test(s))return 't-shirt';
 if(/\b(?:shirts?|overshirt|henley|button ups?|rugby)\b/.test(s))return 'shirt';
 if(/\b(?:sweater|sweaters)\b/.test(s))return 'sweater';
 if(/\b(?:top|camisole|turtleneck|pullover)\b/.test(s)&&!/\bmitten\b/.test(s))return 'top';
 return '';
}
function typeFor(p,lines,intakeListing){
 const stem=p.title.split(/\s[-–—]\s/)[0];
 if(/\b(?:sample|assorted|gift|dog|swatch|mystery|bundle pack)\b/i.test(stem))return;
 const pieces=stem.split(/\s*(?:\+|&|\/|\band\b)\s*/i).map(garmentType).filter(Boolean);
 if(new Set(pieces).size>1)return;
 let byName=garmentType(stem);
 if(intakeListing&&/\bcardi$/i.test(stem)&&!byName)byName='cardigan';
 if(!byName&&/\bflannel$/i.test(stem)&&lines.some(s=>/\bbutton[ -]up flannel\b/i.test(s)))byName='shirt';
 if(!byName&&/\blong sleeve$/i.test(stem)&&lines.some(s=>/\b(?:top|crew neck long sleeve)\b/i.test(s)))byName='top';
 if(!byName&&/\bcrew$/i.test(stem)&&lines.some(s=>/\bsweatshirt\b/i.test(s)))byName='sweatshirt';
 if(!byName&&/\bcpo$/i.test(stem)&&lines.some(s=>/\bshirt jacket\b/i.test(s)))byName='jacket';
 const byKind=typeof p.product_type==='string'?garmentType(p.product_type):'';
 if(byName&&byKind&&byName!==byKind){
  // Only allow broad department names when the title supplies a subtype.
  const department=intakeListing&&normalized(p.product_type);
  const compatible=(byName==='hoodie'&&byKind==='sweatshirt')||
   (department==='top'&&['cardigan','t-shirt'].includes(byName))||
   (department==='shirt'&&byName==='t-shirt')||
   (byKind==='sweater'&&['cardigan','hoodie','polo','top'].includes(byName));
  if(!compatible)return;
 }
 return byName||byKind;
}

// Strip trade names only when followed by an explicit fiber. "Tencel" on
// its own stays Tencel since it does not specify lyocell versus modal.
function fiber(raw){
 const name=raw.toLowerCase().replace(/[®™]/g,' ').replace(/\s+/g,' ').trim()
  .replace(/^(?:repreve (?:takeback )?|lenzing ecovero |tencel (?=lyocell|modal)|(?:birla (?:cellulose )?)?livaeco |good earth |responsible wool standard \(rws\) )/,'')
  .replace(/^(?:heavyweight |usa |ringspun |regenerative |stretch |extrafine |baby )+/,'')
  .replace(/^(organic )?french terry cotton$/,'$1cotton')
  .replace(/ (?:usa grown(?: heavyweight fleece)?|slub|fleece|sweater|flannel|twill|ribbed|jersey|grindal rib|rib|satin|gauze|beefy pigment|seer ?sucker (?:stripe|check)|terry|[-–] 7oz|[-–] water-wicking and breathable|\(7\.5 oz\))$/,'');
 if(!/^(?:(?:organic|recycled|upcycled) )?(?:(?:supima|pima) )?(?:cotton|polyester|pet|linen|nylon|polyamide(?: nylon| fiber)?|spandex|lycra|elastane|elastic|rayon|viscose|lyocell|modal|tencel|acrylic|silk|cashmere|wool|merino wool|alpaca|yak)$/.test(name))return;
 return name.replace(/\b(pet|lycra|supima|tencel)\b/,s=>({pet:'PET',lycra:'Lycra',supima:'Supima',tencel:'Tencel'}[s]));
}
function composition(spec){
 const value=spec.replace(/^(?:material|fabric|content|composition|fiber content)\s*:\s*/i,'')
  // Keep the whole seller statement as evidence. Extract only its composition.
  .replace(/^(100%) fairtrade and gots certified (organic cotton) that was grown and harvested close to our factory in [a-z ]+, and dyed with non-toxic dyes\.$/i,'$1 $2')
  .replace(/\s*;\s*(?:(?:4hole legend|troca faherty logo) buttons)?$/i,'').replace(/\.$/,'');
 const parts=value.split(/(?:\s*[,/|]\s*|\s+)(?=\d+\s*%)/);
 const claims=new Map();
 let total=0;
 for(const part of parts){
  const match=part.match(/^([1-9]\d{0,2})\s*%\s*(.+)$/);
  if(!match)return;
  const material=fiber(match[2]);
  if(!material)return;
  total+=Number(match[1]);
  // A branded recycled fraction and an unbranded one may normalize to the
  // same fiber. Keep the raw distinction in evidence and add them only here.
  claims.set(material,(claims.get(material)||0)+Number(match[1]));
 }
 return total===100?[...claims].map(([name,n])=>n+'% '+name):undefined;
}

const explicit=/^(?:material|fabric|content|composition|fiber content)\s*:/i;
const variant=/\b(?:varies|vary|depending|differs|different blends|separate blends|except|excluding|other colors|heathers? only)\b/i;
const layer=/\b(?:lining|liner|lined|shell(?! buttons)|batting|insulation|filled with|down blend|sherpa backing|down fill)\b/i;
function materialFor(lines){
 const relevant=lines.filter(line=>line.includes('%')&&!/\b(?:save \d+%|\d+% off|100% domestic supply chain)(?!\w)/i.test(line))
  .map(s=>s.replace(/^Lightweight USA Fleece\s*\|\s*(.+)\s*\|\s*7\.2 oz$/i,'$1').trim());
 if(!relevant.length)return {reason:'missing_material_spec'};
 if(lines.some(s=>variant.test(s)&&/\b(?:materials?|colors?|fabric|blend|cotton|polyester|fibers?)\b/i.test(s)))return {reason:'variant_dependent'};
 if(lines.some(s=>/^(?:heathers?|solids?|trim|pockets?|straps?|collar|cuffs?|accents?|decoration|zipper)\s*:/i.test(s)))return {reason:'component_specific'};
 if(lines.some(s=>layer.test(s)))return {reason:'layer_specific'};
 const specs=relevant.some(s=>explicit.test(s))?relevant.filter(s=>explicit.test(s)):relevant.filter(s=>/^\d+\s*%/.test(s));
 if(!specs.length)return {reason:'missing_material_spec'};
 const evidence=specs[0],claims=composition(evidence);
 if(specs.length>1){
  // A second specification might be a color, lining or different product.
  if(specs.some(s=>s!==evidence))return {reason:'conflicting_materials'};
 }
 if(!claims||evidence.length>240)return {reason:'incomplete_materials'};
 for(const other of relevant){
  if(other===evidence)continue;
  // Allow a repeated 100% assertion in narrative text only when it agrees
  // with the explicit line. A collar or accent must never imply a body blend.
  const match=other.match(/\b100%\s+(?:(?:soft|responsibly sourced|regenerative)\s+)*(organic )?(?:heirloom (?:tan-green|brown-grown) )?((?:pima )?cotton|linen|wool|polyester)\b/i);
  if(!match||other.split('%').length!==2||claims.length!==1||
     claims[0].toLowerCase()!=='100% '+((match[1]||'')+match[2]).toLowerCase())return {reason:'conflicting_materials'};
 }
 return {evidence,material_claims:claims};
}

const attributes=new Set(('black navy white blue green red pink gray brown grey cream charcoal olive yellow orange purple tan taupe beige natural '+
 'washed stripe striped graphic plaid solid fleece cropped hooded crewneck zip zippered quilted heavyweight lightweight long short sleeve relaxed oversized unisex').split(' '));
export function apparelEvidence(product,maker_id){
 if(!apparelMakers.has(maker_id))return {reason:'unsupported_apparel_store'};
 if(typeof product?.title!=='string'||!product.title.trim()||product.title.length>300)return {reason:'missing_title'};
 if(typeof product.body_html!=='string'||product.body_html.length>100000)return {reason:'missing_material_spec'};
 const lines=linesOf(product.body_html);
 const labels=intake.has(maker_id)&&Array.isArray(product.tags)?
  new Set(product.tags.filter(t=>typeof t==='string').map(normalized)):new Set();
 const boyshort=normalized(product.title)==='boy short';
 // A women's underwear style is easily mistaken for children's outerwear.
 if(boyshort&&(!labels.has('underwear')||!labels.has('women')))return {reason:'ambiguous_apparel_type'};
 const type=boyshort?'underwear':typeFor(product,lines,intake.has(maker_id));
 if(!type)return {reason:'ambiguous_apparel_type'};
 if(type==='socks'&&lines.some(s=>/\bsilicone gripp?ers?\b/i.test(s)))return {reason:'variant_dependent'};
 const material=materialFor(lines);
 if(material.reason)return material;
 const title=normalized(product.title),kind=normalized(typeof product.product_type==='string'?product.product_type:'');
 const fibers=material.material_claims.join(' ').toLowerCase();
 const narrative=lines.join(' ').toLowerCase()
  .replace(/\b(?:than cotton|rather than a cotton blank|distinct from our cotton|cashmere-like)\b/g,'');
 for(const name of ['cotton','polyester','wool','linen','cashmere','alpaca','silk','nylon','organic','upcycled','recycled']){
  if(title.split(' ').includes(name)&&!fibers.split(' ').includes(name))return {reason:'title_material_conflict'};
 }
 for(const word of narrative.match(/\b(?:cotton|polyester|wool|linen|cashmere|alpaca|silk|nylon|acrylic|viscose|leather|spandex|elastane|lyocell|modal|yak)\b/g)||[]){
  if(!fibers.includes(word))return {reason:'description_material_conflict'};
 }
 // The beneficiary named after “socks that ...” isn't a color or size group.
 const item=type==='socks'?title.replace(/\bsocks? that .+$/,'socks'):title;
 const tags=new Set([type,...item.split(' ').filter(word=>attributes.has(word)),...fibers.match(/[a-z]+/g)]);
 const audience=(boyshort?'':item)+' '+kind;
 if(/\b(?:kids?|youth|boys?|girls?|infant|toddler)\b/.test(audience))tags.add('kids');
 if(/\b(?:women|womens|ladies)\b/.test(audience))tags.add('women');
 if(/\b(?:men|mens)\b/.test(audience))tags.add('men');
 if(!tags.has('kids')&&!tags.has('unisex')&&!tags.has('women')&&!tags.has('men')&&labels.has('women')!==labels.has('men')){
  tags.add(labels.has('women')?'women':'men');
 }
 return {type,tags:[...tags],...material};
}
