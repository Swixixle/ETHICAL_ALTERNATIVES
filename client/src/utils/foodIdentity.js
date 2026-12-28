import {sourcedBrand,key,groupIds} from './entityEvidence.js';
import {labelBrand} from './shopping.js';
import {makers,makerIdentity} from './makerLedger.js';
import {readShelfPrice} from './foodPrice.js';

const brands=new Map([
 ['pepsico','PepsiCo'],['coca-cola','Coca-Cola'],['mondelez-international','Mondelēz International'],
 ['tyson-foods','Tyson Foods'],['magnum-ice-cream','The Magnum Ice Cream Company']
]);
const retailers=['Great Value','Marketside','Sam’s Choice','Member’s Mark','bettergoods','Favorite Day','Good & Gather'];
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
 ['The Kraft Heinz Company',/\b(?:the )?kraft heinz\b/i,'kraft-heinz',['Kraft Heinz','Kraft Heinz Company']],
 ['Starbucks',/\bstarbucks\b/i,'starbucks',['Starbucks Corporation','Starbucks Coffee']],
 ['Nestlé USA',/\bnestl[eé] usa\b/i,'',['Nestlé USA Inc.']],
 ['Nestlé',/\bnestl[eé]\b/i,'nestle',['Nestlé S.A.']],
 ['Blue Bell Creameries',/\bblue bell(?: creameries| ice cream)\b/i,'',['Blue Bell Creameries L.P.','Blue Bell Ice Cream']],
 ['The J. M. Smucker Co.',/\b(?:the )?j\.? ?m\.? smucker\b/i,'',['J.M. Smucker','J.M. Smucker Co.','J.M. Smucker Company']],
 ['ConAgra Grocery Products',/\bconagra grocery products\b/i,'',['ConAgra Grocery Products LLC']]
];
const fallback={
 Doritos:'tortilla chips','Lay’s':'potato chips',Oreo:'cookies','Coca-Cola':'cola',Pepsi:'cola',
 'Diet Coke':'diet cola','Pepsi Zero Sugar':'diet cola','Quaker Oats':'oats',Starbucks:'coffee',
 'Ben & Jerry’s':'ice cream','Blue Bell Creameries':'ice cream',Jif:'peanut butter',
 'Pachamama Coffee':'coffee',"Dean's Beans":'coffee'
};
const categories=[
 ['mac and cheese',/mac(?:aroni)? (?:and |n )?cheese/],['ice cream',/ice cream/],
 ['tortilla chips',/(?:corn|tortilla|nacho) chips?|doritos/],['potato chips',/potato chips?/],['chips',/^frito lay (?:inc )?chips\b/],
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
const role=/\b(?:(?:distributed|dist\.?|sold|marketed|imported|packed|packaged|bottled)\s+(?:exclusively\s+)?by|(?:made|packed|packaged|manufactured|produced|distributed|bottled|roasted|exclusively)\s+(?:exclusively\s+)?for|distribu[ií]d[oa]\s+por|distribu[eé]e?\s+par|(?:fabricado|producido)\s+para|fabriqu[eé]\s+pour)\b/i;
const producer=/\b(?:made|manufactured|produced|roasted|processed)\s+by\b\s*:?\s*/i;
// A comparison or denial can name a real brand without identifying this item.
// Keep ordinary label statements such as “not organic” and “milk alternative”.
const comparison=/\b(?:compar(?:e|ed|able) (?:to|with)|alternatives? to|substitute for|inspired by|similar to|like|copy of|imitates?|imitation of|dupe for|instead of|under licen[cs]e from|versus|vs|(?:we sell|we offer) .{0,80} alternatives?)\b/;
const disclaimer=/\b(?:unaffiliated with|no (?:affiliation|connection|relation) (?:to|with)|not (?:affiliated|associated|related|connected|endorsed|sponsored|from|by|(?:made|manufactured|produced|roasted|processed|distributed|owned|sold|marketed) by))\b/;
const otherEntity=/\b(?:partners|associates|enterprises?|foundation|holdings|llc|ltd|solutions|ventures|collective|trading|distributors?|coffee house|roasting company|bakery|roasters inc)\b/;
const unclearIdentity=()=>({conflict:true,identityUnclear:true});
function referenceOnly(text,name){
 const words=' '+normalize(text)+' ';
 if(comparison.test(words)||disclaimer.test(words))return true;
 if(!name)return false;
 const aliases=named.find(([company])=>company===name)?.[3]||sourcedBrand(name)?.aliases||[];
 return [name,...aliases].some(alias=>{
  const label=' '+normalize(alias)+' ';
  return words.includes(' not'+label)||words.includes(' not a'+label)||
   words.includes(label+'style ')||words.includes(label+'alternative ');
 });
}
export const priceCue=text=>/[$¢]|\bunit\s+price\b/i.test(text);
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
function storeLabel(panel){
 const head=normalize(heading(panel.text||'').split(role)[0].split(producer)[0]);
 const store=retailers.find(b=>head===normalize(b)||head.startsWith(normalize(b)+' '));
 return store?sourcedBrand(store):null;
}

// A private-label front, its own retailer's distribution line and one
// explicit producer can be different names on the same grocery package.
export function differentBrands(a,b,panels){
 const first=storeLabel(a),second=storeLabel(b);
 if(!first&&!second&&(!a.brand||!b.brand||a.brand===b.brand))return false;
 const left=first?.brand||a.brand||(second&&foodIdentity(a)?.name);
 const right=second?.brand||b.brand||(first&&foodIdentity(b)?.name);
 if(!left||!right||left===right)return false;
 return !compatibleStorePanels(panels||[...(a.sides||[a]),b]);
}
function compatibleStorePanels(panels){
 const store=panels.map(storeLabel).find(Boolean);
 if(!store||!panels.some(p=>classify(normalize(heading(p.text)))))return false;
 let makers=0;
 for(const p of panels){
  if(exclude.test(p.text))return false;
  const label=storeLabel(p);
  if(label&&label!==store)return false;
  const brand=p.brand||foodIdentity(p)?.name;
  if(!brand||brand===store.brand)continue;
  const line=p.text.trim();
  if(producer.exec(line)?.index===0&&++makers===1&&foodIdentity(p)?.name)continue;
  if((label||role.exec(line)?.index===0)&&role.test(line)&&sourcedBrand(brand)?.group===store.group)continue;
  return false;
 }
 return true;
}
// A heading may include product descriptors. In a “made by” clause the
// entire name must match. A matching prefix cannot establish the same entity.
function identify(subject,printed,family){
 const text=' '+normalize(subject)+' ';
 const matchesName=a=>printed?key(subject)===key(a):text.includes(' '+normalize(a)+' ');
 const listed=groceryMakers.filter(m=>[m.name,...m.aliases].some(matchesName));
 const namedFood=named.filter(([company,re,,aliases])=>printed?
  [company,...aliases].some(matchesName):re.test(subject)&&(company!=='Nestlé'||!/nestl[eé] usa/i.test(subject)));
 const products=extra.filter(([brand,re])=>printed?matchesName(brand):re.test(subject));
 const id=family&&groupIds[family.group];
 const retail=family&&retailers.includes(family.brand);
 const known=family&&(brands.has(id)||retail)&&(!printed||[family.brand,...family.aliases].some(matchesName));
 if(known&&products.length===1&&products[0][2]===family.brand)products.length=0;
 if(listed.length+namedFood.length+products.length+Number(!!known)>1)return unclearIdentity();
 let name='',owner='',source,slug='';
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
 return {name,owner,source,slug,maker,retail};
}
export function foodIdentity(result){
 const panels=result.sides||[result];
 const heads=panels.map(r=>heading(r.text||''));
 const header=heads.join(' ');
 if(result.menu?.length||result.supplement?.length||exclude.test(header))return null;
 const title=normalize(header);
 // A company mentioned after "distributed by" is not the producer. Match
 // a printed manufacturing clause independently of the front or ingredients.
 const producers=panels.flatMap(s=>s.text.split(producer).slice(1).map(t=>t.split(role)[0].trim().split(/\n|\bfor\b/i)[0]));
 const stores=[...new Set(panels.map(storeLabel).filter(Boolean))];
 const store=stores[0];
 const isDistributor=!producers.length&&panels.some(s=>role.test(s.text));
 const subject=producers.length?producers[0]:header;
 const printed=producers.length>0;
 const family=printed?labelBrand(subject):store||sourcedBrand(result.brand);
 const identity=identify(subject,printed,family);
 if(identity.conflict)return identity;
 const {name,owner,source,slug,maker,retail}=identity;
 const kinds=[...new Set(heads.map(t=>compatibleKind(classify(normalize(t)))).filter(Boolean))];
 if(stores.length>1||kinds.length>1)return {conflict:true};
 if(!name&&!kinds.length&&!(printed&&brands.has(groupIds[family?.group])))return null;
 if(producers.length>1||panels.some(p=>referenceOnly(p.text,name)))return unclearIdentity();
 if(printed){
  // A suffix on the next line can belong to the maker’s name.
  if(!name||panels.some(p=>{
   const clause=p.text.split(producer)[1]?.trim().split(role)[0];
   const continuation=clause?.split('\n')[1];
   return continuation&&otherEntity.test(normalize(continuation));
  }))return unclearIdentity();
  // A separate recognized front can be absent from the generic OCR match.
  // Compare it with the producer even if a different panel won that match.
  for(const head of heads){
   const face=head.split(role)[0].split(producer)[0].trim();
   if(!face)continue;
   const front=identify(face,false,labelBrand(face));
   if(front.conflict)return unclearIdentity();
   if(!front.name||front.retail||front.name===name)continue;
   if(front.owner&&[name,sourcedBrand(name)?.group].some(n=>key(n)===key(front.owner)))continue;
   return unclearIdentity();
  }
 }else if(name&&!isDistributor&&!retail&&(!kinds.length||otherEntity.test(title))){
  // No food description to qualify extra words in a name like “Kraft Heinz
  // Solutions”. Accept only a complete known name or a supported label.
  if(!heads.some(h=>identify(h.trim(),true,family).name===name))return unclearIdentity();
 }
 if(printed&&result.brand&&name&&key(result.brand)!==key(name)&&
    !(store&&sourcedBrand(result.brand)?.group===store.group)&&
    !(name==='Starbucks'&&result.brand==='Starbucks Corporation')&&
    key(result.brand)!==key(owner)&&key(sourcedBrand(result.brand)?.group)!==key(name))
  return {conflict:true};
 let kind=classify(title)||fallback[name]||'';
 if(kind==='beans'&&name==="Dean's Beans")kind='coffee';
 if(!kind&&(!name||retail))return null;
 // Never combine dollar figures, nutrition facts or portions into package size.
 const price=readShelfPrice(panels.map(s=>s.text));
 const claim=/\b(?:not organic|non organic|no organic)\b/.test(title)?'':
  /\bmade with organic\b/.test(title)?'Made with organic ingredients':/\borganic\b/.test(title)?'Organic wording':'';
 const farm=/\bfarm raised\b/.test(title)&&!/\b(?:not|non) farm raised\b/.test(title);
 return {name,owner:key(owner)===key(name)?'':owner,source,slug,maker,kind,claim,farm,price,
  retail,distributor:isDistributor&&!retail,printedProducer:!!producers.length,header,
  priceSeen:panels.some(p=>priceCue(p.text))};
}

export function foodSignal(r,adding,before){
 const info=foodIdentity(r);
 const price=before&&priceCue(r.text)?
  readShelfPrice([...(before.sides||[before]).map(s=>s.text),r.text]):info?.price||readShelfPrice([r.text]);
 if(info?.conflict)return '';
 if(adding&&priceCue(r.text)&&!price)return !before&&/^\s*\$\s*\d{1,3}\.\d{2}\s*$/.test(r.text)?r.text.trim():'';
 if(r.mark&&!info)return 'logo '+r.mark;
 if(info||price&&adding)return JSON.stringify([info?.name,info?.kind,price?.label,info?.claim,info?.farm,info?.distributor,info?.printedProducer]);
 if(adding&&(producer.test(r.text)||role.test(r.text)))return r.text.trim();
 if(r.panel||/\bnutrition facts\b/i.test(r.text))return r.text.trim().toLowerCase().replace(/\s+/g,' ');
 return '';
}
