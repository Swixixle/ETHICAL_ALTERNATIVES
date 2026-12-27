import {reviewedProducts} from './reviewedProducts.js';
import {publishedIndex,candidate} from './productLedger.js';
import {everyday,suitableProduct} from './everyday.js';
import {clothing} from './scanClothing.js';
import {goods} from './scanGoods.js';

// Reviewed 2026-12-26. Keep shop links separate from company-level evidence.
const goodwear = 'https://www.goodwear.com/pages/about-us';
const king = 'https://lcking.com/pages/about-us';
const outside={
  'Goodwear':['Industry interview · US factories, 2025','https://www.americanmanufacturing.org/blog/the-timeless-style-of-a-classic-american-made-shirt/'],
  'Equal Exchange':['Cooperative profile · ownership, 2020','https://us.coop/blog/at-equal-exchange-democratizing-the-food-system-is-a-job-for-worker-owners-farmers-and-consumers/'],
  'L.C. King':['Industry directory · factory location','https://www.madeintn.org/index.php/lc-king-manufacturing'],
};
const earlier = [
  {
    match:/\b(jackets?|coats?|shackets?|outerwear)\b/, tags:['black','varsity','leather','wool','bomber'],
    focus:["production","materials"], maker:'Dehen 1920', name:'Black varsity jacket',
    detail:'Dehen lists a wool body, leather sleeves and production in Portland, Oregon.',
    product:'https://dehen1920.com/collections/always-bet-on-black/products/varsity-jacket-black',
    proof:'https://dehen1920.com/pages/1920-1940',
  },
  {
    match:/\b(jackets?|coats?|shackets?|outerwear)\b/, tags:['indigo','denim','blue','workwear','chore','cotton'],
    focus:["ownership","production"], maker:'L.C. King', name:'Indigo denim chore coat',
    detail:'The King family describes four generations of production in Bristol, Tennessee. Some sizes may be sold out.',
    product:'https://lcking.com/products/lc-king-rigid-denim-core-chore-coat',proof:king,
  },
  {
    match:/\b(jeans?|denim pants)\b/, tags:['indigo','denim','straight','blue','cotton'],
    focus:["ownership","production"], maker:'L.C. King', name:'Washed straight-leg jeans',
    detail:'The family business names a Georgia mill for the cotton denim. Check current availability.',
    product:'https://lcking.com/products/new-washed-denim-5-pocket-jean',proof:king,
  },
  {
    match:/\b(t[ -]?shirts?|tees?|shirts?)\b/, tags:['cotton','organic','natural','unbleached'],
    focus:["materials","production"], maker:'SOS from Texas', name:'Natural cotton crew tee',
    detail:'The maker says it grows the cotton on its own certified organic farms.',
    product:'https://sosfromtexas.com/products/adult-short-sleeve-organic-cotton-crew-neck',
    proof:'https://sosfromtexas.com/pages/about-us',
  },
  {
    match:/\b(t[ -]?shirts?|tees?|shirts?)\b/, tags:['heavyweight','cotton','relaxed','classic'],
    focus:["production"], maker:'Goodwear', name:'Heavyweight crew tee',
    detail:'Goodwear describes a relaxed fit and US manufacturing.',
    product:'https://www.goodwear.com/products/classic-fit-heavyweight-short-sleeve-tee-made-in-usa',proof:goodwear,
  },
  {
    match:/\b(hoodies?|hoody|hooded|sweatshirts?|pullovers?)\b/, tags:['hoodie','hooded','cotton','pullover','fleece','oversized'],
    focus:["production"], maker:'Goodwear', name:'Cotton fleece hoodie',
    detail:'Goodwear describes a roomy pullover made in the US.',
    product:'https://www.goodwear.com/products/cotton-fleece-pullover-hoodie-made-in-usa',proof:goodwear,
  },
  {
    match:/\b(sneakers?|trainers?|shoes?|footwear)\b/, tags:['high','top','court','black','ivory','men','leather'],
    focus:["production"], maker:'Opie Way', name:'James Court high-top sneakers',
    detail:'Opie Way describes cutting and sewing its shoes in the US. Check preorder availability.',
    product:'https://opieway.com/collections/footwear/products/copy-of-mens-james-court-sneaker-hi-ivory-and-black-1',
    proof:'https://opieway.com/pages/about-us',
  },
  {
    match:/\bdress(?:es)?\b/, tags:['linen','black','midi','summer'],
    focus:["production","ownership"], maker:'MagicLinen', name:'NIDA black linen dress',
    detail:'The label describes production in a family-run studio in Vilnius, Lithuania.',
    product:'https://magiclinen.com/products/breezy-linen-dress-nida-in-black',
    proof:'https://magiclinen.com/pages/faq',
  },
  {
    match:/\b(coffee|espresso|french roast)\b/, tags:['french','roast','coffee','organic'],
    focus:["workers","ownership"], maker:'Equal Exchange', name:'Organic French roast coffee',
    detail:'Equal Exchange says worker-owners have an equal vote in the business.',
    product:'https://shop.equalexchange.coop/products/organic-french-roast-coffee-8oz',
    proof:'https://www.info.equalexchange.coop/articles/a-worker-owned-cooperative',
  },
];

function words(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}


export const catalog=publishedIndex([...clothing,...goods,...everyday,...earlier.map(m=>({...m,source:outside[m.maker]}))]).concat(publishedIndex(reviewedProducts,{additional:true}));
export const themes={materials:'Materials',workers:'Workers',ownership:'Ownership',production:'Production'};
const differentItem=/\b(makers?|machines?|grinders?|tables?|socks?|laces?|rack|patterns?|posters?|stickers?|pins?|charms?|cases?|shoe polish|dolls?|patches?|accessories|dress shirts?|dress pants|bottle sleeves?|lids?|holders?|replacement|filters?|bottle caps?|jackets? for bottles?|coffee pots?|coffee pods?|coffee capsules?|coffee syrup|coffee ice cream)\b/;
const container=/\b(mugs?|cups?|tumblers?|bags?|bottles?|backpacks?|totes?|rucksacks?)\b/;
export function suggestions(terms,brand,policy,source=brand){
  const text=words(terms);
  if(!text||differentItem.test(text))return [];
  const block=words(brand).replaceAll(' ','');
  const sameMaker=maker=>{
    const canonical=words(maker).replaceAll(' ','');
    return block.includes(canonical)||(canonical==='drbronners'&&block.includes('drbronner'))||
      (canonical==='melioracleaningproducts'&&block.includes('meliora'));
  };
  const parts=new Set(text.split(' '));
  return catalog.filter(p=>p.match.test(text) && suitableProduct(text,p) && !sameMaker(p.maker))
    .filter(p=>!container.test(text)||goods.some(g=>g.product===p.product))
    .filter(p=>!(/\b(vegan|leather free|no leather)\b/.test(text)&&p.tags.some(t=>t==='leather'||t==='wool')))
    .filter(p=>!(/\bethiopian\b/.test(text)&&!p.tags.includes('ethiopian')))
    .filter(p=>!(/\b(decaf|instant|light roast)\b/.test(text)&&p.tags.includes('french')))
    .filter(p=>!(/\bhooded\b/.test(text)&&p.tags.includes('crewneck')))
    .map(p=>candidate(p,source,policy)).filter(Boolean)
    .map(p=>({...p,hits:p.tags.filter(t=>parts.has(t))}))
    .sort((a,b)=>b.hits.length-a.hits.length||Number(b.check.stock)-Number(a.check.stock));
}

