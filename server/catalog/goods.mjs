// Offline only. Extract a small, literal composition fact from the merchant's
// own description or a numerical cacao declaration on its product title.
// A fact does not verify an ingredient list, allergens, origin or certification.
const vendors={
 'the-tea-spot':['The Tea Spot'],'pachamama-coffee':['Pachamama Coffee'],
 'just-coffee-cooperative':['Just Coffee Cooperative'],'mamasuds':['MamaSuds'],
 'little-red-cup-tea':['Little Red Cup Tea','Little Red Cup Tea Co.']
};
const shops=new Set(['equal-exchange','deans-beans','mi-rancho','meliora-cleaning-products',...Object.keys(vendors)]);
const hold=reason=>({reason});
const unsupported=()=>({reason:'unsupported_goods',unsupported:true});
const missing=()=>hold('missing_composition');
const visible=html=>html.replace(/<!--[\s\S]*?-->/g,' ')
 .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
const text=html=>visible(html)
 .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&')
 .replace(/\s+/g,' ').trim();

const littleRedCup=p=>vendors['little-red-cup-tea'].includes(p.vendor)&&p.product_type==='Tea';
const mamaPowder='Bleach Alternative Extra Strength Oxygen Powder';
function allowed(name,value,product){
 if(typeof value!=='string')return false;
 if(product.vendor==='MamaSuds'&&name==='SCOOP'&&product.title===mamaPowder)
  return /^(?:WITH|WITHOUT)$/.test(value);
 if(littleRedCup(product))
  return ['Amount','Weight','Title'].includes(name)&&/^(?:[1-5](?:\.25|\.5|\.75)? oz Canister|(?:8|16) oz Pouch)$/.test(value);
 if(product.vendor==='The Tea Spot'&&name==='Size'&&product.product_type==='Loose Leaf Tea')
  return /^(?:loose leaf sample(?: \(15 ?g\))?|(?:[1-9]\d*|[1-9]\d*\.\d+|1\/[248]) ?(?:oz|g|grams|lb) loose|(?:15|50) sachets|sachets (?:15|50))$/i.test(value);
 if(product.vendor==='Pachamama Coffee'&&['Size','Quantity'].includes(name))
  return /^(?:10 oz|2 lb|5 lb)$/.test(value);
 if(product.vendor==='Just Coffee Cooperative'&&name==='Grind')
  return /^(?:Whole Bean|Coarse|Medium|Fine)$/.test(value);
 if(name==='Title')return value==='Default Title';
 if(name==='Scent')return value==='Unscented';
 if(['Unit of Measure','Pack Size','Size'].includes(name))
  return /^(?:Bag|Pack of [1-9]\d*|[1-9]\d*[ -]Pack|(?:[1-9]\d*(?:\.\d+)?|\.\d+) ?(?:kg|g|oz|lbs?|ml)(?: Box| Bag)?)$/i.test(value);
 if(['Whole Bean/Grind','Grind'].includes(name))
  return /^(?:Whole Bean|Drip(?: Grind)?|Percolator Grind|Normal \(Autodrip\)|Coarse \(French Press\)|Fine \(Espresso\))$/i.test(value);
 return false;
}

// An option heading alone cannot establish that every variant is the same
// formulation. Validate the actual options and displayed variant titles too.
export function safeGoodsOptions(product){
 const options=product?.options,variants=product?.variants;
 if(!Array.isArray(options)||!options.length||options.length>3||
   !Array.isArray(variants)||!variants.length||new Set(options.map(o=>o?.name)).size!==options.length)return false;
 for(const [i,o] of options.entries()){
  if(o?.position!==i+1||!Array.isArray(o.values)||!o.values.length||
     !o.values.every(v=>allowed(o.name,v,product))||
     (o.name==='Title'&&!littleRedCup(product)&&(options.length!==1||variants.length!==1))||
     (o.name==='Scent'&&o.values.length!==1))return false;
 }
 return variants.every(v=>{
  if(!v)return false;
  const selected=options.map(o=>v['option'+o.position]);
  return selected.every((s,i)=>options[i].values.includes(s))&&v.title===selected.join(' / ')&&
   [v.option1,v.option2,v.option3].slice(options.length).every(extra=>extra==null);
 });
}

