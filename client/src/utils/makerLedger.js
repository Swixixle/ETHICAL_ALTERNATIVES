import {makerIntake} from './makerIntake.js';
// Allow only an identified maker's actual storefront. This verifies the storefront
// relationship alone. Ownership and enforcement are resolved separately by entity_id.
const directory=[
  ["known-supply","KNOWN SUPPLY",["https://knownsupply.com"]],
  ["goex-apparel","GOEX Apparel",["https://goexapparel.com"]],
  ["nudie-jeans","Nudie Jeans",["https://www.nudiejeans.com"]],
  ["veja","VEJA",["https://www.veja-store.com"]],
  ["patagonia","Patagonia",["https://www.patagonia.com"]],
  ["harvest-and-mill","Harvest & Mill",["https://harvestandmill.com"]],
  ["terra-thread","Terra Thread",["https://terrathread.com"]],
  ["ecobags","ECOBAGS",["https://www.ecobags.com"]],
  ["klean-kanteen","Klean Kanteen",["https://www.kleankanteen.com"]],
  ["heath-ceramics","Heath Ceramics",["https://www.heathceramics.com"]],
  ["deans-beans","Dean's Beans",["https://deansbeans.com"]],
  ["equal-exchange","Equal Exchange",["https://shop.equalexchange.coop"]],
  ["dr-bronners","Dr. Bronner’s",["https://www.drbronner.com"]],
  ["meliora-cleaning-products","Meliora Cleaning Products",["https://meliorameansbetter.com"]],
  ["zacks-mighty","Zack’s Mighty",["https://zacksmighty.com"]],
  ["mi-rancho","Mi Rancho",["https://shop.mirancho.com"]],
  ["olipop","OLIPOP",["https://drinkolipop.com"]],
  ["ethique","Ethique",["https://ethique.com"]],
  ["dehen-1920","Dehen 1920",["https://dehen1920.com"]],
  ["lc-king","L.C. King",["https://lcking.com"]],
  ["sos-from-texas","SOS from Texas",["https://sosfromtexas.com"]],
  ["goodwear","Goodwear",["https://www.goodwear.com"]],
  ["opie-way","Opie Way",["https://opieway.com"]],
  ["magiclinen","MagicLinen",["https://magiclinen.com"]],
  ["faherty","Faherty",["https://fahertybrand.com"]],
];
// Context, never an SKU-level labor certification. Some sources document
// employment or production only, with no evidence about wages or conditions.
const sources={
 'known-supply':['Certifications and suppliers','https://knownsupply.com/pages/certifications'],
 'goex-apparel':['Sewing and pay practices','https://goexapparel.com/pages/about'],
 'nudie-jeans':['Fair Wear · labor reviews','https://www.fairwear.org/brands/nudie-jeans/'],
 veja:['Production and workers','https://project.veja-store.com/en/single/production'],
 patagonia:['Fair Trade program','https://www.patagonia.com/our-footprint/fair-trade.html'],
 'harvest-and-mill':['Sewing and sourcing','https://harvestandmill.com/pages/usa-organic-cotton-supply-chain'],
 'terra-thread':['Fairtrade sourcing','https://terrathread.com/pages/fairtrade-organic-cotton'],
 ecobags:['Production and sourcing','https://www.ecobags.com/pages/made-to-order'],
 'klean-kanteen':['Grievance procedure','https://www.kleankanteen.com/pages/grievance-procedure'],
 'heath-ceramics':['Workplace and benefits','https://www.heathceramics.com/pages/sustainability'],
 'deans-beans':['Worker ownership','https://www.msbdc.org/wmass/deans_beans.html'],
 'equal-exchange':['Worker ownership','https://www.info.equalexchange.coop/articles/a-worker-owned-cooperative'],
 'dr-bronners':['Fair trade sourcing','https://www.fairforlife.org/en/partenaire/dr-bronners-magic-soaps-2/'],
 'meliora-cleaning-products':['Wage policy','https://meliorameansbetter.com/pages/living-wage-certified'],
 'zacks-mighty':['Partner farm standards','https://zacksmighty.com/pages/our-commitment'],
 'mi-rancho':['Employment information','https://www.mirancho.com/contact/careers/'],
 olipop:['Workplace policies','https://drinkolipop.com/pages/sustainability'],
 ethique:['Company assessment','https://ethique.com/pages/b-corp'],
 'dehen-1920':['Factory and employees','https://dehen1920.com/pages/factory'],
 'lc-king':['Factory and sewing','https://lcking.com/pages/about-us'],
 'sos-from-texas':['Growers and production','https://sosfromtexas.com/pages/about-us'],
 goodwear:['Factory interview','https://www.americanmanufacturing.org/blog/the-timeless-style-of-a-classic-american-made-shirt/'],
 'opie-way':['People and manufacturing','https://opieway.com/pages/about-us'],
 magiclinen:['Labor practices','https://magiclinen.com/pages/fair-labor'],
 faherty:['Sourcing program','https://fahertybrand.com/pages/impact']
};
const aliases={
 'goex-apparel':['GOEX'], 'meliora-cleaning-products':['Meliora'],
 'dr-bronners':['Dr Bronner'],faherty:['Faherty Brand','Faherty Brand LLC'],
 patagonia:['Patagonia Inc']
};
export const makers=directory.map(([entity_id,name,origins])=>({
 entity_id,name,origins,aliases:aliases[entity_id]||[],review_status:'verified',checked:'2026-12-27',
 labor_url:sources[entity_id][1],labor_scope:sources[entity_id][0]
}));
for(const {origin,...m} of makerIntake){
 makers.push({aliases:[],...m,origins:[origin],review_status:'verified',checked:'2026-12-27'});
}
const key=s=>String(s||'').toLowerCase().replaceAll('&','and').replace(/[^a-z0-9]/g,'');
const identities=new Map();
for(const maker of makers){
 for(const label of [maker.name,maker.entity_id,...maker.aliases]){
  const id=key(label);
  if(identities.has(id)&&identities.get(id)!==maker)throw Error('Ambiguous maker '+label);
  identities.set(id,maker);
 }
}
export const makerIdentity=name=>identities.get(key(name));

// A producer named in the merchant data can be a supplier, never an alias.
// This relationship is limited to the reviewed listings, not every size or
// facility in the brand's catalog. The brand remains the storefront identity.
const cottonMills=new Set([
 '15514360611029','9533081354453','9532164669653','9532162343125','9532162179285',
 '8664218599637','8897662746837','8897661599957','8725034565845','9091948249301','8897663533269'
]);
export function supplierFor(p){
 if(p.maker_id==='known-supply'&&cottonMills.has(p.merchant_product_id))return {
  entity_id:'rajlakshmi-cotton-mills',name:'Rajlakshmi Cotton Mills',actor_scope:'supplier',
  source:'https://knownsupply.com/pages/makers',checked:'2026-12-27'
 };
}
