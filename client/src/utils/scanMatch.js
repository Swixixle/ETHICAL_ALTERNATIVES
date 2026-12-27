// Local, text-only suggestions. The match level describes the wording, not brand ownership.
const norm = s => String(s ?? '').normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f'’]/g, '').replace(/[&+]/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const compact = s => s.replaceAll(' ', '');
const suffix = / (?:incorporated|inc|corp|corporation|company|co|llc|ltd|limited|plc|sa|s a|ag|group)$/;
const ambiguous = new Set(('apple target gap shell ford mars amazon nest sky ring arrow man ram seat surface threads blue meta windows channel president kind weekday visible '+
  'theory pilot premier united family crest dawn pixel tide chrome top bounty labor warrior joe dove mobile health '+
  'teams scotch performance olive green lay lays chipotle power cafe water human technology audible '+
  'food market goods home natural plus limited store starry snap milk diet fresh light next life stripes '+
  'aspirin subway spectrum vale goodwill purpose official federal community services nationwide').split(' '));
const reject = /(?:\bsold\b|divest|former|acquir|closed|discontinu|franchise system|owned brands|various|unavailable|\bnone\b|\bunknown\b|\bprivate\b|\bindependent\b|no parent|^n a$)/;
const variants = {
  amazon: ['Amazon Basics','Amazon Prime'], target: ['Target Store'],
  'coca-cola': ['CocaCola', 'Coke'], 'h-and-m': ['H & M'], '7-eleven':['7Eleven'],
  'ben-jerrys': ['Ben & Jerry’s'], 'procter-and-gamble': ['P&G'],
  'johnson-and-johnson': ['J&J'], 'mcdonalds':['McDonalds']
};

