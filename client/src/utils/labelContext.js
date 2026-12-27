// All links are fixed. Never prefill a lookup with scanned health or menu text.
export const contextSources=[
 {label:'NIH · search dietary supplement labels',url:'https://dsld.od.nih.gov/'},
 {label:'DailyMed · search drug labels',url:'https://dailymed.nlm.nih.gov/dailymed/'},
 {label:'FDA · Supplement Facts and blends',url:'https://www.fda.gov/food/information-consumers-using-dietary-supplements/questions-and-answers-dietary-supplements'},
 {label:'FDA · Drug Facts',url:'https://www.fda.gov/drugs/nonprescription-over-counter-drugs-consumer-information/over-counter-drug-facts-label'},
 {label:'USP · verified product directory',url:'https://www.quality-supplements.org/usp_verified_products'},
 {label:'NSF · product listings',url:'https://listings.nsf.org/'},
 {label:'NSF · Certified for Sport search',url:'https://www.nsfsport.com/certified-products/'},
 {label:'Informed Sport · search products and batches',url:'https://sport.wetestyoutrust.com/'},
 {label:'GOV.UK · asking about ingredients when eating out',url:'https://www.gov.uk/government/publications/food-allergy-and-intolerance-advice-for-consumers/food-allergy-and-intolerance-advice-for-consumers'},
 {label:'The Vegan Society · fining in wine and beer',url:'https://www.vegansociety.com/news/blog/30-years-quenching-vegans%E2%80%99-thirst'}
];

const clean=raw=>typeof raw==='string'?raw.slice(0,10000).replace(/[®™]/g,'')
 .normalize('NFKC').replace(/[‐‑‒–—-]/g,' ').replace(/\s+/g,' ').trim():'';
const facts=/\b(supplement|drug) *facts\b/i;
const note=(key,term,reason)=>({key,term,reason});

// The names of standards (e.g. "acetaminophen USP") and references to a
// facility are different from a product mark. No lookup runs automatically.
const marks=[
 [/\b(?:USP (?:dietary supplement )?verified|verified by USP)\b/i,'usp','USP Verified wording','Look for this exact formulation in the USP verified product directory.'],
 [/\bNSF certified for sport\b/i,'sport','NSF Certified for Sport wording','Compare the product and lot with the NSF Certified for Sport directory.'],
 [/\b(?:NSF (?:contents )?certified(?! for sport)|certified by NSF)\b/i,'nsf','NSF certification wording','Check the product and the specific standard in NSF product listings.'],
 [/\binformed sport\b/i,'informed','Informed Sport','Check the exact product and batch in the Informed Sport directory.'],
 [/\b(?:third|3rd) party (?:lab )?(?:tested|verified|certified)\b/i,'thirdParty','Third-party claim','Which organization checked it, what did it test and does its report cover this lot?']
];
function affirmative(text,pattern){
 const match=pattern.exec(text);
 if(!match)return false;
 const before=text.slice(0,match.index);
 const after=text.slice(match.index+match[0].length);
 return !/\b(?:no|non|not|never|without|free (?:from|of)) (?:a |an |any |yet |currently )?$/i.test(before)&&
  !/^ (?:manufacturing |production |testing )?(?:facility|facilities|lab|laboratory|plant|factory|free)\b/i.test(after);
}

// Identify units in the facts panel only. Deliberately do not transcribe
// numeric readings, calculate a dose or turn directions into recommendations.
const quantity=/\b\d{1,6}(?:[.,]\d{1,4})? *(?:mcg|[μu]g|mg|g|i\.?u\.?|cfu)\b/i;
export function supplementNotes(raw){
 const text=clean(raw);
 const heading=facts.exec(text);
 if(!heading)return [];
 const supplement=heading[1].toLowerCase()==='supplement';
 const out=[supplement?
  note('supplement','Supplement Facts','Compare serving size and ingredients with the original package and the NIH label database. Check “Other ingredients” for capsule and coating details.'):
  note('drug','Drug Facts','Compare the active and inactive ingredients on the package with the matching DailyMed label. Check the exact strength and form.')];
 const panel=text.slice(heading.index+heading[0].length).split(/\b(?:warnings?|directions|suggested use|other ingredients|inactive ingredients|net (?:weight|wt))\b/i,1)[0];
 if(supplement&&affirmative(panel,/\bproprietary blends?\b/i)){
  out.push(note('blend','Proprietary blend','A blend total may cover several ingredients. Ask the maker which individual amounts are disclosed.'));
 }
 if(quantity.test(panel)||(!supplement&&/\b\d{1,3}(?:\.\d+)? *%(?! *DV\b)/i.test(panel))){
  out.push(note('amount','Printed amount','The scanner can misread decimal points or units. Check each amount on the original label.'));
 }
 for(const [pattern,key,term,reason] of marks){
  if(affirmative(text,pattern))out.push(note(key,term,reason));
 }
 return out;
}

// These prompts ask about preparation. The dish name cannot answer them.
// Reject common non-food senses and ingredients on other types of packaging.
const questions=[
 [/\b(?:sauces?|dressings?|vinaigrette|gravy|pesto|aioli|marinade|glaze|caesar salad|pad thai)\b/,'sauce','Sauce or dressing','What goes into the sauce or dressing? Can the kitchen check for dairy, egg or fish ingredients?'],
 [/\b(?:soups?|broth|ramen|pho|risotto|stock base|(?:beef|chicken|vegetable|fish) stock)\b/,'stock','Stock or broth','What is the base made from? Can the kitchen check the stock and any finishing ingredients?'],
 [/\b(?:fries|fried|deep fry|tempura)\b/,'cooking','Cooking and preparation','Which oil or fat is used? Is the fryer or cooking surface shared?'],
 [/\b(?:wine|wines|beer|beers|lager|pale ale|stout|prosecco|champagne|merlot|chardonnay|pinot noir|cabernet sauvignon)\b/,'fining','Wine or beer','Can the producer confirm whether this drink was fined? If so, which fining agents were used?']
];
export function menuNotes(raw){
 const text=clean(raw).toLowerCase();
 if(facts.test(text)||/\b(?:materials|fabric|shampoo|detergent|soap|clothing|shirt|hoodie|dress|jacket|boots)\b/.test(text))return [];
 // A drink label may include a food panel. Only its heading identifies the drink.
 const heading=text.split(/\b(?:nutrition *facts|ingredients)\b/,1)[0];
 const dish=heading
  .replace(/\b(?:root beer|ginger beer|wine vinegar|beer batter(?:ed)?|(?:wine|beer|champagne) (?:glass(?:es)?|opener|rack|mug|stein|bottle opener|red|colou?r(?:ed)?)|dressing (?:gown|room|table|wound)|(?:wound|sterile|surgical) dressing)\b/g,' ')
  .replace(/\b(?:wine|beer|champagne) (?=sauce|glaze|reduction|vinaigrette)/g,'');
 const out=questions.filter(([pattern,key])=>(heading===text||key==='fining')&&affirmative(dish,pattern))
  .map(([,key,term,reason])=>note(key,term,reason));
 if(heading===text&&!out.length&&/\b(?:restaurant|menu|entrees|appetizers)\b/.test(dish)&&
    /\b(?:burger|salad|sandwich|pasta|pizza|tacos?|rice|noodles?|curry|bowl)\b/.test(dish)){
  out.push(note('menu','Menu item','Can the kitchen confirm the ingredients, toppings and cooking fat for this dish?'));
 }
 return out;
}
