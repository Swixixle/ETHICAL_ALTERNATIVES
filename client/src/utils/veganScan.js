import {assessVegan} from './veganLabel.js';
import {words,intent} from './batchMatch.js';
import {labelBrand} from './shopping.js';
import {makers} from './makerLedger.js';
import {suggestions} from './scanCatalog.js';
import {veganEvidence} from './veganProof.js';

// Only public, fixed product descriptions may leave the device in a shop search.
// Look at the product heading, never mine ingredients for a shopping list.
const types=[
 ['laundry softener',/\b(?:laundry|fabric) softener\b/],['body wash',/\b(?:body wash|shower gel)\b/],
 ['deodorant',/\bdeodorant\b/],['nail polish',/\bnail polish\b/],['face wash',/\b(?:face wash|facial cleanser)\b/],
 ['dog shampoo',/\b(?:pet|dog) shampoo\b/],['dry shampoo',/\bdry shampoo\b/],
 ['lip balm',/\b(?:lip balms?|chapstick)\b/],['lipstick',/\blipsticks?\b/],
 ['mascara',/\bmascara\b/],['toothpaste',/\btoothpaste\b/],['sunscreen',/\bsunscreen\b/],
 ['moisturizer',/\b(?:lotion|moisturi[sz]er|hand cream|body butter|face cream)\b/],
 ['conditioner',/\b(?:hair )?conditioner\b/],['shampoo',/\bshampoo\b/],
 ['dishwasher detergent',/\bdishwasher (?:pods?|tablets?|detergent)\b/],
 ['dish soap',/\b(?:dish(?:washing)? soap|dishwashing liquid)\b/],
 ['laundry detergent',/\blaundry (?:detergent|powder|soap|liquid|pods?)\b|\btide pods\b/],
 ['stain remover',/\bstain (?:stick|remover)\b/],['laundry booster',/\b(?:laundry booster|oxygen brightener)\b/],
 ['all purpose cleaner',/\b(?:all purpose|multi ?surface|multi ?purpose) (?:home )?cleaner\b/],
 ['cleaning scrub',/\bcleaning scrub\b/],['foaming hand soap refill',/\bfoaming hand soap refill\b/],
 ['liquid hand soap',/\b(?:liquid|foaming) (?:hand )?soap\b|\bhand soap refills?\b/],
 ['bar soap',/\bsoap(?:s)?\b/],['candle',/\bcandles?\b/],
 ['running shoes',/\brunning shoes?\b/],['sneakers',/\b(?:sneakers?|trainers?)\b/],
 ['boots',/\bboots?\b/],['shoes',/\bshoes?\b/],['sandals',/\bsandals?\b/],
 ['belt',/\bbelts?\b/],['wallet',/\bwallets?\b/],['backpack',/\bbackpacks?\b/],
 ['tote bag',/\btotes?\b/],['handbag',/\b(?:handbags?|purses?)\b/],['gloves',/\bgloves?\b/],
 ['long sleeve shirt',/\blong sleeves?\b/],['sandwich',/\bsandwich(?:es)?\b/],
 ['leggings',/\bleggings\b/],['blanket',/\bblankets?\b/],['pillow',/\bpillows?\b/],
 ['comforter',/\b(?:duvets?|comforters?)\b/],
 ['ice cream',/\b(?:ice cream|gelato)\b/],['yogurt',/\byogh?urt\b/],['protein bar',/\bprotein bars?\b/],
 ['pizza',/\bpizza\b/],['mac and cheese',/\bmac(?:aroni)? (?:and )?cheese\b/],
 ['marshmallows',/\bmarshmallows?\b/],['candy',/\b(?:candy|candies)\b/],
 ['protein powder',/\bprotein powder\b/],['cookies',/\b(?:cookies?|biscuits?)\b/],
 ['gummies',/\bgumm(?:y|ies)\b/],['cereal',/\b(?:cereal|granola)\b/],
 ['tortilla chips',/\b(?:(?:nacho|tortilla|corn) chips?|doritos)\b/],['potato chips',/\bpotato chips?\b/],
 ['chocolate milk',/\bchocolate (?:milk|milks|drink|beverage|milkshake|shake)s?\b/],
 ['cake',/\b(?:cakes?|cupcakes?|brownies?)\b/],['syrup',/\bsyrups?\b/],
 ['coffee',/\b(?:coffee|espresso|latte|cappuccino)\b/],['tea',/\b(?:tea|chai)\b/],
 ['hot chocolate',/\bhot chocolate\b/],['cocoa powder',/\bcocoa powder\b/],
 ['chocolate spread',/\bchocolate (?:nut )?spread\b/],['chocolate chips',/\bchocolate chips?\b/],
 ['butter alternative',/^(?:(?:organic|salted|unsalted|sweet cream|dairy) )*butter$/],
 ['chocolate',/\bchocolate\b/],['cola',/\bcola\b/],['cheese',/\b(?:cheese|cheddar|mozzarella)\b/],
 ['oat milk',/\boat (?:milk|drink|beverage)\b/],['soy milk',/\bsoya? (?:milk|drink|beverage)\b/],
 ['almond milk',/\balmond (?:milk|drink|beverage)\b/],['rice milk',/\brice (?:milk|drink|beverage)\b/],
 ['coconut drink',/\bcoconut (?:drink|beverage)\b/],
 ['mayonnaise',/\b(?:mayonnaise|mayo)\b/],['burger',/\bburgers?\b/],['sausage',/\bsausages?\b/],
 ['bread',/\bbread\b/],['plant milk',/^(?:(?:whole|skim|oat|soy|almond|cows|dairy|organic) )*milk$/]
];
const colors=/\b(black|white|navy|blue|red|pink|gray|grey|green|brown|purple|beige)\b/;
const brandWords=s=>(' '+words(s.replaceAll('&',' and '))+' ');
const makerTokens=makers.map(m=>({name:m.name,tokens:[m.name,...m.aliases].map(brandWords)}));
const splitLabel=/\b(?:ingredients?|contains?|allergens?|nutrition facts|composition|materials?|fabric content|lining|shell|body(?=\s*[:\d])|upper(?=\s*:)|machine wash|hand wash|made (?:of|in)|may contain)\b\s*:?/i;
export function productContext(text){
 const title=String(text||'').split(splitLabel,1)[0].trim().slice(0,180);
 const normal=words(title);
 const header=brandWords(title);
 const detected=makerTokens.filter(m=>m.tokens.some(t=>header.includes(t)));
 const brand=labelBrand(title)?.brand||(detected.length===1?detected[0].name:'');
 const result={brand,item:''};
 if(!normal||/\b(?:prescription|medicine|supplement|medication|formula|dog food|pet food|shoe polish|soap dish|coffee maker|coffee mug)\b/.test(normal))return result;
 const pick=intent(normal);
 const apparel=pick.category==='apparel'&&!pick.blocked;
 const type=apparel?pick.type:types.find(([,pattern])=>pattern.test(normal))?.[0];
 if(!type)return result;
 // The fiber being replaced must not become a required property of the swap.
 const color=apparel?normal.match(colors)?.[0]:'';
 const fit=apparel?normal.match(/\b(mens|womens|kids|unisex)\b/)?.[0]:'';
 return {brand,item:[fit,color,type].filter(Boolean).join(' ')};
}