function index(profiles) {
  const indexed = [];
  for (const p of profiles) {
    if (!p || !p.slug || !p.name) continue;
    const already = new Set();
    const add = (raw, type) => {
      if (typeof raw !== 'string' || !raw || raw.length > 100) return;
      const original = norm(raw);
      if (!original || reject.test(original)) return;
      const stripped = original.replace(/^the /, '').replace(suffix, '');
      for (const key of new Set([original, stripped])) {
        const dense = compact(key);
        if (already.has(key) || dense.length < 2 || !/[a-z]/.test(dense)) continue;
        already.add(key);
        indexed.push({p,key,dense,type,raw,ambiguous: ambiguous.has(key) || dense.length<=3});
      }
    };
    add(p.name,'name');
    add(p.slug.replaceAll('-',' '),'name');
    for (const alt of Object.hasOwn(variants,p.slug) ? variants[p.slug] : []) add(alt,'variant');
    for (const alt of Array.isArray(p.aliases) ? p.aliases : []) add(alt,'alias');
    // An archive parent is useful for intentional searches, never as ownership proof.
    if (typeof p.parent==='string' && !reject.test(norm(p.parent)))
      add(p.parent.split(/[;(]/)[0].trim(),'parent');
  }
  return indexed;
}

const byList = new WeakMap();
const ocrFold = s => s.replace(/0/g,'o').replace(/[1il]/g,'l').replace(/5/g,'s').replace(/8/g,'b');
function oneTypo(a,b) {
  if(Math.abs(a.length - b.length)>1 || a[0]!==b[0]) return false;
  let i=0,j=0,edits=0;
  while(i<a.length && j<b.length) {
    if(a[i]===b[j]){i++;j++;continue}
    if(++edits>1)return false;
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return edits+a.length-i+b.length-j===1;
}

export function findBrands(profiles,text,manual=false){
  if(!Array.isArray(profiles) || typeof text!=='string') return [];
  const raw=text.slice(0,1600), q=norm(raw), flat=compact(q);
  if(flat.length<2 || !/[a-z]/.test(flat))return [];
  const lines=new Set(raw.split(/[\r\n]+/).map(norm).filter(Boolean));
  const words=new Set(q.split(' '));
  const chunks=[...words].filter(w=>w.length>=4 && w.length<=36);
  if(flat.length<=36)chunks.push(flat);
  const folded=new Set(chunks.map(ocrFold));
  let entries=byList.get(profiles);
  if(!entries){entries=index(profiles);byList.set(profiles,entries)}
  const hits=new Map();
  for (const e of entries) {
    const {key,dense,p,type}=e;
    const direct=type==='name';
    const same=q===key || (dense.length>=4 && flat===dense);
    const line=lines.has(key);
    const literal=(' '+q+' ').includes(' '+key+' ') || (dense.length>=5&&words.has(dense));
    let score=0, level='possible', reason='';
    if(same||line||literal) {
      if(!manual&&type==='parent')continue;
      if(!manual&&e.ambiguous&&!same&&!line)continue;
      if(!manual&&!direct&&e.ambiguous)continue;
      if(type==='parent') {
        score=27;reason='Parent field in this archived record';
      } else if(type==='alias'){
        score=same?75:65;reason='Archive lists '+e.raw+' · check the relationship';
      } else if(type==='variant'){
        score=same?83:73;level='likely';reason='Name variant · '+e.raw;
      } else if(e.ambiguous){
        score=same?85:74;reason='Short or ambiguous name · confirm the brand';
      } else {
        score=same?100:line?94:88;level=same?'exact':'likely';
        reason=same?'Matches the archived name':'Name found in the selected text';
      }
    } else if(manual&&flat.length>=3&&dense.startsWith(flat)&&type!=='parent'){
      score=direct?57:46;reason=direct?'Partial name':'Partial archive alias · '+e.raw;
    } else if(direct&&!e.ambiguous&&dense.length>=4&&folded.has(ocrFold(dense))){
      score=61;reason='Possible reading error · check spelling';
    } else if(direct&&!e.ambiguous&&dense.length>=7&&flat.length>=6&&flat.length<=32&&oneTypo(flat,dense)){
      score=35;reason='Similar spelling only';
    }
    if(!score)continue;
    score+=Math.min(dense.length,30)/100;
    if((hits.get(p.slug)?.score||0)<score)hits.set(p.slug,{score,slug:p.slug,name:p.name,reason,level});
  }
  let ranked=[...hits.values()].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'en'));
  if(!manual&&ranked.some(x=>x.score>=65))ranked=ranked.filter(x=>x.score>=65);
  const directMatches=ranked.filter(x=>x.level!=='possible').length;
  return ranked.slice(0,6).map(({score,...x})=>directMatches>1&&x.level!=='possible'
    ? {...x,level:'possible',reason:'Several brands found · check the selected area'} : x);
}

