import React, {useId} from 'react';

// A short, manually curated set of starting points. No seller pays for placement.
// Product and disclosure pages checked December 26, 2026. No stock or price feed.
const goodwear = 'https://www.goodwear.com/pages/about-us';
const king = 'https://lcking.com/pages/about-us';
const outside={
  'Goodwear':['Industry interview · US factories, 2025','https://www.americanmanufacturing.org/blog/the-timeless-style-of-a-classic-american-made-shirt/'],
  'Equal Exchange':['Cooperative profile · ownership, 2020','https://us.coop/blog/at-equal-exchange-democratizing-the-food-system-is-a-job-for-worker-owners-farmers-and-consumers/'],
  'L.C. King':['Industry directory · factory location','https://www.madeintn.org/index.php/lc-king-manufacturing'],
};
const catalog = [
  {
    match:/\b(jackets?|coats?|shackets?|outerwear)\b/, tags:['black','varsity','leather','wool','bomber'],
    maker:'Dehen 1920', name:'Black varsity jacket',
    detail:'Dehen lists a wool body, leather sleeves and production in Portland, Oregon.',
    product:'https://dehen1920.com/collections/always-bet-on-black/products/varsity-jacket-black',
    proof:'https://dehen1920.com/pages/1920-1940',
  },
  {
    match:/\b(jackets?|coats?|shackets?|outerwear)\b/, tags:['indigo','denim','blue','workwear','chore','cotton'],
    maker:'L.C. King', name:'Indigo denim chore coat',
    detail:'The King family describes four generations of production in Bristol, Tennessee. Some sizes may be sold out.',
    product:'https://lcking.com/products/lc-king-rigid-denim-core-chore-coat',proof:king,
  },
  {
    match:/\b(jeans?|denim pants)\b/, tags:['indigo','denim','straight','blue','cotton'],
    maker:'L.C. King', name:'Washed straight-leg jeans',
    detail:'The family business names a Georgia mill for the cotton denim. Check current availability.',
    product:'https://lcking.com/products/new-washed-denim-5-pocket-jean',proof:king,
  },
  {
    match:/\b(t[ -]?shirts?|tees?|shirts?)\b/, tags:['cotton','organic','natural','unbleached'],
    maker:'SOS from Texas', name:'Natural cotton crew tee',
    detail:'The maker says it grows the cotton on its own certified organic farms.',
    product:'https://sosfromtexas.com/products/adult-short-sleeve-organic-cotton-crew-neck',
    proof:'https://sosfromtexas.com/pages/about-us',
  },
  {
    match:/\b(t[ -]?shirts?|tees?|shirts?)\b/, tags:['heavyweight','cotton','relaxed','classic'],
    maker:'Goodwear', name:'Heavyweight crew tee',
    detail:'Goodwear describes a relaxed fit and US manufacturing.',
    product:'https://www.goodwear.com/products/classic-fit-heavyweight-short-sleeve-tee-made-in-usa',proof:goodwear,
  },
  {
    match:/\b(hoodies?|hoody|hooded|sweatshirts?|pullovers?)\b/, tags:['hoodie','hooded','cotton','pullover','fleece','oversized'],
    maker:'Goodwear', name:'Cotton fleece hoodie',
    detail:'Goodwear describes a roomy pullover made in the US.',
    product:'https://www.goodwear.com/products/cotton-fleece-pullover-hoodie-made-in-usa',proof:goodwear,
  },
  {
    match:/\b(sneakers?|trainers?|shoes?|footwear)\b/, tags:['high','top','court','black','ivory','men','leather'],
    maker:'Opie Way', name:'James Court high-top sneakers',
    detail:'Opie Way describes cutting and sewing its shoes in the US. Check preorder availability.',
    product:'https://opieway.com/collections/footwear/products/copy-of-mens-james-court-sneaker-hi-ivory-and-black-1',
    proof:'https://opieway.com/pages/about-us',
  },
  {
    match:/\bdress(?:es)?\b/, tags:['linen','black','midi','summer'],
    maker:'MagicLinen', name:'NIDA black linen dress',
    detail:'The label describes production in a family-run studio in Vilnius, Lithuania.',
    product:'https://magiclinen.com/products/breezy-linen-dress-nida-in-black',
    proof:'https://magiclinen.com/pages/faq',
  },
  {
    match:/\b(coffee|espresso|french roast)\b/, tags:['french','roast','coffee','organic'],
    maker:'Equal Exchange', name:'Organic French roast coffee',
    detail:'Equal Exchange says worker-owners have an equal vote in the business.',
    product:'https://shop.equalexchange.coop/products/organic-french-roast-coffee-8oz',
    proof:'https://www.info.equalexchange.coop/articles/a-worker-owned-cooperative',
  },
];

function words(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}

function suggestions(terms,brand){
  const text=words(terms);
  if(/\b(mugs?|cups?|makers?|machines?|grinders?|tumblers?|tables?|socks?|laces?|rack|patterns?|posters?|stickers?|pins?|charms?|bags?|cases?|shoe polish|dolls?|patches?|accessories|dress shirts?|dress pants)\b/.test(text))return [];
  const block=words(brand).replaceAll(' ','');
  const parts=new Set(text.split(' '));
  return catalog.filter(p=>p.match.test(text) && !block.includes(words(p.maker).replaceAll(' ','')))
    .filter(p=>!(/\b(vegan|leather free|no leather)\b/.test(text) && p.tags.includes('leather')))
    .map(p=>({...p,hits:p.tags.filter(t=>parts.has(t))}))
    .sort((a,b)=>b.hits.length-a.hits.length)
    .slice(0,2);
}

