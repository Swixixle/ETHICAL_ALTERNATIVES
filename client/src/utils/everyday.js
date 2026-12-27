// Checked 2026-12-27. Links are plain product pages. A supplier statement,
// company directory entry and product specification answer different questions.
const coOp={
  maker:'Equal Exchange',focus:['ownership','workers'],
  proof:'https://www.info.equalexchange.coop/articles/a-worker-owned-cooperative',
  source:['Cooperative profile · ownership, 2020','https://us.coop/blog/at-equal-exchange-democratizing-the-food-system-is-a-job-for-worker-owners-farmers-and-consumers/']
};
const meliora={
  maker:'Meliora Cleaning Products',focus:['production','materials'],
  proof:'https://meliorameansbetter.com/pages/about-us',
  source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/meliora-cleaning-products/']
};
export const everyday=[
  {
    ...coOp,match:/\bchocolate\b/,tags:['dark','chocolate','organic','bar','71'],
    name:'Organic Very Dark Chocolate · 71% cacao',
    detail:'The worker cooperative lists organic cacao from the Dominican Republic and Peru. This is a dark bar without a filling.',
    product:'https://shop.equalexchange.coop/collections/chocolate/products/organic-very-dark-chocolate-71-cacao'
  },
  {
    ...coOp,match:/\bchocolate\b/,tags:['milk','chocolate','organic','bar','43'],
    name:'Organic Milk Chocolate · 43% cacao',
    detail:'Equal Exchange describes its worker ownership and identifies the cacao origins for this milk chocolate bar.',
    product:'https://shop.equalexchange.coop/collections/chocolate/products/organic-milk-chocolate-43-cacao'
  },
  {
    ...coOp,match:/\btea\b/,tags:['organic','black','tea','english','breakfast'],
    name:'Organic English Breakfast tea',
    detail:'A black tea from a worker-owned cooperative. It comes as tea to brew at home.',
    product:'https://shop.equalexchange.coop/collections/tea/products/organic-english-breakfast-tea'
  },
  {
    maker:'Dr. Bronner’s',name:'Unscented Pure-Castile Bar Soap',
    match:/\bsoap\b/,tags:['unscented','castile','bar','soap','organic'],
    detail:'The maker lists organic oils for this unscented bar. Fair for Life describes the company’s role in fair trade sourcing.',
    product:'https://www.drbronner.com/products/baby-unscented-pure-castile-bar-soap',
    proof:'https://www.drbronner.com/blogs/our-customers/product-certifications/',
    source:['Fair for Life · partner profile','https://www.fairforlife.org/en/partenaire/dr-bronners-magic-soaps-2/'],
    focus:['materials','workers']
  },
  {
    ...meliora,match:/\b(?:laundry|detergent)\b/,tags:['laundry','detergent','powder','unscented'],
    name:'Laundry powder detergent',
    detail:'Meliora lists a plastic-free package and an unscented option. This is a powder, so check the dosing instructions if you usually use pods or liquid.',
    product:'https://meliorameansbetter.com/products/laundry-powder-detergent'
  },
  {
    ...meliora,match:/\bdish(?:washing)? soap\b/,tags:['dish','bar','soap'],
    name:'Dish soap bar',
    detail:'A boxed solid bar for washing dishes by hand. The maker describes the packaging as plastic-free.',
    product:'https://meliorameansbetter.com/products/dish-soap-bar-boxed'
  },
  {
    match:/\b(?:tortilla|corn) chips?\b/,tags:['organic','corn','tortilla','chips'],
    maker:'Mi Rancho',name:'7th Street Original corn tortilla chips',
    detail:'Mi Rancho describes itself as family-owned. Its organic corn chips are plain, so expect a flavor difference from seasoned nacho chips.',
    product:'https://shop.mirancho.com/products/7th-street-original-corn-tortilla-chips',
    proof:'https://www.mirancho.com/our-story/',focus:['ownership','materials']
  },
  {
    match:/\bcola\b/,tags:['cola','soda'],
    maker:'OLIPOP',name:'Vintage Cola',
    detail:'A cola with a different formula. Compare the ingredients. B Lab lists the company, and the maker describes its sustainability efforts.',
    product:'https://drinkolipop.com/products/vintage-cola-6g-fiber-prebiotic-soda',
    proof:'https://drinkolipop.com/pages/sustainability',
    source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/olipop/'],focus:['production']
  },
  {
    match:/\bshampoo\b/,tags:['shampoo','bar','clarifying'],
    maker:'Ethique',name:'Clarifying shampoo bar',
    detail:'Ethique describes a solid, plastic-free format. A clarifying bar may differ from a moisturizing shampoo.',
    product:'https://ethique.com/products/clarifying-shampoo-bar',
    proof:'https://ethique.com/pages/faq-product',focus:['materials']
  }
];

export function suitableProduct(text,p){
  if(!everyday.some(e=>e.product===p.product))return true;
  if(p.tags.includes('chocolate')){
    if(/\b(cookies?|chips?|syrup|ice cream|powder|cakes?|hot|milkshake|spreads?|white|protein)\b/.test(text))return false;
    if(p.tags.includes('milk')&&/\b(dark|vegan|dairy free|without milk|no milk)\b/.test(text))return false;
    if(p.tags.includes('dark')&&/\bmilk chocolate\b/.test(text))return false;
  }
  if(p.tags.includes('tea')&&/\b(chai|green|iced|herbal|decaf|bottled|oil|matcha)\b/.test(text))return false;
  if(p.tags.includes('soap')&&!p.tags.includes('dish')&&/\b(dish|dishwashing|laundry|car|foaming|refill|stain)\b/.test(text))return false;
  if(p.tags.includes('laundry')&&/\b(dish|dishwashing|dishwasher|soap|basket|booster|brightener)\b/.test(text))return false;
  if(p.tags.includes('shampoo')&&/\b(dog|pet|dry)\b/.test(text))return false;
  return !/\b(dishwasher|dispenser|refill pump|soap dish|holder|scented candle|costume|t shirt|merch|gummies)\b/.test(text);
}