// Strict public vocabulary only. Never place arbitrary OCR text in shopping links.
const itemTypes = [
  ['t-shirt', /\b(?:t ?shirts?|tees?)\b/], ['sweatshirt',/\bsweatshirts?\b/],
  ['jacket',/\bjackets?\b/], ['coat',/\bcoats?\b/], ['hoodie',/\bhoodies?\b/],
  ['skirt',/\bskirts?\b/], ['sweater',/\bsweaters?\b/], ['cardigan',/\bcardigans?\b/], ['dress',/\bdress(?:es)?\b/],
  ['jeans',/\bjeans\b/],['pants',/\b(?:pants|trousers)\b/],['shorts',/\bshorts\b/],
  ['leggings',/\bleggings\b/],['socks',/\bsocks\b/],['sneakers',/\bsneakers?\b/],
  ['boots',/\bboots?\b/],['shoes',/\bshoes?\b/],['cap',/\bcaps?\b/],['hat',/\bhats?\b/],
  ['backpack',/\bbackpacks?\b/],['bag',/\bbags?\b/],['mug',/\bmugs?\b/],
  ['cup',/\bcups?\b/],['water bottle',/\bwater bottles?\b/],
  ['coffee',/\bcoffee\b(?! (?:mug|cup|maker|table|bag))/],['tea',/\btea\b(?! (?:mug|cup|bag))/],
  ['almonds',/\balmonds\b/],['cashews',/\bcashews\b/],['dried mango',/\bdried mango(?:es)?\b/],
  ['chai tea',/\bchai\b(?! tea\b)/],['all purpose cleaner',/\b(?:all purpose|multi ?purpose) cleaner\b/],
  ['laundry booster',/\b(?:oxygen brightener|laundry booster)\b/],
  ['stain remover',/\b(?:stain remover|stain stick)\b/],['cleaning scrub',/\b(?:cleaning scrub|scrub powder)\b/],
  ['cola',/\bcola\b/],['tortilla chips',/\b(?:tortilla|corn) chips?\b/],
  ['chocolate',/\bchocolate\b/],['soap',/\bsoap\b/],['shampoo',/\bshampoo\b/],
  ['detergent',/\bdetergent\b/], ['candle',/\bcandles?\b/]
];
export function suggestedItem(text){
  if(typeof text!=='string'||text.length>280)return '';
  const q=norm(text);
  const types=itemTypes.filter(([,rule])=>rule.test(q)).map(([name])=>name);
  if(/\bshirts?\b/.test(q)&&!types.includes('t-shirt'))types.push('shirt');
  if(types.length!==1)return '';
  // Preserve category distinctions without passing arbitrary label text to shops.
  if(types[0]==='soap'&&/\bdish(?:washing)? soap\b/.test(q))types[0]='dish soap';
  if(types[0]==='detergent'&&/\b(?:dish|dishwashing|dishwasher)\b/.test(q))return '';
  if(types[0]==='detergent'&&/\blaundry\b/.test(q))types[0]='laundry detergent';
  if(types[0]==='chocolate'){
    if(/\b(white|cookies?|chips?|syrup|ice cream|powder|hot|spreads?|cakes?|protein|milkshake)\b/.test(q))return '';
    if(/\bmilk chocolate\b/.test(q))types[0]='milk chocolate';
    else if(/\bdark chocolate\b/.test(q))types[0]='dark chocolate';
  }
  if(types[0]==='tea'&&/\b(green|iced|herbal|decaf|bottled|oil|matcha)\b/.test(q))return '';
  if(types[0]==='shampoo'&&/\b(dog|pet|dry)\b/.test(q))return '';
  if(types[0]==='tea'&&/\bchai\b/.test(q))types[0]='chai tea';
  if(types[0]==='coffee'&&/\bethiopian\b/.test(q))types[0]='Ethiopian coffee';
  if(types[0]==='soap'&&/\b(?:foaming hand soap|hand soap refill)\b/.test(q))types[0]='foaming hand soap refill';
  if(types[0]==='tortilla chips'&&/\b(?:vegan|dairy free|no dairy|no milk|without milk|plain|unflavored)\b/.test(q))return '';
  if(['almonds','cashews'].includes(types[0])&&/\b(milk|butter|flour|oil|roasted|salted|sliced|extract|bars?)\b/.test(q))return '';
  if(/\b(?:disinfectant|sanitizer|antibacterial)\b/.test(q))return '';
  const mods=[];
  if(/\b(vegan|no leather|leather free)\b/.test(q)&&['sneakers','shoes','boots','coat','jacket'].includes(types[0]))mods.push('vegan');
  if(types[0]==='coffee'){
    if(/\b(decaf|instant|pods?|capsules?|syrup|ice cream|grinder|filters?)\b/.test(q))return '';
    if(/\bfrench roast\b/.test(q))mods.push('french roast');
    else if(/\blight roast\b/.test(q))mods.push('light roast');
  }
  for(const vocabulary of ['black white blue navy gray grey brown tan green red yellow orange pink cream purple beige olive charcoal burgundy','striped plaid floral solid graphic oversized cropped fitted vintage running athletic hooded quilted canvas','wool cotton linen silk denim leather fleece recycled ceramic stainless organic']){
    const found=vocabulary.split(' ').filter(x=>(' '+q+' ').includes(' '+x+' '));
    if(found.length>1)return '';
    if(found.length)mods.push(found[0]);
  }
  return [...mods,types[0]].join(' ');
}