const linkAttrs={target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'};
const styles=`
.easwap{font:14px/1.48 system-ui,sans-serif;color:#f0ebdf;text-align:left;min-width:0;overflow-wrap:anywhere;padding:18px 0 4px}
.easwap *{box-sizing:border-box}
.easwap h3{font:normal 24px/1.25 Georgia,serif;color:#fff3d6;margin:0 0 10px}
.easwap p,.easwap label,.easwap small{color:#c6c4bc;font:14px/1.44 system-ui,sans-serif;margin:7px 0}
.easwap label{display:block;font-weight:600}
.easwap input[type=search]{width:100%;min-width:0;display:block;padding:11px 12px;min-height:45px;font:16px system-ui,sans-serif;background:#1b1a18!important;color:#f9f3e6!important;border:1px solid #625a4c!important;border-radius:7px!important}
.easwap .eaex,.easwap .easites,.easwap .ealinks{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-top:8px}
.easwap .eaex button,.easwap .easites a,.easwap .ealinks a{background:#211f1a;color:#ffd182;border:1px solid #534733;text-decoration:none;border-radius:7px;padding:9px 11px;min-height:42px;font:540 14px/1.4 system-ui,sans-serif;display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer}
.easwap .eaex button{color:#e4e1d9;background:transparent;border-color:#44413c}
.easwap .easites a:hover,.easwap .ealinks a:hover,.easwap .eaex button:hover{border-color:#f3b859}
.easwap :focus-visible{outline:2px solid #f3b859!important;outline-offset:3px}
.easwap .eamaker{padding:13px 0 8px;margin:10px 0 0;border-top:1px solid #3a3834}
.easwap .eamaker strong{display:block;color:#fff0d2;font:600 16px/1.4 system-ui,sans-serif}
.easwap .eamaker .ealinks a:last-child{background:none;border:0;text-decoration:underline;text-underline-offset:4px}
.easwap .eafine{font-size:13px;color:#bdb8ad}
.easwap h4{font:600 14px system-ui,sans-serif;letter-spacing:.02em;margin:18px 0 4px}
`;

export default function ScanAlternatives({item='',onChange,brand,profile}){
  const uid=useId();
  const query=String(item||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
  const ready=query.length>=2 && /[\p{L}\p{N}]/u.test(query);
  const ideas=/starbucks|dunkin|coffee/i.test(brand||'')?['Coffee','French roast coffee','Ceramic cup','Reusable mug']:
    /nike|adidas|puma|under armour|lululemon/i.test(brand||'')?['Sneakers','Cotton tee','Black hoodie','Sweatshirt']:
    /target|walmart/i.test(brand||'')?['Canvas tote bag','Denim jacket','Cotton tee','Coffee']:
    ['Denim jacket','Cotton tee','Black hoodie','Coffee'];
  const makers=ready?suggestions(query,brand||profile?.brand_name):[];
  // URLSearchParams keeps user-entered text inside the intended query parameter.
  const find=(base,q,key='q')=>base+'?'+new URLSearchParams({[key]:q}).toString();
  const search='https://www.google.com/search';
  const sites=ready?[
    ['Etsy',find('https://www.etsy.com/search',query)],
    ['Pinterest ideas',find('https://www.pinterest.com/search/pins/',query)],
    ['Big Cartel via Google',find(search,'site:bigcartel.com '+query)],
    ['Maker shops via Google',find(search,query+' "made by" "shop" -site:amazon.com -site:etsy.com')],
    ['Shopify via Google',find(search,query+' "powered by Shopify"')],
    ['Secondhand on eBay',find('https://www.ebay.com/sch/i.html','preowned '+query,'_nkw')],
  ]:[];
  return <section className="easwap" aria-labelledby={uid+'heading'}>
    <style>{styles}</style>
    <h3 id={uid+'heading'}>Find alternatives</h3>
    <label htmlFor={uid}>Describe the item, cut, color or material</label>
    <input type="search" id={uid} autoComplete="off" value={item||''} maxLength={120}
      placeholder="e.g. black varsity jacket" onChange={e=>onChange(e.target.value)} />
    {!ready && <div className="eaex">{ideas.map(t=>
      <button type="button" key={t} onClick={()=>onChange(t)}>{t}</button>)}</div>}
    {ready && <>
      <h4 aria-live="polite">{makers.length?'Maker examples by category':'No direct maker match in this collection'}</h4>
      {!!makers.length && <p className="eafine">Matched by words. Sellers describe their own practices. Interviews and directories add context. They do not verify pay or working conditions.</p>}
      {makers.map(m=><div key={m.product} className="eamaker">
        <strong>{m.maker} · {m.name}</strong>
        <p>{m.detail}</p>
        {m.hits.length>0&&<small>Shared details · {m.hits.join(', ')}</small>}
        <div className="ealinks">
          <a href={m.product} {...linkAttrs}>View product ↗</a>
          <a href={m.proof} {...linkAttrs}>Maker disclosure ↗</a>
          {outside[m.maker]&&<a href={outside[m.maker][1]} {...linkAttrs}>{outside[m.maker][0]} ↗</a>}
        </div>
      </div>)}
      <h4>Search other shops and ideas</h4>
      <p className="eafine">Opening a search sends the terms above to that site. These links never include your photo. Sellers have no ethical rating here.</p>
      <div className="easites">{sites.map(([name,href])=><a href={href} key={name} {...linkAttrs}>{name} ↗</a>)}</div>
    </>}
  </section>;
}