function fact(type,claim,tags,evidence,category='food'){
 return {category,type,material_claims:[claim],tags:[...new Set([...type.split('-'),...tags])],evidence};
}
function words(title,terms){
 const tokens=title.toLowerCase().split(/[^a-z0-9]+/);
 return terms.split(' ').filter(t=>tokens.includes(t));
}

function coffee(p,body,maker){
 const tags=words(p.title,'decaf light dark medium french espresso roast whole bean drip grind percolator');
 if(/\bcold brew\b/i.test(p.title))tags.push('cold','brew');
 if(maker==='equal-exchange'){
  if(p.product_type!=='Coffee'||!(/\bcoffee\b/i.test(p.title)))return missing();
  // Tasting notes such as caramel or citrus are not ingredients.
  const evidence=body.match(/(?:^|[.!?]\s+)(No added flavoring)(?=[.,])/i);
  if(!evidence||/\b(?:flavored|vanilla|hazelnut|syrup)\b/i.test(p.title)||/\b(?:artificially flavored|added flavors)\b/i.test(body))return missing();
  return fact('coffee','Coffee with no added flavoring',tags,evidence[1]);
 }
 if(!p.options.some(o=>o.name==='Whole Bean/Grind'))return missing();
 const roast=body.match(/\[Roast Level\]\s*(Light|Medium-Dark|Medium|Dark|Velvet)\b/i);
 const variety=body.match(/\[Varietal\]\s*([^\[]+)(?=\[|$)/i);
 if((body.match(/\[Varietal\]/gi)||[]).length>1||(body.match(/\[Roast Level\]/gi)||[]).length>1)
  return hold('conflicting_composition');
 if(!roast||!variety||/\b(?:vanilla|hazelnut|flavored)\b/i.test(p.title))return missing();
 const names=variety[1].trim().split(/,\s*/);
 if(names.length>6||!names.every(n=>/^(?:Bourbon|Catuai|Pacas|Indigenous Heirloom|Typica|Caturra|Catimor|S-228|Linie-S|Garnica|Colombia|Mundo Novo|Castilla Colombia|Timor Hybrid)$/.test(n)))return missing();
 return fact('coffee','Coffee varieties listed · '+names.join(', '),[...tags,...roast[1].toLowerCase().split('-'),'roast'],variety[0].trim());
}

function chocolate(title,body){
 const m=title.match(/, ([1-9]\d?|100)% cacao(?:,|$)/i);
 if(!m||!(/\bchocolate\b/i.test(title)))return missing();
 const values=[...(title+' '+body).matchAll(/\b(\d{1,3})% (?:cacao|cocoa|chocolate)\b/gi)];
 if(values.some(v=>v[1]!==m[1]))return hold('conflicting_composition');
 const chips=/\bchocolate chips\b/i.test(title);
 if(chips?!/\bchips\b/i.test(body):!/\bbars?\b/i.test(body))return missing();
 if(/\b(?:mix|mini|discs?|cookies?|variety)\b/i.test(title))return missing();
 const tags=words(title,'dark coconut almond caramel mint orange bittersweet semi sweet salt');
 if(/\bmilk chocolate\b/i.test(title))tags.push('milk');
 return fact(chips?'chocolate-chips':'chocolate',m[1]+'% cacao',[...tags,m[1],'cacao',chips?'chips':'bar'],m[1]+'% cacao');
}

function simpleFood(p,body){
 // Use specific ingredient phrasing. Serving tips, certifications, tasting
 // notes and "free from" lists are never mapped to ingredients.
 const rules=[
  ['Tea',/green tea/i,/green tea leaves/i,'tea','Green tea leaves'],
  ['Tea',/green tea/i,/this delicate green tea/i,'tea','Green tea'],
  ['Tea',/ginger tea/i,/pure ginger tea/i,'tea','Ginger tea'],
  ['Tea',/chai tea/i,/blend of tea and spices|blend of (?:organic )?spices/i,'tea','Tea with spices'],
  ['Tea',/rooibos tea/i,/red bush tea, also known as rooibos/i,'tea','Rooibos tea'],
  ['Cocoa',/baking cocoa/i,/baking cocoa powder/i,'cocoa','Baking cocoa powder'],
  ['Food',/olive oil/i,/extra virgin olive oil/i,'olive-oil','Extra virgin olive oil'],
  ['Food',/pecans/i,/unsalted pecans/i,'nuts','Unsalted pecans'],
  ['Food',/cashews/i,/unroasted cashews/i,'nuts','Unroasted cashews'],
  ['Food',/cashews/i,/roasted, salted cashews/i,'nuts','Roasted salted cashews'],
  ['Food',/almonds/i,/almonds.{0,70}flash-pasteurized using dry steam/i,'nuts','Steam-pasteurized almonds'],
 ];
 for(const [group,label,source,type,claim] of rules){
  if(p.product_type!==group||!label.test(p.title))continue;
  const match=body.match(source);
  if(match)return fact(type,claim,words(p.title,'ginger green jasmine vanilla chai rooibos baking cocoa pecans cashews almonds salted roasted'),match[0]);
 }
 return missing();
}

function household(p,body){
 const rules=[
  [/^Oxygen Brightener Bleach Alternative Booster\b/i,/unscented powder made from sodium percarbonate and washing soda/i,'oxygen-boost','Sodium percarbonate and washing soda',['oxygen','brightener','powder']],
  [/^Soap Stick Stain Remover\b/i,/unscented vegetable soap stick made with (?:organic )?coconut oil/i,'stain-remover','Vegetable soap with coconut oil',['soap','stick']],
  [/^All-Purpose Home Cleaner - Refill Tablets$/i,/unscented vegetable soap formula made with (?:organic )?coconut oil/i,'surface-cleaner','Vegetable soap with coconut oil',['refill','tablets']]
 ];
 for(const [title,recipe,type,claim,tags] of rules){
  if(!title.test(p.title))continue;
  const snippet=body.match(recipe);
  if(snippet)return fact(type,claim,[...tags,'unscented'],snippet[0],'household');
 }
 return missing();
}

// Merchant-specific option and fact formats. Never treat a flavor note as
// an ingredient, a regional name as a sourcing claim or a logo as evidence.
function justCoffee(p,body){
 if(p.product_type!=='roasted coffee')return unsupported();
 if(p.options.map(o=>o.name).join('/')!=='Size/Grind'||!p.options[1].values.includes('Whole Bean'))
  return hold('variant_dependent');
 const roast=body.match(/\bROAST: (LIGHT|MEDIUM|DARK) REGION:/);
 const processing=body.match(/\bPROCESS: ([A-Z ,;&/-]+?) FLAVOR NOTES:/);
 if(!roast||!processing||processing.index<roast.index||processing.index-roast.index>125)return missing();
 const methods=processing[1].split(/[,;] | & /);
 if(methods.length>4||!methods.every(m=>/^(?:FULLY WASHED|SEMI[ -]WASHED(?:\/WET-HULLED)?|HONEY PROCESS|WATER-PROCESS(?:ED DECAF)?)$/.test(m)))return missing();
 if(body.split(/\bROAST:/i).length!==2||body.split(/\bPROCESS:/i).length!==2)return hold('conflicting_composition');
 const label=roast[1].toLowerCase();
 const claim=label[0].toUpperCase()+label.slice(1)+' roast coffee · '+processing[1].toLowerCase();
 return fact('coffee',claim,[label,'roast',...words(p.title,'espresso decaf cold brew breakfast blend')],
  body.slice(roast.index,processing.index+'PROCESS: '.length+processing[1].length));
}

function pachamama(p,body){
 if(!/- Organic Coffee$/.test(p.title)||
    /\b(?:prepaid|test|holiday|green coffee|subscription)\b/i.test(p.title))return unsupported();
 if(p.options.length!==1||!['Size','Quantity'].includes(p.options[0].name))return hold('variant_dependent');
 const bean=body.match(/(?:^|[.!?] )((?:(?:organic|decaf|native) )?(?:Arabica(?: native cultivar\.| cultivar,|,)? whole[ -]beans?(?: coffee)?|whole bean Arabica coffee))(?=[.!?]|$)/i);
 if(!bean||/\b(?:robusta|flavou?red|blended with|half[ -]caff)\b/i.test(body+' '+p.title))return missing();
 const roast=body.match(/\b(light|medium-dark|medium|dark|full city|italian|french) roast\b/i);
 return fact('coffee','Whole Arabica coffee beans',['arabica','whole','bean',...words(p.title,'decaf espresso french'),
  ...(roast?[...roast[1].toLowerCase().split(/[ -]/),'roast']:[])],bean[1]);
}

function mamaSuds(p,body){
 if(p.product_type!=='Household Cleaning Products')return unsupported();
 if(p.options.length!==1||p.options[0].name!==(p.title===mamaPowder?'SCOOP':'Title'))return hold('variant_dependent');
 const rules=[
  ['Laundry Stain Remover Stick | Nontoxic','stain-remover',/Ingredients: sodium olivate \(saponified olive oil\)/i,
   'Sodium olivate (saponified olive oil)',['laundry','stick']],
  [mamaPowder,'oxygen-boost',/cleaning power of sodium percarbonate and sodium carbonate\b/i,
   'Sodium percarbonate and sodium carbonate',['oxygen','powder','booster']],
  ['All-Purpose Cleaner CONCENTRATE refill','surface-cleaner',/formulated with saponified olive oil, reflecting our traditional Castile Soap, combined with soothing aloe vera gel juice/i,
   'Saponified olive oil and aloe vera gel juice',['refill','concentrate']],
  ['Non-toxic All-Purpose Cleaner Spray','surface-cleaner',/saponified olive oil paired with an exquisite blend of clove, organic cinnamon leaf, lemon, eucalyptus, and rosemary essential oils/i,
   'Saponified olive oil and essential oils',['spray']]
 ];
 const rule=rules.find(([title])=>title===p.title);
 if(!rule)return unsupported();
 const [,type,pattern,claim,tags]=rule;
 const recipe=body.match(pattern);
 if(!recipe)return missing();
 if(type==='stain-remover'&&(body.match(/\bingredients?\s*:/gi)||[]).length!==1)return hold('conflicting_composition');
 if(type==='surface-cleaner'){
  if(!/essential oils/i.test(body)||/\bunscented\b/i.test(body))return missing();
  tags.push('scented');
 }
 return fact(type,claim,tags,recipe[0],'household');
}

function redCup(p,body){
 if(!littleRedCup(p)||/\b(?:sample|kombucha)\b/i.test(p.title))return unsupported();
 if(p.options.length!==1)return hold('variant_dependent');
 // Only single-ingredient teas. Keep the maker's origin and certification
 // statements out of the composition claim, even on a named cultivar.
 if((body.match(/\bingredients?\s*:/gi)||[]).length>1)return hold('conflicting_composition');
 const declaration=body.match(/\bIngredients: Organic (black|green|yellow|white|oolong|fermented pu'er) tea(?: leaf| buds)?(?: \((?:Longjing #43 cultivar|Da Ye large-leaf cultivar|bud and first leaf|one bud and two young leaves)\))?, nothing else(?= Origin:|\.?$)/i);
 if(!declaration)return missing();
 const kind=declaration[1].toLowerCase();
 if(words(p.title.replace(/\bWhite Monkey\b/i,''),'white green yellow black oolong').some(color=>color!==kind))return hold('conflicting_composition');
 return fact('tea',kind[0].toUpperCase()+kind.slice(1)+' tea',kind.replace("pu'er",'puer').split(' '),declaration[0]);
}

const teaIngredients=new Set([
 'black tea','green tea','oolong tea','white tea','jasmine green tea','matcha green tea',
 'chamomile','ginger root','hibiscus flowers','spearmint','peppermint','roasted dandelion root',
 'rose petals','roasted rice','jasmine pearls','white tea stems','cinnamomum verum twigs',
 'lemon peel','sage','lemon balm','lemongrass'
]);
function teaSpot(p){
 if(p.product_type!=='Loose Leaf Tea')return unsupported();
 if(p.options.length!==1||p.options[0].name!=='Size')return hold('variant_dependent');
 // Require a complete, standalone ingredients field. Hold flavored products
 // and complex blends until their ingredients can be checked individually.
 const lines=visible(p.body_html)
  .split(/<\/(?:p|li|div|h[1-6])\s*>/i).map(text).filter(line=>/^ingredients?\s*:/i.test(line));
 if(lines.length!==1)return lines.length?hold('conflicting_composition'):missing();
 const parts=lines[0].replace(/^ingredients?\s*:\s*/i,'').replace(/\.$/,'').toLowerCase()
  .split(/\s*,\s*/).map(s=>s.replace(/^organic /,''));
 if(parts.length>4||!parts.every(part=>teaIngredients.has(part)))return missing();
 const claim=parts.join(', ');
 return fact('tea',claim[0].toUpperCase()+claim.slice(1),[
  ...words(claim,'black green oolong white matcha jasmine chamomile ginger hibiscus spearmint peppermint rose roasted rice lemon sage lemongrass dandelion'),
  ...words(p.title,'breakfast english assam darjeeling sencha')],lines[0]);
}

export function goodsEvidence(p,maker_id){
 if(!shops.has(maker_id))return unsupported();
 if(vendors[maker_id]&&!vendors[maker_id].includes(p?.vendor))return unsupported();
 if(typeof p?.title!=='string'||!p.title.trim()||p.title.length>300)return hold('missing_title');
 const title=p.title;
 if(/\b(?:gift|donation|cards?|hoodie|beanie|crewneck|hat|apparel|stickers?|aeropress|bodum|tumbler|travel mug|ceramic coffee mug|tote|grinder|kettle|scale|scoop|storage container|paper bags|sprayer|empty glass|zip|shirt|pin pack|freshroast|unroasted)\b/i.test(title))return unsupported();
 if(/\b(?:variety|bundle|sampler|collection|custom blend|kit|carbon neutral)\b/i.test(title))return hold('special_listing');
 if(!safeGoodsOptions(p))return hold('variant_dependent');
 if(typeof p.body_html!=='string'||p.body_html.length>100000)return missing();
 const body=text(p.body_html);
 if(!body||/\b(?:ingredients (?:may )?vary|depending on (?:flavor|scent)|multiple flavors|different formulations)\b/i.test(body))return missing();
 if(maker_id==='just-coffee-cooperative')return justCoffee(p,body);
 if(maker_id==='pachamama-coffee')return pachamama(p,body);
 if(maker_id==='the-tea-spot')return teaSpot(p);
 if(maker_id==='little-red-cup-tea')return redCup(p,body);
 if(maker_id==='mamasuds')return mamaSuds(p,body);
 const grind=p.options.some(o=>/grind/i.test(o.name));
 const isCoffee=maker_id==='deans-beans'||(maker_id==='equal-exchange'&&p.product_type==='Coffee');
 if((grind&&!isCoffee)||(maker_id!=='meliora-cleaning-products'&&p.options.some(o=>o.name==='Scent')))return hold('variant_dependent');
 if(isCoffee)return coffee(p,body,maker_id);
 if(maker_id==='meliora-cleaning-products')return household(p,body);
 if(maker_id==='mi-rancho'){
  if(!/\b(?:Thin|Original) Corn Tortilla Chips\b/i.test(title))return missing();
  const corn=body.match(/Made with five simple ingredients - (?:organic )?white corn, (?:organic )?sunflower oil, water, sea salt, trace of lime\b/i);
  if(!corn||(/Thin Corn Tortilla Chips/i.test(body)&&/Original Corn Tortilla Chips/i.test(body)))return missing();
  return fact('tortilla-chips','White corn, sunflower oil, water, sea salt and a trace of lime',words(title,'corn thin original'),corn[0]);
 }
 if(p.product_type==='Chocolate')return chocolate(title,body);
 return simpleFood(p,body);
}
