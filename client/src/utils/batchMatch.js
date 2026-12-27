import {makerIdentity} from './makerLedger.js';
import {suggestedItem} from './scanMatch.js';

// Item types are a closed vocabulary. Never build a regular expression or
// an outbound search term from arbitrary merchant text or a photographed tag.
const apparel={
 't-shirt':/\b(?:t ?shirts?|tees?)\b/,shirt:/\b(?:shirts?|overshirts?|henleys?|button ups?|button downs?)\b/,
 hoodie:/\b(?:hoodies?|hoody|hooded sweatshirt|hooded pullover)\b/,
 sweatshirt:/\b(?:sweatshirts?|crewnecks?|fleece pullovers?)\b/,
 jacket:/\b(?:jackets?|shackets?)\b/,sweater:/\bsweaters?\b/,cardigan:/\bcardigans?\b/,
 pants:/\b(?:pants?|trousers?|joggers?|sweatpants?|chinos?)\b/,shorts:/\b(?:shorts|sweatshorts)\b/,
 jeans:/\b(?:jeans|denim pants)\b/,'tank top':/\btanks?(?: tops?)?\b/,top:/\b(?:tops?|camisoles?|turtlenecks?)\b/,
 vest:/\bvests?\b/,polo:/\bpolos?\b/,coat:/\b(?:coats?|parkas?)\b/,dress:/\bdress(?:es)?\b/,
 skirt:/\bskirts?\b/,skort:/\bskorts?\b/,romper:/\brompers?\b/,overalls:/\boveralls?\b/,
 hat:/\b(?:hats?|caps?|ballcaps?)\b/,beanie:/\bbeanies?\b/,scarf:/\b(?:scarves|scarfs?)\b/,
 socks:/\bsocks?\b/,underwear:/\b(?:underwear|briefs?|boxers?|boyshorts?)\b/,bra:/\b(?:bras?|bralettes?)\b/
};
const food={
 coffee:/\b(?:coffee|espresso|french roast)\b/,tea:/\b(?:tea|chai)\b/,
 chocolate:/\bchocolate\b/,'chocolate-chips':/\bchocolate chips?\b/,
 'tortilla-chips':/\b(?:tortilla|corn|nacho) chips?\b/,cocoa:/\b(?:cocoa|hot chocolate)\b/,
 'olive-oil':/\bolive oil\b/,nuts:/\b(?:nuts|almonds|cashews|walnuts|pecans)\b/
};
const household={
 'oxygen-boost':/\b(?:laundry booster|oxygen (?:boost(?:er)?|brightener|bleach|powder)|bleach alternative)\b/,
 'stain-remover':/\bstain (?:stick|remover)\b/,
 'surface-cleaner':/\b(?:all purpose|multi ?purpose|multi surface|surface)(?: home)? cleaner\b/
};
const groups={apparel,food,household};
const types=Object.entries({...apparel,...food,...household});
export const words=value=>String(value??'').normalize('NFKD').toLowerCase()
 .replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const kids=/\b(?:kids?|childrens?|youth|junior|boys?|girls?|toddler|infant|baby)\b/;
const containers=/\b(?:mugs?|cups?|tumblers?|bags?|bottles?|backpacks?|totes?|rucksacks?)\b/;
const modifiers=new Set(('black white blue navy gray grey brown tan green red yellow orange pink cream purple beige olive charcoal burgundy taupe natural '+
 'striped plaid floral solid graphic oversized cropped fitted vintage running athletic hooded quilted canvas jersey zip zippered heavyweight lightweight long short sleeve relaxed wide crewneck '+
 'wool cotton linen silk denim leather fleece recycled upcycled organic polyester nylon cashmere alpaca acrylic spandex elastane polyamide polyurethane synthetic synthetics plastic vegan hemp viscose rayon lyocell modal '+
 'men mens women womens unisex kids kid junior children childrens youth boys girls baby toddler infant '+
 'hot light medium dark milk white espresso ethiopian decaf ground whole bean french roast green black chai herbal rooibos ginger jasmine oolong puer matcha mint coconut caramel baking unsweetened '+
 'dried almonds cashews walnuts pecans mango pineapple raisins plain unflavored nacho corn salted unsalted roasted unroasted extra virgin unscented refill spray concentrate tablets tablet dairy').split(' '));
