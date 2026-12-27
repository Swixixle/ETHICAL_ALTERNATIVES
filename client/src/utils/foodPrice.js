// An observed US shelf label only. The caller checks that both products are
// groceries of the same kind. No package amounts from merchant descriptions.
const units={
 oz:['weight',28.349523125],lb:['weight',453.59237],g:['weight',1],kg:['weight',1000],
 'fl oz':['volume',29.5735295625],ml:['volume',1],l:['volume',1000],egg:['egg',1]
};
const names=String.raw`(?:fl(?:uid)?\.?\s*oz|fluid\s+ounces?|oz|ounces?|lbs?|pounds?|g|grams?|kg|kilograms?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|eggs?|ct|count|dozen)\b`;
const amountPattern=new RegExp(String.raw`(\d{1,6}(?:\.\d{1,3})?)\s*[-]?\s*(${names})`,'g');
const ratePattern=new RegExp(String.raw`^\s*(?:\/|per\b)\s*(?:(1|100)\s*)?(${names})`);
function unitOf(word){
 if(word.startsWith('fl'))return 'fl oz';
 if(/^(?:oz|ounce)/.test(word))return 'oz';
 if(/^(?:lb|pound)/.test(word))return 'lb';
 if(word.startsWith('k'))return 'kg';
 if(word.startsWith('g'))return 'g';
 if(word.startsWith('m'))return 'ml';
 if(word.startsWith('l'))return 'l';
 return 'egg';
}

const promotion=/\b(?:members?|memberships?|coupons?|digital|loyalty|reward[s]?|club|card|promo(?:tion)?|discount|sale|save|savings|was|now|regular price|original price|reg\.? price|off|free with|buy|get|bogo|must purchase|w(?:ith)? card|rebate|each|ea|clearance|special|multi[ -]?buy)\b/;
const nonfood=/\b(?:shampoo|conditioner|cosmetics?|deodorant|soap|wash|scrub|lotion|cream rinse|makeup|perfume|toothpaste|cleaner|detergent|bleach|softener|candles?|glue|paint|motor oil|clothing|shirts?|hoodies?|fabric|cotton|polyester|wool|pans?|mugs?|tumblers?|tools?|dog|cat|pet|medicine|supplements?|cleanser|moisturi[sz]er|toothbrush|mouthwash|saniti[sz]er|fragrance|razors?|shoes?|batteries|glasses|cups?|capsules?|tablets?|drug facts)\b/;
const backPanel=/\b(?:servings?|portions?|nutrition|calories|ingredients?|daily value|sodium|protein\s*\d|carbohydrate|total (?:fat|sugars?)|recipe|directions)\b/;
const bundle=/\b(?:\d+\s*[-]?\s*(?:for\b|pack\b|pk\b|x\s*\d+)|(?:pack|case) of\b|multipack|multi pack)\b|\d\s*\/\s*\$|\d\s*(?:×|x)\s*(?:\$|\d)|\b(?:oz|lb|g|kg|ml|l)\s*[x×]\s*\d/;
const money=n=>'$'+(Math.round((n+Number.EPSILON)*100)/100).toFixed(2);
const size=(n,unit)=>unit==='egg'&&n!==1?n+' eggs':n+' '+unit;
const scale=unit=>unit==='g'||unit==='ml'?100:1;
const per=unit=>scale(unit)===100?'100 '+unit:unit;

export function readFoodPrice(text){
 if(typeof text!=='string'||text.length>4000)return null;
 const t=text.toLowerCase().replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim()
  .replace(/\b(\d{1,2}) (?:grade a{1,2} )?(?:extra[ -]large|large|medium|small|jumbo) eggs\b/g,'$1 eggs');
 if(t.split('$').length!==2||/[¢£€¥]|\b(?:cad|aud|nzd|mxn|hkd)\b/.test(t)||
  promotion.test(t)||nonfood.test(t)||backPanel.test(t)||bundle.test(t))return null;
 const match=/(?:^|[\s:(]|\busd?)\$\s*((?:0|[1-9]\d{0,2})\.\d{2})(?![\d.,]\d|\d)/.exec(t);
 if(!match)return null;
 const price=Number(match[1]),tail=t.slice(match.index+match[0].length);
 if(!(price>0)||/\d+[.,]\d\d\b/.test(t.replace(match[0], ' ').replace(amountPattern,' ')))return null;
 const rate=ratePattern.exec(tail);
 let quantity,word;
 if(rate){
  quantity=Number(rate[1]||1);
  word=rate[2];
  if(quantity===100&&!['g','ml'].includes(word))return null;
  const rest=t.slice(0,match.index)+' '+tail.slice(rate[0].length);
  if([...rest.matchAll(amountPattern)].length||/\bper\b|\//.test(rest))return null;
 }else{
  if(/^\s*(?:\/|per\b)|^[a-z]/.test(tail)||/\bper\b|\//.test(t))return null;
  const amounts=[...t.matchAll(amountPattern)];
  if(amounts.length!==1)return null;
  const m=amounts[0];
  if(/[a-z0-9.,+\-]$|\d\s+$/.test(t.slice(0,m.index).replace(/\$\s*\d+\.\d\d\s*$/,'')))return null;
  quantity=Number(m[1]);
  word=m[2];
 }
 const unit=unitOf(word),[basis,factor]=units[unit];
 if(unit==='egg'){
  if(!/\beggs?\b/.test(t)||!Number.isInteger(quantity))return null;
  if(word==='dozen')quantity*=12;
 }
 if(!(quantity>0)||quantity*factor>(unit==='egg'?60:25000))return null;
 const perUnit=price/quantity,displayRate=perUnit*scale(unit);
 const label=rate?money(price)+' per '+(quantity===1?unit:size(quantity,unit)):
  money(price)+' for '+size(quantity,unit)+' · '+(displayRate<0.005?'under $0.01':money(displayRate))+' per '+per(unit);
 return {price,quantity,unit,basis,perUnit,printed:!!rate,label};
}

export function compareFoodPrices(current,previous){
 const valid=p=>p&&typeof p.unit==='string'&&Object.hasOwn(units,p.unit)&&units[p.unit][0]===p.basis&&Number.isFinite(p.perUnit)&&p.perUnit>0;
 if(!valid(current)||!valid(previous)||current.basis!==previous.basis)return '';
 const ratio=(current.perUnit/units[current.unit][1])/(previous.perUnit/units[previous.unit][1]);
 if(!Number.isFinite(ratio)||ratio<=0)return '';
 const base=' per '+per(current.unit);
 if(Math.abs(ratio-1)<1e-9)return 'Same price'+base+' as the last one';
 const difference=Math.abs(ratio-1)*100;
 const amount=difference<1?'Under 1%':ratio<1&&difference>=99.5?'Over 99%':Math.round(difference)+'%';
 return amount+(ratio<1?' less':' more')+base+' than the last one';
}
