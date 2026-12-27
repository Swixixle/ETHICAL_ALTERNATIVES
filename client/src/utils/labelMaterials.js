// Local English label translator. Only bounded vocabulary leaves the parser.
// These references explain label terms, not the provenance of a specific item.
export const materialSources=[
 {label:'FTC · fibers and origin',url:'https://www.ftc.gov/business-guidance/resources/threading-your-way-through-labeling-requirements-under-textile-wool-acts'},
 {label:'FTC · clothing care',url:'https://www.ftc.gov/business-guidance/resources/clothes-captioning-complying-care-labeling-rule'},
 {label:'EEA · plastic fibers',url:'https://www.eea.europa.eu/en/analysis/publications/plastic-in-textiles-towards-a-circular-economy-for-synthetic-textiles-in-europe/'},
 {label:'FTC · made vs. assembled',url:'https://consumer.ftc.gov/features/made-usa'},
 {label:'GS1 · barcode prefixes',url:'https://support.gs1.org/support/solutions/articles/43000734188'},
 {label:'FDA · identifying recalled foods',url:'https://www.fda.gov/food/buy-store-serve-safe-food/food-recalls-what-you-need-know'}
];

const clean=value=>typeof value==='string'?value.slice(0,10000).normalize('NFKC').toLowerCase()
 .replace(/[’']/g,'').replace(/[\u2010-\u2015]/g,'-').replace(/[ \t]+/g,' '):'';
const note=(key,term,reason)=>({key,term,reason});
const otherLabel=/\b(?:ingredients?|serving size|nutrition facts|calories|allergens?|carbohydrates?|dietary fiber|supplement facts|shampoo|conditioner|soap|moisturi[sz]er|body wash|body butter|lip balm|face wash|hand wash liquid|lotion|cream|cosmetics?|serum|cleanser|detergent|protein|extract|oils?|flour|powder|seeds?|milk|tea|chocolate|juice|food|gluten|sugar|water bottle|packaging|bottle|wrapper)\b/;

// Keep the recycled qualifier on its own fiber. A merged fiber map would
// lose the distinction between recycled and unspecified polyester.
const plastics=/^(?:polyester|pet|rpet|nylon|polyamide|acrylic|modacrylic|spandex|elastane|lycra|polypropylene|olefin|polyurethane)$/;
const fibers=/\b(?:cotton|linen|flax|hemp|wool|merino wool|lambswool|silk|cashmere|alpaca|angora|mohair|viscose|rayon|modal|lyocell|polyester|pet|rpet|nylon|polyamide|acrylic|modacrylic|spandex|elastane|lycra|polypropylene|olefin|polyurethane)\b/;
const piece=new RegExp('(?:^|[\\s,:;/|(])([0-9]{1,3}(?:[.,][0-9]{1,2})?)\\s*%\\s*((?:(?:organic|recycled|combed|pima|ring[- ]?spun|post[- ]consumer)\\s+){0,3})('+fibers.source+')','g');
const main=/^(?:main fabric|main|body|shell|outer fabric|outer)$/;
const sections=/\b(main fabric|main|body|shell|outer fabric|outer|linings?|interlining|trim|ribbing|cuffs?|collar|sleeves?|pockets?|panels?|padding|fill(?:ing)?|insulation|hood|embroidery|decoration|waistband|gusset|contrast|mesh|soles?|uppers?)\b/;
const percent=n=>(n/100)+'%';

function bodyBlend(text){
 const parts=text.split(sections);
 const bodies=[];
 for(let i=1;i<parts.length;i+=2)if(main.test(parts[i]))bodies.push(parts[i+1]);
 // An unlabeled value just before "lining" may describe the lining itself.
 if(bodies.length>1||bodies.length&&parts[0].includes('%')||
    !bodies.length&&parts.length>1&&!/[,;\n.|]\s*$/.test(parts[0]))return [];
 const body=bodies[0]??parts[0];
 if(!body.includes('%')||!fibers.test(body))return [];
 const incomplete=[note('blend-incomplete','Check the fiber list','Scan the full main fabric section. Its percentages need to add up to 100%.')];
 const items=[...body.matchAll(piece)];
 if(!items.length||items.length>6||items.length!==body.split('%').length-1)return incomplete;
 let total=0,plastic=0,recycled=0,end=0;
 const terms=[];
 for(const [i,match] of items.entries()){
  const [full,number,qualifiers,fiber]=match;
  const gap=body.slice(end,match.index);
  if(i&&!/^[\s,:;/|().&+]*$/.test(gap)||!i&&/(?:[-+<>~]|\b(?:under|over|about|minimum|maximum|only|not|than|least|to))\s*$/.test(gap))return incomplete;
  end=match.index+full.length;
  const n=Math.round(Number(number.replace(',','.'))*100);
  if(!n||n>10000)return incomplete;
  total+=n;
  if(plastics.test(fiber)){
   plastic+=n;
   if(/\brecycled\b/.test(qualifiers)||fiber==='rpet')recycled+=n;
  }
  terms.push(percent(n)+' '+qualifiers.replace(/\s+/g,' ')+fiber);
 }
 const tail=body.slice(end);
 if(total!==10000||fibers.test(tail)||/^\s*(?:\d|blend\b|and\b|[+&/])/.test(tail))return incomplete;
 const notes=[note('blend',terms.join(' · '),'Main fabric by fiber weight. Lining, fill and trim may differ.')];
 const unspecified=plastic-recycled;
 const explanation=[
  recycled&&percent(recycled)+' of the fabric is listed as recycled plastic.',
  unspecified&&'Recycled content is unspecified for '+percent(unspecified)+' of the fabric.',
  !plastic&&'Other parts and coatings may still contain plastic.'
 ].filter(Boolean).join(' ');
 notes.push(note('synthetic',percent(plastic)+' listed plastic fibers',explanation));
 return notes;
}

// Retain the modifier and the named component together. "Vegan leather"
// describes that part only. No whole-item claims follow from these notes.
const component=/(?:upper|lining|trim|shell|body|main fabric|fabric|fill|padding|insole|outsole|sole|strap|collar|cuff|sleeve)/;
const material=new RegExp('(?:(?:vegan|synthetic|faux|imitation|pu|pvc|polyurethane|plant[- ]based|recycled|organic|genuine|real|full[- ]grain|bonded) ){0,3}(?:leather|suede|nubuck|fur|down|feathers?|'+fibers.source+')');
const labelPart=new RegExp('\\b('+component.source+')(?: *[:=-] *| +)(?:made (?:of|from) )?(?:\\d{1,3}(?:[.,]\\d+)? *% *)?('+material.source+')\\b','g');
const byItself=new RegExp('^('+material.source+')(?: +('+component.source+'))?[.!]?$');
function componentNotes(text,hasBlend){
 const parts=new Map();
 const add=(part,term)=>{
  if(hasBlend&&(main.test(part)||part==='fabric')||parts.has(part))return;
  const qualifier=/\b(?:vegan|synthetic|faux|imitation|plant[- ]based|pu|pvc|polyurethane) /.test(term);
  const title=part[0].toUpperCase()+part.slice(1);
  parts.set(part,note('part-'+part.replace(' ','-'),title+' · '+term,
   qualifier?'This wording applies only to the named material. Check backing, glue and other parts.':
   'This identifies a material on the tag. Its share of the entire item is unknown.'));
 };
 for(const found of text.matchAll(labelPart)){
  const rest=text.slice(found.index+found[0].length);
  if(/^[- ]free\b|^ *(?:\(|[- ])(?:faux|vegan|synthetic|alternative|imitation|like|style)\b/.test(rest))continue;
  add(found[1],found[2]);
 }
 for(const line of text.split(/[;\n|]/)){
  const match=byItself.exec(line.trim());
  if(match&&(match[2]||/\b(?:leather|suede|fur)\b/.test(match[1])))add(match[2]||'material',match[1]);
 }
 return [...parts.values()].slice(0,4);
}

const care=[
 [/\b(?:do not|dont|never|no) (?:machine |hand )?wash\b/,'wash','Wash restriction','Check the exact washing restriction before cleaning.'],
 [/\bdry[- ]?clean only\b/,'clean','Dry clean only','The tag specifies professional dry cleaning.'],
 [/\b(?:do not|dont|never|no) dry[- ]?clean\b/,'clean','Do not dry clean','Avoid dry cleaning. Check the washing instructions.'],
 [/\bhand[- ]wash(?: only)?\b/,'wash','Hand wash','Wash by hand at the temperature on the tag.'],
 [/\bmachine wash (?:in )?cold\b/,'wash','Machine wash cold','Use the cold water setting.'],
 [/\bmachine wash (?:in )?warm\b/,'wash','Machine wash warm','Use the warm water setting.'],
 [/\b(?:do not|dont|never|no) tumble[- ]dry\b/,'tumble','Do not tumble dry','Keep this item out of the tumble dryer.'],
 [/\btumble[- ]dry[ ,]*(?:on )?low\b/,'tumble','Tumble dry low','Use low heat in the dryer.'],
 [/\b(?:lay flat to dry|dry flat|flat dry)\b/,'flat','Dry flat','Lay the item flat while it dries.'],
 [/\b(?:line dry|hang to dry)\b/,'line','Line dry','Hang the item to air dry.'],
 [/\b(?:do not|dont|never|no) bleach\b/,'bleach','Do not bleach','Avoid both chlorine and non-chlorine bleach.'],
 [/\b(?:only non[- ]chlorine bleach|non[- ]chlorine bleach only)\b/,'bleach','Non-chlorine bleach only','Avoid chlorine bleach.'],
 [/\b(?:do not|dont|never|no) iron\b/,'iron','Do not iron','Keep a hot iron off the marked area.']
];
export function materialNotes(raw){
 const text=clean(raw);
 if(!text||otherLabel.test(text))return [];
 const notes=bodyBlend(text);
 notes.push(...componentNotes(text,notes.some(n=>n.key==='blend')));
 const words=text.replace(/\s+/g,' ');
 const textile=notes.length||/\b(?:textiles?|fabric|shirts?|jeans|pants|hoodie|sweater|garment|care instructions|machine wash|hand[- ]wash (?:cold|warm|only)|do not (?:bleach|iron|wash)|tumble[- ]dry|dry[- ]?clean|line dry|dry flat|lay flat to dry)\b/.test(words);
 if(!textile)return [];
 const seen=new Set();
 for(const [pattern,key,term,reason] of care){
  const match=pattern.exec(words);
  if(!match||seen.has(key)||/\b(?:no|not|dont|never) $/.test(words.slice(0,match.index)))continue;
  seen.add(key);
  notes.push(note('care-'+key,term,reason));
 }
 return notes;
}

// Allow only recognized country names after an explicit production phrase.
// Neither a mailing address nor a barcode prefix establishes origin.
const countries=new Map([
 ['usa','USA'],['us','USA'],['united states of america','USA'],['uk','UK'],
 ['england','England'],['scotland','Scotland'],['wales','Wales'],['northern ireland','Northern Ireland'],
 ['viet nam','Vietnam'],['prc','China'],['peoples republic of china','China'],
 ['turkey','Turkey'],['türkiye','Türkiye'],['south korea','South Korea'],['korea','Korea']
]);
if(typeof Intl.DisplayNames==='function'){
 const names=new Intl.DisplayNames('en',{type:'region'});
 const codes='AL AM AR AT AU BA BD BE BG BH BO BR BY CA CH CL CN CO CR CY CZ DE DK DO EC EE EG ES ET FI FR GB GE GR GT HK HN HR HU ID IE IL IN IR IT JO JP KE KH KR LA LB LK LT LV MA MD MG MK MM MN MO MU MX MY NG NI NL NO NP NZ PE PH PK PL PT PY RO RS RU SE SG SI SK SV SY TH TN TR TW UA UG US UY UZ VN ZA';
 for(const code of codes.split(' ')){
  const name=names.of(code);
  if(name)countries.set(name.toLowerCase(),name);
 }
}
function country(tail){
 const words=tail.slice(0,70).replace(/^the /,'').replace(/\./g,'').match(/^[a-zü]+(?: [a-zü]+){0,4}/)?.[0].split(' ')||[];
 while(words.length){
  const match=countries.get(words.join(' '));
  if(match)return match;
  words.pop();
 }
}

// UPC-A, EAN-13 and GTIN-14 only. The last digit checks transcription,
// not registration or product identity. Preserve all leading zeroes.
const prefix=/\b(?:u\.?p\.?c\.?(?:-?a)?|ean(?:-?13)?|gtin(?:-?(?:12|13|14))?|bar ?code)\b(?: code)?[ :#.-]*/g;
function validCode(code){
 if(!/^\d{12,14}$/.test(code)||/^0+$/.test(code))return false;
 return [...code].reverse().reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0;
}
export function printedCodes(raw){
 const codes=new Set();
 let previous='';
 for(const line of clean(raw).split(/[\r\n]+/)){
  const text=line.trim();
  if(!text)continue;
  const bare=text.replaceAll(' ','');
  if(validCode(bare)&&!/(?:\b(?:tel|phone|fax|mobile|lot|batch|order|invoice|account|serial|tracking|reference|customer|style|model|sku|ref|id)\b)(?: (?:no|number|code|id))?[ #:.\-]*$/.test(previous)){
   codes.add(bare);
  }
  for(const match of text.matchAll(prefix)){
   const rest=text.slice(match.index+match[0].length);
   const printed=rest.match(/^(\d(?:[ -]?\d){11,13})(?![a-z0-9]|[ -]?\d)/)?.[0];
   if(!printed)continue;
   const code=printed.replace(/[ -]/g,'');
   if(validCode(code))codes.add(code);
  }
  previous=text;
 }
 return [...codes];
}

export function originNotes(raw){
 const label=clean(raw);
 const text=label.replace(/\s+/g,' ');
 const notes=[];
 for(const match of text.matchAll(/\b(made in|manufactured in|product of|country of origin|assembled in)\b *:? */g)){
  const key=match[1]==='assembled in'?'assembled':'made';
  if(notes.some(n=>n.key===key)||/\b(?:not|isnt|never|may be|might be|could be|no) $/.test(text.slice(0,match.index)))continue;
  const place=country(text.slice(match.index+match[0].length));
  if(!place)continue;
  if(key==='assembled')notes.push(note(key,'Assembled in '+place,'The tag identifies where parts were put together. Parts can come from elsewhere.'));
  else notes.push(note(key,'Origin · '+place,'The label names this origin. Check any qualifiers about imported parts or materials.'));
 }
 if(/\bdistributed by\b/.test(text))notes.push(note('distributor','Distributed by','This names the distributor. Manufacturing location is a separate claim.'));
 if(printedCodes(label).length){
  notes.push(note('upc','Product barcode','A barcode can identify an item. Its prefix cannot tell you where it was made.'));
 }else if(/\bu\.?p\.?c\.?[ :#-]+\d/.test(text)){
  notes.push(note('upc','Check UPC','Recheck the digits under the barcode.'));
 }
 if(/\b(?:lot|batch)\b(?: (?:number|no\.?|code|id))?[ :#-]+(?=[a-z0-9/-]{0,24}\d)[a-z0-9]/.test(text)){
  notes.push(note('lot','Lot or batch code','This identifies a production run. Match the code and product to an official notice.'));
 }
 if(/\brecalls?\b|\brecalled\b/.test(text)){
  notes.push(note('recall','Recall reference','A mention alone cannot establish recall status. Check the official notice and affected lots.'));
 }
 return notes;
}
