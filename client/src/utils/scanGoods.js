// Checked December 26, 2026. Company directory links describe firms, not individual products.
// The shopper can compare the product listing with the maker's explanation and outside source.
const tote=/^(?!.*\b(?:coffee|tea|sleeping|trash|garbage|diaper|duffel|leather|cooler|lunch|sandwich|makeup|ziplock|zipper)\b)(?:bags?$|.*\b(?:totes?|(?:canvas|shoulder|cotton|shopping|grocery|market|reusable|book) bags?)\b)/;
const cotton='https://terrathread.com/pages/fairtrade-organic-cotton';
const cottonSource=['Fairtrade America · bag materials, 2023','https://www.fairtradeamerica.org/news-insights/start-the-school-year-with-fairtrade/'];
const steel='https://www.kleankanteen.com/pages/recycled-steel';
const steelSource=['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/klean-kanteen/'];
export const goods=[
  {
    match:tote,tags:['organic','cotton','canvas','tote','shopping','grocery','17l'],
    maker:'Terra Thread',name:'Avani canvas tote',
    detail:'Terra Thread lists about 17 liters of space. Fairtrade America describes the brand’s use of organic Fairtrade cotton in its bags.',
    product:'https://terrathread.com/products/organic-cotton-canvas-tote-bag',
    proof:cotton,source:cottonSource,focus:['materials'],
  },
  {
    match:tote,tags:['recycled','cotton','canvas','pocket','tote','shoulder','grocery','shopping'],
    maker:'ECOBAGS',name:'Recycled canvas tote with inside pocket',
    detail:'ECOBAGS lists unbleached recycled cotton canvas and says the bag is made in India. Its materials page describes reclaiming cotton scraps from production.',
    product:'https://www.ecobags.com/products/recycled-cotton-tote-with-pocket',
    proof:'https://www.ecobags.com/pages/materials',
    source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/eco-bags-products/'],
    focus:['materials','production'],
  },
  {
    match:/\b(?:backpacks?|back packs?|schoolbags?|school bags?|daypacks?|rucksacks?)\b/,
    tags:['organic','cotton','canvas','laptop','school','backpack'],
    maker:'Terra Thread',name:'Earth laptop backpack',
    detail:'Terra Thread lists organic cotton canvas and a compartment for 13–15 inch laptops. Fairtrade America discusses cotton sourcing for the brand’s bags.',
    product:'https://terrathread.com/products/sustainable-backpacks',
    proof:cotton,source:cottonSource,focus:['materials'],
  },
  {
    match:/^(?!.*\b(?:soda|wine|beer|perfume|spray|plastic|glass|baby|shampoo|soap|hot water|insulated|thermos|caps?|lids?|brush|holder|sleeve|cleaner)\b).*\bbottles?\b/,
    tags:['reusable','water','steel','stainless','metal','recycled','sport','straw','27oz'],
    maker:'Klean Kanteen',name:'Classic 27 oz water bottle',
    detail:'Klean Kanteen lists a sport cap and 90% post-consumer recycled content in the stainless steel. The percentage applies to the steel alone.',
    product:'https://www.kleankanteen.com/products/water-bottle-classic-27-oz',
    proof:steel,source:steelSource,focus:['materials'],
  },
  {
    match:/^(?!.*\b(?:ceramic|porcelain|stoneware|paper|glass|plastic|measuring|disposable|sleeve|holder|rack|warmer|replacement|sippy|saucer)\b).*\b(?:mugs?|cups?)\b/,
    tags:['coffee','cup','travel','mug','stainless','steel','insulated','reusable','recycled','12oz','handle'],
    maker:'Klean Kanteen',name:'Rise 12 oz insulated mug',
    detail:'The maker describes a handled mug with a splash-resistant lid. It lists 90% post-consumer recycled content in the stainless steel.',
    product:'https://www.kleankanteen.com/products/12oz-rise-insulated-coffee-mug',
    proof:steel,source:steelSource,focus:['materials'],
  },
  {
    match:/^(?!.*\b(?:glass|plastic|porcelain|ceramic|replacement|holder|rock|compost)\b).*\btumblers?\b/,
    tags:['insulated','travel','reusable','steel','stainless','recycled','16oz'],
    maker:'Klean Kanteen',name:'Rise 16 oz insulated tumbler',
    detail:'The maker reports 90% post-consumer recycled content for the stainless steel. The figure does not cover the lid.',
    product:'https://www.kleankanteen.com/products/16-oz-rise-insulated-tumbler-cup',
    proof:steel,source:steelSource,focus:['materials'],
  },
  {
    match:/^(?!.*\b(?:travel|insulated|steel|metal|plastic|paper|measuring|glass|disposable|sleeve|holder|rack|warmer|replacement|sippy|saucer)\b).*\b(?:mugs?|cups?)\b/,
    tags:['coffee','ceramic','mug','cup','stack','stackable','glazed','blue','white'],
    maker:'Heath Ceramics',name:'Stack Mug',
    detail:'Heath identifies Sausalito, California, as the home of its dinnerware factory. The mug comes in several glazes.',
    product:'https://www.heathceramics.com/products/stack-mug-1',
    proof:'https://www.heathceramics.com/pages/about',
    source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/heath-ceramics-ltd/'],
    focus:['production'],
  },
  {
    match:/^(?!.*\b(?:cups?|mugs?|tumblers?|bottles?|bags?|makers?|machines?|grinders?|filters?|pots?|tables?|pods?|capsules?|kettles?|syrup|creamer|ice cream|dark|decaf|instant|french roast)\b).*\b(?:coffee|espresso)\b/,
    tags:['light','peru','peruvian','roast','ground','whole','bean','coffee','espresso'],
    maker:"Dean's Beans",name:'Peruvian light roast',
    detail:'The Massachusetts Small Business Development Center documents the roaster’s 2023 transition to a worker-owned cooperative. The profile covers roaster ownership. Farm wages remain unverified.',
    product:'https://deansbeans.com/products/peruvian',
    proof:'https://deansbeans.com/pages/learn-about-cooperatives',
    source:['Massachusetts SBDC · ownership transition','https://www.msbdc.org/wmass/deans_beans.html'],
    focus:['workers','ownership'],
  },
  {
    match:/^(?!.*\b(?:bottles?|lids?|shower|swim|knit|winter|wool|bucket|straw|cowboy|sun|beanie|graduation|hub|hard|replacement)\b).*\b(?:hats?|caps?|snapbacks?)\b/,
    tags:['trucker','mesh','hat','cap','snapback','organic','cotton','recycled','polyester','adjustable'],
    maker:'Patagonia',name:'P-6 Logo Trucker Hat',
    detail:'Patagonia lists a brim made from recycled fishing nets and a Fair Trade Certified factory. It describes how factory workers decide what to do with the premium.',
    product:'https://www.patagonia.com/product/p-6-logo-trucker-hat/38289.html',
    proof:'https://www.patagonia.com/our-footprint/fair-trade.html',
    source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/patagonia-inc/'],
    focus:['workers','materials','production'],
  },
];