const differentItem=/\b(makers?|machines?|grinders?|tables?|laces?|rack|patterns?|posters?|stickers?|pins?|charms?|cases?|shoe polish|dolls?|patches?|accessories|dress shirts?|dress pants|bottle sleeves?|lids?|holders?|replacement|filters?|bottle caps?|jackets? for bottles?|coffee pots?|coffee pods?|coffee capsules?|coffee syrup|coffee ice cream)\b/;
const excluded=/\b(?:dog|pet|doll|costume|patterns?|patches?|fabric by the yard|rack|hanger|suitcases?|disinfectant|sanitizer|antibacterial)\b/;
const noFood=/\b(?:white chocolate|cookies?|ice cream|syrup|protein|milkshake|cakes?|instant|pods?|capsules?|grinders?|filters?|makers?|creamers?|iced|bottled|butter|flour|extract|allerg(?:y|ies)|vegan|spreads?|sliced|towels?|matcha|latte|cold brew|concentrate|tea tree|soap|shampoo|candles?|scrub|lotion)\b/;
const fibers=['cotton','wool','linen','silk','leather','denim','cashmere','polyester','nylon','alpaca','organic','recycled','upcycled','hemp','viscose','rayon','lyocell','modal','spandex','elastane','acrylic','polyamide','polyurethane'];
const synthetic=/\b(?:polyester|spandex|elastane|nylon|acrylic|polyamide|polyurethane)\b/;
const animal=/\b(?:leather|wool|cashmere|alpaca|silk|suede|down)\b/;
function exclusions(text){
 const avoid=new Set();
 for(const m of text.matchAll(/\b(?:no|not|without|avoid|excluding|non|free of|free from) (?:any |added )?(\w+(?: (?:or|and) \w+)*)\b/g))
  for(const term of m[1].split(/ (?:or|and) /))avoid.add(term);
 for(const m of text.matchAll(/\b(\w+) free\b/g))if(!text.slice(m.index+m[0].length).match(/^ (?:of|from) /))avoid.add(m[1]);
 return [...avoid];
}

// Keep compound garment names and food forms distinct. If the label contains
// multiple unrelated item types, ask the scanner to wait for a clearer view.
export function intent(text){
 let found=types.filter(([,pattern])=>pattern.test(text)).map(([type])=>type);
 const prefer=(primary,...variants)=>{
  if(found.includes(primary))found=found.filter(t=>!variants.includes(t));
 };
 prefer('jacket','shirt');prefer('t-shirt','shirt');prefer('polo','shirt');
 prefer('tank top','top');prefer('dress','sweater','t-shirt');
 if(/\bcrewneck\b/.test(text)&&!apparel.sweatshirt.test(text.replace(/\bcrewneck\b/g,'')))
  for(const garment of ['t-shirt','sweater','top','dress'])prefer(garment,'sweatshirt');
 prefer('hoodie','sweatshirt');prefer('jeans','pants');prefer('cardigan','sweater');
 prefer('chocolate-chips','chocolate');prefer('cocoa','chocolate');
 if(/\b(?:high|low) top sneakers?\b/.test(text))found=found.filter(t=>t!=='top');
 if(/\b(?:yoga pants|dress pants|dress shirts?)\b/.test(text))found=[];
 if(containers.test(text))found=[];
 const type=found[0],category=type&&Object.keys(groups).find(k=>Object.hasOwn(groups[k],type));
 const terms=new Set(text.split(' ')),avoid=exclusions(text);
 for(const term of avoid)terms.delete(term);
 const blocked=found.length>1||excluded.test(text)||differentItem.test(text)||
  (category==='apparel'&&/\b(?:shoes?|sneakers?|leggings|detergent|shampoo)\b/.test(text))||
  (category==='food'&&(avoid.length>0||noFood.test(text)||type!=='olive-oil'&&terms.has('oil')||
    type!=='cocoa'&&terms.has('powder')||type==='nuts'&&/\b(?:milk|bars?)\b/.test(text)))||
  (category==='household'&&/\b(?:chlorine|dishwasher|toilet|teeth|skin|body|carpet|pool)\b/.test(text));
 const pure=category==='apparel'&&(terms.has('pure')||/\b100(?: percent)? (?:organic )?(?:cotton|linen|wool|silk|hemp|cashmere)\b/.test(text));
 return {text,type,category,blocked,terms,avoid,pure,container:containers.test(text),youth:kids.test(text)};
}

export function feedCard(product,source){
 const family=groups[product.category];
 const maker=makerIdentity(product.maker);
 if(product.verification!=='feed'||product.review_status!=='published'||!maker||!family||!Object.hasOwn(family,product.type)||!Array.isArray(product.tags)||
    !product.tags.every(t=>typeof t==='string'&&t.trim())||!Array.isArray(product.material_claims))return;
 const focus=['materials'];
 if(/ownership/i.test(maker.labor_scope))focus.push('ownership');
 else if(/wage|worker|employment|pay|labor|fair trade/i.test(maker.labor_scope))focus.push('workers');
 else focus.push('production');
 return {...product,focus,proof:product.labor_source,source:source||maker.outside,match:family[product.type],
  detail:'Listed by '+maker.name+' · '+product.material_claims.join(' · ')};
}

