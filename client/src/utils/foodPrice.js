// An observed US shelf label only. The caller checks that both products are
// groceries of the same kind. No package amounts from merchant descriptions.
const units={
 oz:['weight',28.349523125],lb:['weight',453.59237],g:['weight',1],kg:['weight',1000],
 'fl oz':['volume',29.5735295625],ml:['volume',1],l:['volume',1000],egg:['egg',1]
};
const names=String.raw`(?:fl(?:uid)?\.?\s*oz|fluid\s+ounces?|oz|ounces?|lbs?|pounds?|g|grams?|kg|kilograms?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|eggs?|ct|count|dozen)\b`;
const amountPattern=new RegExp(String.raw`(\d{1,6}(?:\.\d{1,3})?)\s*[-]?\s*(${names})`,'g');
const ratePattern=new RegExp(String.raw`^\s*(?:\/|per\b)\s*(?:(1|100)\s*)?(${names})`);
const pricePattern=/(?:^|[\s:(]|\busd?)\$\s*((?:0|[1-9]\d{0,2})\.\d{2})(?![\d.,]\d|\d)/;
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

// Each side must supply whole amounts. The separator prevents OCR fragments
// on different sides from completing a price, rate or quantity.
const boundary='\x1f';
const shelfOffer=/\b(?:deal|rollback|discounted|markdown|multibuy|packs?)\b/;
export function readShelfPrice(panels){
 if(!Array.isArray(panels)||!panels.length||panels.some(p=>typeof p!=='string'||p.length>4000||p.includes(boundary)))return null;
 const sides=[];
 for(const panel of panels){
  const side=panel.toLowerCase().replace(/\s+/g,' '),back=backPanel.exec(side);
  if(/^\s*(?:lot\s*[:#]?\s*\d{3,16}|upc\s*[:#]?\s*\d{8,14})\s*$/.test(side))continue;
  if(shelfOffer.test(side))return null;
  // A back panel never supplies the size. Don't lose a second price or a
  // promotional condition by discarding the ingredient list.
  if(back){
   if(/[$¢£€¥]|\d+[.,]\d\d\b/.test(side.replace(amountPattern,' '))||
      promotion.test(side)||bundle.test(side)||nonfood.test(side.replace(/\bcups?\b/g,'')))return null;
   const header=side.slice(0,back.index);
   if(back[0].startsWith('ingredient')||back[0]==='nutrition'||/\bnet\s*(?:wt|weight|contents?)\b/.test(header))sides.push(header);
   else if(header.match(amountPattern))return null;
  }else sides.push(side);
 }
 const text=sides.join(' '+boundary+' ');
 return sides.some(s=>s.split('$').length===3)?pairedPrice(text):parsePrice(text,true);
}

// One shelf tag may show both a total and a rounded rate. Hide just one
// price at a time, so both reads still have to pass the same package checks.
function pairedPrice(text){
 if(text.length>4000||text.split('$').length!==3)return null;
 const prices=[...text.matchAll(new RegExp(pricePattern,'g'))];
 if(prices.length!==2)return null;
 const reads=prices.map(m=>{
  const head=text.slice(0,m.index),tail=text.slice(m.index+m[0].length);
  const rate=ratePattern.exec(tail);
  const before=rate?head.replace(/\bunit price\s*:?\s*$/,''):head;
  return parsePrice(before+' | '+tail.slice(rate?.[0].length||0),true);
 });
 const total=reads.find(p=>p&&!p.printed),rate=reads.find(p=>p?.printed);
 if(!total||!rate||total.basis!==rate.basis)return null;
 const expected=total.perUnit*rate.quantity*(units[rate.unit][1]/units[total.unit][1]);
 return money(expected)===money(rate.price)?total:null;
}

const strayUnit=new RegExp(String.raw`\b(?!eggs?\b)${names}`);
function shelfAmounts(rest){
 const sizes=new Map();
 let dual=false;
 for(const side of rest.split(boundary)){
  const amounts=[...side.matchAll(amountPattern)];
  // No residual numbers suggesting other sizes, bundle counts, or prices.
  const other=side.replace(amountPattern,' ').replace(/\b\d{1,3}\s*%|\b\d{8,14}\b/g,'');
  if(/[\d¼½¾×]/.test(other)||strayUnit.test(other))return null;
  if(amounts.length>2)return null;
  if(amounts.length===2){
   const [a,b]=amounts;
   if(unitOf(a[2])===unitOf(b[2])||!/^\s*\(?\s*$/.test(side.slice(a.index+a[0].length,b.index)))return null;
   dual=true;
  }
  for(const m of amounts){
   if(/[a-z0-9.,+\-]$/.test(side.slice(0,m.index)))return null;
   const unit=unitOf(m[2]),quantity=Number(m[1])*(m[2]==='dozen'?12:1);
   if(!quantity||unit==='egg'&&!Number.isInteger(Number(m[1])))return null;
   if(quantity*units[unit][1]>(unit==='egg'?60:25000))return null;
   const prior=sizes.get(unit);
   if(prior&&prior.quantity!==quantity)return null;
   sizes.set(unit,{quantity,m});
  }
 }
 if(!dual)return sizes.size<=1?[...sizes.values()].map(s=>s.m):null;
 // A US and a metric amount must actually appear together on one side.
 // Accept standard rounding to the nearest gram or milliliter only.
 const us=['oz','lb','fl oz'].find(u=>sizes.has(u));
 const metric=(us==='fl oz'?['ml','l']:['g','kg']).find(u=>sizes.has(u));
 if(sizes.size!==2||!us||!metric)return null;
 const canonical=sizes.get(us),value=canonical.quantity*units[us][1];
 const delta=Math.abs(value-sizes.get(metric).quantity*units[metric][1]);
 const decimals=sizes.get(metric).m[1].split('.')[1]?.length||0;
 const precision=units[metric][1]/(2*10**decimals);
 return delta<=Math.min(0.5,value*0.01,precision)?[canonical.m]:null;
}

export function readFoodPrice(text){
 return parsePrice(text,false);
}

function parsePrice(text,shelf){
 if(typeof text!=='string'||text.length>4000)return null;
 const t=text.toLowerCase().replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim()
  .replace(/\b(\d{1,2}) (?:grade a{1,2} )?(?:extra[ -]large|large|medium|small|jumbo) eggs\b/g,'$1 eggs');
 if(t.split('$').length!==2||/[¢£€¥]|\b(?:cad|aud|nzd|mxn|hkd)\b/.test(t)||
  promotion.test(t)||nonfood.test(t)||backPanel.test(t)||bundle.test(t))return null;
 const match=pricePattern.exec(t);
 if(!match)return null;
 const price=Number(match[1]),tail=t.slice(match.index+match[0].length);
 if(!(price>0)||/\d+[.,]\d\d\b/.test(t.replace(match[0], ' ').replace(amountPattern,' ')))return null;
 const rate=ratePattern.exec(tail);
 const rest=t.slice(0,match.index)+(shelf?' $ ':' ')+tail.slice(rate?.[0].length||0);
 const sizes=shelf?shelfAmounts(rest):null;
 if(shelf&&(!sizes||!rate&&/\bunit price\b/.test(t)))return null;
 let quantity,word;
 if(rate){
  quantity=Number(rate[1]||1);
  word=rate[2];
  if(quantity===100&&!['g','ml'].includes(word))return null;
  if(/\bper\b|\//.test(rest))return null;
  if(shelf){
   if(sizes.length&&units[unitOf(sizes[0][2])][0]!==units[unitOf(word)][0])return null;
  }else if([...rest.matchAll(amountPattern)].length)return null;
 }else{
  if(/^\s*(?:\/|per\b)|^[a-z]/.test(tail)||/\bper\b|\//.test(t))return null;
  const amounts=sizes||[...t.matchAll(amountPattern)];
  if(amounts.length!==1)return null;
  const m=amounts[0];
  if(!shelf&&/[a-z0-9.,+\-]$|\d\s+$/.test(t.slice(0,m.index).replace(/\$\s*\d+\.\d\d\s*$/,'')))return null;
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
