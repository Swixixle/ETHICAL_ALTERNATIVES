import {sourcedBrand,key,groupIds} from './entityEvidence.js';
import {labelBrand} from './shopping.js';
import {makers,makerIdentity} from './makerLedger.js';
import {readFoodPrice} from './foodPrice.js';

const brands=new Map([
 ['pepsico','PepsiCo'],['coca-cola','Coca-Cola'],['mondelez-international','Mondelēz International'],
 ['tyson-foods','Tyson Foods'],['magnum-ice-cream','The Magnum Ice Cream Company']
]);
const retailers=['Great Value','Marketside','Sam’s Choice','bettergoods','Favorite Day','Good & Gather'];
// Extra exact grocery labels, kept separate from verified corporate findings.
const extra=[
 ['Quaker Oats',/\bquaker(?: oats?)?\b/i,'PepsiCo','https://www.pepsico.com/brands/quaker'],
 ['Jif',/\bjif\b/i,'The J. M. Smucker Co.','https://www.jmsmucker.com/brands-you-love/frozen-handheld-and-spreads'],
 ['Kraft Mac & Cheese',/\bkraft\s+mac(?:aroni)?\s*(?:&|and|n)\s*cheese\b/i,'The Kraft Heinz Company','https://www.kraftheinz.com/kraft-mac-and-cheese/about-us'],
 ['Stouffer’s',/\bstouffer[’']?s\b/i,'Nestlé USA','https://www.nestleusa.com/brands/culinary'],
 ['Lean Cuisine',/\blean cuisine\b/i,'Nestlé USA','https://www.nestleusa.com/brands/culinary'],
 ['Tyson',/\btyson\b(?=.{0,32}\b(?:chicken|nuggets?|wings?|breasts?|tenders?|strips?)\b)/i,'Tyson Foods','https://www.tysonfoods.com/']
];
const named=[
 ['The Kraft Heinz Company',/\b(?:the )?kraft heinz\b/i,'kraft-heinz'],
 ['Starbucks',/\bstarbucks\b/i,'starbucks'],
 ['Nestlé USA',/\bnestl[eé] usa\b/i,''],
 ['Nestlé',/\bnestl[eé]\b/i,'nestle'],
 ['Blue Bell Creameries',/\bblue bell(?: creameries| ice cream)\b/i,''],
 ['The J. M. Smucker Co.',/\bj\.? ?m\.? smucker\b/i,''],
 ['ConAgra Grocery Products',/\bconagra grocery products\b/i,'']
];
const fallback={
 Doritos:'tortilla chips','Lay’s':'potato chips',Oreo:'cookies','Coca-Cola':'cola',Pepsi:'cola',
 'Diet Coke':'diet cola','Pepsi Zero Sugar':'diet cola','Quaker Oats':'oats',Starbucks:'coffee',
 'Ben & Jerry’s':'ice cream','Blue Bell Creameries':'ice cream',Jif:'peanut butter',
 'Pachamama Coffee':'coffee',"Dean's Beans":'coffee'
};
const categories=[
 ['mac and cheese',/mac(?:aroni)? (?:and |n )?cheese/],['ice cream',/ice cream/],
 ['tortilla chips',/(?:corn|tortilla|nacho) chips?|doritos/],['potato chips',/potato chips?/],
 ['cookies',/cookies?|biscuits?/],['crackers',/crackers?/],['peanut butter',/peanut butter/],
 ['chocolate milk',/chocolate milk/],['hot cocoa',/hot (?:chocolate|cocoa)/],['chocolate spread',/chocolate (?:hazelnut )?spread/],['chocolate',/(?:dark |milk )?chocolate(?: bars?)?/],
 ['oat milk',/oat (?:milk|drink|beverage)/],['plant milk',/(?:almond|coconut|soy|rice) (?:milk|drink|beverage)/],
 ['coffee cake',/coffee cake/],['coffee',/coffee|espresso/],['tea',/tea|chai/],['cola',/cola|pepsi/],['eggs',/eggs/],
 ['breakfast bars',/(?:granola|protein|cereal|oat) bars?/],['oats',/oats|oatmeal/],['cereal',/cereal|granola/],
 ['pizza',/pizza/],['bread',/bread/],['yogurt',/yogh?urt/],['cheese',/cheese/],['milk',/milk/],
 ['chicken nuggets',/chicken nuggets?/],['chicken',/chicken/],['ground beef',/ground beef/],['salmon',/salmon/],
 ['sausage',/sausages?/],['bacon',/bacon/],['rice',/rice/],['beans',/beans/],['flour',/flour/],
 ['ketchup',/ketchup/],['pasta',/pasta|spaghetti/],['soup',/soup/],['tortillas',/tortillas?/],['juice',/juice/],['water',/spring water|mineral water/],
 ['apples',/apples/],['bananas',/bananas/],['tomatoes',/tomatoes/],['spinach',/spinach/]
].map(([name,re])=>[name,new RegExp('\\b(?:'+re.source+')\\b','i')]);
const exclude=/\b(?:cleaning|cleanser|milk of magnesia|cosmetics?|shampoo|conditioner|soap|cream rinse|body wash|cleaner|toothpaste|lotion|body butter|fabric|cotton|polyester|leggings|shirts?|hoodies?|supplement facts|capsules?|prescription|pet food|dog|cat food|baby formula|infant formula|coffee maker|mugs?|ice cream scoop|tea tree)\b/i;
const role=/\b(?:distributed by|sold by|marketed by|(?:made|packed|manufactured|produced) for)\b/i;
const producer=/\b(?:made|manufactured|produced|roasted|processed) by\b/i;
const groceryMakers=makers.filter(m=>['deans-beans','equal-exchange','pachamama-coffee','little-red-cup-tea','olipop','mi-rancho','zacks-mighty'].includes(m.entity_id));
const heading=t=>t.split(/\b(?:ingredients?|may contain|contains|nutrition facts|allergens?|ingredientes|ingrédients)\b/i)[0].slice(0,300);
const normalize=t=>t.replaceAll('&',' and ').replace(/[^\p{L}0-9]+/gu,' ').trim().toLowerCase();

function classify(title){
 let kind=categories.find(([,re])=>re.test(title))?.[0]||'';
 if(kind==='cola'&&/\b(?:zero|diet|sugar free)\b/.test(title))kind='diet cola';
 if(kind==='coffee'&&/\bdecaf(?:feinated)?\b/.test(title))kind='decaf coffee';
 if(kind==='chocolate'&&/\b(dark|milk) chocolate\b/.test(title))kind=title.match(/\b(dark|milk) chocolate\b/)[0];
 if(kind==='tortilla chips'&&/\bnacho\b/.test(title))kind='nacho tortilla chips';
 return kind;
}
const compatibleKind=k=>k.replace(/^(?:nacho|milk|dark|decaf|diet) /,'');
export function foodIdentity(result){
 const panels=result.sides||[result];
 const heads=panels.map(r=>heading(r.text||''));
 const header=heads.join(' ');
 if(result.menu?.length||result.supplement?.length||exclude.test(header))return null;
 const title=normalize(header);
 // A company mentioned after "distributed by" is not the producer. Match
 // a printed manufacturing clause independently of the front or ingredients.
 const producers=panels.flatMap(s=>s.text.split(producer).slice(1).map(t=>t.split(role)[0].trim().split(/\n/)[0]));
 const isDistributor=!producers.length&&panels.some(s=>role.test(s.text));
 const subject=producers[0]||header;
 const text=' '+normalize(subject)+' ';
 const listed=groceryMakers.filter(m=>[m.name,...m.aliases].some(a=>text.includes(' '+normalize(a)+' ')));
 const namedFood=named.filter(([,re])=>re.test(subject)).filter(r=>r[0]!=='Nestlé'||!/nestl[eé] usa/i.test(subject));
 const products=extra.filter(([,re])=>re.test(subject));
 let name='',owner='',source,slug='';
 let family=producers.length?labelBrand(subject):sourcedBrand(result.brand);
 if(!family){
  const store=retailers.find(b=>text.trim()===normalize(b)||text.trim().startsWith(normalize(b)+' '));
  if(store)family=sourcedBrand(store);
 }
 const id=family&&groupIds[family.group];
 const retail=family&&retailers.includes(family.brand);
 const known=family&&(brands.has(id)||retail);
 if(known&&products.length===1&&products[0][2]===family.brand)products.length=0;
 const kinds=[...new Set(heads.map(t=>compatibleKind(classify(normalize(t)))).filter(Boolean))];
 const conflict=producers.length>1||kinds.length>1||listed.length+namedFood.length+products.length+Number(!!known)>1;
 if(conflict)return {conflict:true};
 if(known){
  name=family.brand;owner=family.group;slug=id||'';source=family.sources[0];
 }else if(products.length){
  const [brand,,parent,url]=products[0];
  name=brand;owner=parent;slug=groupIds[sourcedBrand(owner)?.group]||named.find(n=>n[0]===owner)?.[2]||'';
  source={title:'Brand portfolio',url};
 }else if(namedFood.length){
  [name,,slug]=namedFood[0];
 }else if(listed.length)name=listed[0].name;
 const maker=makerIdentity(name);
 if(maker)source={title:maker.labor_scope,url:maker.labor_url};
 if(producers.length&&result.brand&&name&&key(result.brand)!==key(name)&&
    key(result.brand)!==key(owner)&&key(sourcedBrand(result.brand)?.group)!==key(name))
  return {conflict:true};
 let kind=classify(title)||fallback[name]||'';
 if(kind==='beans'&&name==="Dean's Beans")kind='coffee';
 if(!kind&&(!name||retail))return null;
 // Never combine dollar figures, nutrition facts or portions into package size.
 const price=readFoodPrice(panels.map(s=>s.text.includes('$')?s.text:heading(s.text)).join('\n'));
 const claim=/\b(?:not organic|non organic|no organic)\b/.test(title)?'':
  /\bmade with organic\b/.test(title)?'Made with organic ingredients':/\borganic\b/.test(title)?'Organic wording':'';
 const farm=/\bfarm raised\b/.test(title)&&!/\b(?:not|non) farm raised\b/.test(title);
 return {name,owner:key(owner)===key(name)?'':owner,source,slug,maker,kind,claim,farm,price,
  retail,distributor:isDistributor,printedProducer:panels.some(s=>producer.test(s.text)),header};
}

export function foodSignal(r,adding){
 const info=foodIdentity(r);
 const price=info?.price||readFoodPrice(r.text);
 if(info?.conflict)return '';
 if(r.mark&&!info)return 'logo '+r.mark;
 if(!price&&adding&&/^\s*\$\s*\d{1,3}\.\d{2}\s*$/.test(r.text))return r.text.trim();
 if(info||price&&adding)return JSON.stringify([info?.name,info?.kind,price?.label,info?.claim,info?.farm]);
 if(adding&&(producer.test(r.text)||role.test(r.text)))return r.text.trim();
 if(r.panel||/\bnutrition facts\b/i.test(r.text))return r.text.trim().toLowerCase().replace(/\s+/g,' ');
 return '';
}