export function relevant(query,p){
 const {text,type,category,terms,avoid,youth,pure}=query;
 if(query.blocked||!p.match.test(text))return false;
 if(category&&p.category!==category)return false;
 if(p.verification==='feed'&&p.type!==type)return false;
 if(p.category==='apparel'){
  if(youth!==p.tags.includes('kids'))return false;
  if(/\b(?:mens?|male)\b/.test(text)&&p.tags.includes('women')||
     /\b(?:womens?|female)\b/.test(text)&&p.tags.includes('men'))return false;
  if(p.verification!=='feed'&&category==='apparel'){
   const title=words(p.name);
   if(!apparel[type].test(title))return false;
   if(type==='shirt'&&apparel['t-shirt'].test(title))return false;
  }
  if(type==='dress'&&terms.has('sweater')&&!apparel.sweater.test(words(p.name)))return false;
  if(pure&&(p.material_claims.length!==1||!/^100%\s/.test(p.material_claims[0])))return false;
 }
 const facts=words([...p.tags,...p.material_claims,p.name].join(' '));
 const includes=term=>(' '+facts+' ').includes(' '+term+' ');
 if(avoid.some(t=>includes(t)||(['synthetic','synthetics','plastic'].includes(t)&&synthetic.test(facts))))return false;
 if(terms.has('vegan')&&animal.test(facts))return false;
 if(p.category==='apparel'&&fibers.some(t=>terms.has(t)&&!includes(t)))return false;
 if(pure&&['cotton','linen','wool','silk','hemp','cashmere'].some(t=>terms.has(t)&&!words(p.material_claims[0]).split(' ').includes(t)))return false;
 if(category==='household'&&terms.has('unscented')&&!includes('unscented'))return false;
 if(type==='surface-cleaner'&&['refill','spray','concentrate','tablet','tablets'].some(t=>terms.has(t)&&
    !includes(t)&&!(t==='tablet'&&includes('tablets'))))return false;
 if(category==='food'){
  if(type==='coffee'&&terms.has('decaf')!==includes('decaf'))return false;
  if(type==='chocolate-chips'&&p.type!=='chocolate-chips')return false;
  if(type==='cocoa'&&(p.type!=='cocoa'||terms.has('hot')&&!includes('hot')))return false;
  if(type==='chocolate'&&terms.has('milk')&&!terms.has('coconut')&&includes('coconut'))return false;
  const strict=type==='coffee'?['light','dark','medium','ground','ethiopian','french','whole','espresso']:
   type==='tea'?['green','black','white','yellow','oolong','puer','matcha','chai','herbal','decaf','rooibos','ginger','jasmine']:
   type==='tortilla-chips'?['plain','nacho','unflavored']:
   type==='chocolate'||type==='chocolate-chips'?['milk','dark','mint','coconut','caramel']:
   type==='nuts'?['almonds','cashews','pecans','walnuts','roasted','salted','unsalted','unroasted']:[];
  // Some tea names describe a cultivar or style rather than the leaf.
  const evidence=type==='tea'?words([...p.tags,...p.material_claims].join(' ')).split(' '):null;
  if(strict.some(t=>terms.has(t)&&!(evidence?evidence.includes(t):includes(t))))return false;
 }
 return true;
}

// Return only recognized tokens for label and hash navigation. An explicit
// empty string suppresses a generic brand example for conflicting item text.
export function scannerItem(value){
 if(typeof value!=='string'||value.length>400)return '';
 const text=words(value);
 const query=intent(text);
 if(query.blocked)return '';
 if(!query.type)return suggestedItem(value)||undefined;
 const {type}=query;
 const nut=type==='nuts'&&text.match(/\b(?:almonds|cashews|walnuts|pecans)\b/)?.[0];
 const base=nut|| (type==='oxygen-boost'?'laundry booster':type==='surface-cleaner'?'all purpose cleaner':
  type==='t-shirt'?'t-shirt':type.replaceAll('-',' '));
 const parts=text.split(' ').filter(t=>modifiers.has(t)&&query.terms.has(t)&&!base.split(' ').includes(t));
 if(type==='dress'&&query.terms.has('sweater'))parts.push('sweater');
 const omitted=query.avoid.filter(t=>modifiers.has(t)).map(t=>'without '+t);
 return [...(query.pure?['pure']:[]),...new Set(parts),...omitted,base].join(' ');
}

// Hash links are allowed only for a short sequence of public descriptors
// ending in a recognized item. Private words and identifiers are discarded.
export function shortcut(value){
 if(typeof value!=='string'||value.length>80||!/^[a-z -]+$/i.test(value))return;
 const text=words(value);
 const item=scannerItem(text);
 if(!item||words(item)!==text)return;
 return item;
}