export const kind=item=>item.replace(/^(?:mens|womens|kids|unisex) /,'').replace(colors,'').trim();
export function veganMatches(context,policy,now=Date.now()){
 const {item,brand}=context;
 if(!item||!policy?.items)return [];
 const color=item.match(colors)?.[0];
 const results=[];
 for(const product of suggestions(item,brand,policy)){
  if(color&&!product.tags.includes(color))continue;
  const proof=veganEvidence(product,policy,brand,now);
  if(proof&&kind(productContext(product.name).item)===kind(item))results.push({product,proof});
  if(results.length===3)break;
 }
 return results;
}

export function shoppingLinks(item){
 if(!item||!(types.some(([name])=>name===item)||replacements.some(([,name])=>name===item)||productContext(item).item===item))return [];
 const query='vegan '+item;
 return [
  ['Search shops','https://www.google.com/search?'+new URLSearchParams({tbm:'shop',q:query})],
  ['Look nearby','https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:query+' near me'})]
 ];
}

// Offer something useful even for a tag that lists only a material. These are
// search ideas, never treated as evidence that a finished product is vegan.
const replacements=[
 [/^(?:merino|wool|cashmere|mohair|alpaca|angora|lambswool)/,'cotton or hemp knitwear','Look for a cotton or hemp knit. Check the lining, trims and buttons too.'],
 [/^(?:suede|leather|nubuck|cowhide|sheepskin|lambskin|calfskin|shearling)/,'canvas accessories','Try canvas or cork. Check the trim, backing and adhesives with the maker.'],
 [/^(?:down|feathers?)/,'plant based insulation','Look for kapok or recycled synthetic fill. Check the shell and trim separately.'],
 [/^(?:silk|sericin|fibroin)/,'lyocell fabric','Look for lyocell or cotton sateen for a smooth finish.'],
 [/^(?:bees ?wax|cera alba|cera flava|e901)/,'plant wax','Look for candelilla or carnauba wax in place of beeswax.'],
 [/^(?:carmine|cochineal|carminic acid|natural red 4|ci 75470|e120)/,'carmine free coloring','Check for a carmine-free color. Shades in the same range can have different ingredients.'],
 [/^(?:egg|yolk|ovalbumin)/,'egg replacer','Look for an egg-free version. In baking, check for starch or flaxseed as a binder.'],
 [/^(?:lanolin|woolwax|adeps lanae)/,'lanolin free balm','Look for plant oils or shea butter in place of wool wax.'],
 [/^(?:tallow|lard|suet|animal fat)/,'vegetable fat','Look for a formula made with plant oils instead of animal fats.'],
 [/^(?:beef|pork|chicken|turkey|lamb|meat|poultry)/,'plant based meat alternatives','Try a version made from mushrooms, soy or pea protein. Check the stock and seasoning too.'],
 [/^(?:gelatin|e441)/,'pectin gummies','Look for pectin or agar in place of gelatin.'],
 [/^(?:honey|royal jelly)/,'maple syrup','For sweetening, look for maple or date syrup.'],
 [/^(?:milk|whey|casein|butter|lactose|dairy|cheese|yogh?urt|ghee|cream)/,'dairy alternatives','Look for an oat, soy or coconut version and check for whey and casein.']
];
export function replacementIdea(result){
 const terms=result.analysis.hits.map(hit=>hit.term);
 const isPersonalCare=/\b(?:soap|shampoo|wash|lip|lipstick|balm|toothpaste|mascara|sunscreen|moisturizer|conditioner|deodorant|candle)\b/.test(result.item);
 if(isPersonalCare&&terms.some(t=>/^(?:honey|milk|gelatin|lanolin)/.test(t)))
  return {query:result.item,tip:'Check for a vegan formula that covers every ingredient, including the fragrance.'};
 const row=replacements.find(([pattern])=>terms.some(t=>pattern.test(t)));
 return row?{query:row[1],tip:row[2]}:null;
}

// Separate OCR reads so a partial view never changes the scope of a trace warning.
// Keep a product heading through a front-to-back turn, but never infer ingredients
// from a logo, a nearby package or an earlier scan.
export function checkLabel(input,previous){
 const text=String(input||'').trim().slice(0,10000);
 const analysis=assessVegan(text);
 const context=productContext(text);
 const different=previous&&((context.brand&&previous.brand&&context.brand!==previous.brand)||
    (context.item&&previous.item&&context.item!==previous.item));
 if(previous&&!different){
  if(previous.visual&&!context.item)context.visual=true;
  context.item||=previous.item;
  context.brand||=previous.brand;
 }
 const panel=/\b(?:ingredients?|contains?|composition|fabric|shell|lining|materials?)\b|\d\s*%\s*(?:organic |recycled )?(?:cotton|linen|polyester|nylon|hemp|viscose|rayon|elastane|spandex|acrylic|lyocell|wool|silk)\b/i.test(text);
 return {...context,text,analysis,panel};
}

export function liveLabels({protectClaim=true}={}){
 let previous,repeat=0,held,visualHint='';
 return (input,view='')=>{
  const next=checkLabel(input,previous);
  // Appearance can suggest a type for shopping, never a fiber or a verdict.
  // Only use matching views of a whole item. Printed names take priority.
  if(!next.item&&!next.panel&&next.analysis.status==='unknown'){
   const candidate=productContext(view).item;
   if(candidate&&candidate===visualHint){
    next.item=candidate;
    next.visual=true;
   }
   visualHint=candidate;
  }
  if(!next.text&&(!next.visual||previous?.item))return {result:previous,done:false};
  if(next.visual&&/\b(?:ingredients?|nutrition facts|allergens?)\b/i.test(next.text)){
   next.item='';delete next.visual;
  }
  const {hits,status,ambiguous}=next.analysis;
  const prior=previous?.analysis;
  const same=prior?.status===status&&previous.item===next.item&&previous.brand===next.brand&&(
   status==='animal'?hits.some(h=>prior.hits.some(p=>p.term===h.term)):
   status==='uncertain'?ambiguous.some(h=>prior.ambiguous.some(p=>p.term===h.term)):
   status==='claimed'?!!next.analysis.claim:next.panel&&previous.panel);
  const lostCandidate=!!previous&&!same&&(previous.panel||prior.status!=='unknown');
  repeat=same?repeat+1:1;
  previous=next;
  // A positive package slogan must never erase an animal term seen on another side.
  // If the two views disagree, stop and ask the shopper to check the first reading.
  if(protectClaim&&status==='animal')held=next;
  if(held&&status!=='animal')return {result:{...held,conflict:true},conflict:true,done:true};
  const done=status==='unknown'?next.panel&&repeat>=3:repeat>=2;
  return {result:next,done,lostCandidate};
 };
}

export const sampleLabels={
 Chocolate:'MILK CHOCOLATE\nIngredients: sugar, cocoa butter, whole milk powder, cocoa mass, soy lecithin.',
 Hoodie:'BLACK HOODIE\nShell: 80% cotton, 20% merino wool.',
 Shampoo:'SHAMPOO\nIngredients: water, glycerin, sodium chloride, fragrance.',
 'Oat drink':'OAT DRINK\nSuitable for vegans\nIngredients: water, oats, salt. May contain milk.'
};
