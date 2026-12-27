import {candidate,listingKey,nameScreen,screeningIds} from './productLedger.js';

// First-party statements, not certifications by EthicalAlt. The allowlist is
// independent of the import feed. Even a whole-line claim covers only the
// specific reviewed items below. Never infer vegan status from a fiber list.
const maxAge=90*86400000;
const bySku=new Map();
function claims(maker_id,category,origin,lineSource,claim,items){
 return items.map(([path,id,name,materials,specification])=>{
  const url=origin+path;
  const sku_id=listingKey(maker_id,url);
  const proof=Object.freeze({sku_id,source:lineSource||url,scope:lineSource?'line':'item',claim,checked:'2026-12-27'});
  bySku.set(sku_id,{maker_id,category,url,id,name,materials,specification,proof});
  return proof;
 });
}

// Frozen review inputs: storefront path, merchant ID, name, material claims,
// and the approved specification for feed items. A new version needs review.
export const veganProof=Object.freeze([
 ...claims("harvest-and-mill","apparel","https://harvestandmill.com","https://harvestandmill.com/pages/sustainability-report","Harvest & Mill says all its clothing is vegan, including the trims and tags.",[
  ["/products/mens-organic-hoodie-sweatshirt-in-black","6985334915146","Men's Organic Hoodie Sweatshirt in Black",["100% organic cotton"],"d16c51f95107a3c6e862ce31d172273ea3a1ff4fcfbbfe1c550a94f193d4e01e"],
  ["/products/womens-organic-hoodie-sweatshirt-in-black","6985339306058","Women's Organic Hoodie Sweatshirt in Black",["100% organic cotton"],"7ffb47f6c7a568d73ffdf07c7eb80ce868d0e293574e4cb3f7d26b791f29c81e"],
  ["/products/mens-organic-hoodie-sweatshirt-in-natural","6980673110090","Men's Organic Hoodie Sweatshirt in Natural",["100% organic cotton"],"1c12423169e858a538c543a9032d79be54e8f8541d65eb8d70b72dbe7c2798a2"],
  ["/products/womens-organic-hoodie-sweatshirt-in-natural","6985341665354","Women's Organic Hoodie Sweatshirt in Natural",["100% organic cotton"],"f1085c5d2865902c7d3a788ed36da29fe64492d3f1533c18eb51334df9089a9d"],
  ["/products/mens-organic-heavyweight-crew-sweatshirt-in-black","7806693048394","Men's Organic Heavyweight Crew Sweatshirt in Black",["100% organic cotton"],"937936e6c62e782d71bf5863e35ed04394bf44b9271e202b483ca6bbee6f3677"],
  ["/products/womens-organic-heavyweight-crew-sweatshirt-in-black","7806702321738","Women's Organic Heavyweight Crew Sweatshirt in Black",["100% organic cotton"],"92c29222788d91d584fbe78aabf4fd8f07801cba485fa611a34718d25933027f"],
  ["/products/mens-organic-heavyweight-crew-sweatshirt-in-natural","7806700322890","Men's Organic Heavyweight Crew Sweatshirt in Natural",["100% organic cotton"],"041f23ae0f64277a47116a36e9a7e3d2a9bc2091b8d2bb7604a9ef038c3cc134"],
  ["/products/womens-organic-heavyweight-crew-sweatshirt-in-natural","7806702813258","Women's Organic Heavyweight Crew Sweatshirt in Natural",["100% organic cotton"],"8e6541c3b8c00e6403e2ab0a962ab95c4cbd650d2157466dc02c2020db457b49"],
  ["/products/mens-organic-heavyweight-fleece-sweatpants-in-black","7805958029386","Men's Organic Heavyweight Fleece Sweatpants in Black",["100% organic cotton"],"1d6228fcb3184d471810d79a24744862fa0ee42af7930fd38293323f7f1db746"],
  ["/products/womens-organic-heavyweight-fleece-sweatpants-in-black","7806703403082","Women's Organic Heavyweight Fleece Sweatpants in Black",["100% organic cotton"],"4621d2c04f9e7dcb06d6e4b495864fe307be5943276f8ee82340bacecde1645b"],
  ["/products/pants-black","6734728396874","Men’s black organic cotton joggers",["Organic cotton"]],
  ["/products/pants-black-1","6734730231882","Women's Organic Jogger Pants in Black",["100% organic cotton"],"9e6bfce0351a57a42718395b757a9e9be952cf8f5c9184c0e0deee8593bf927c"],
  ["/products/mens-organic-tank-top-in-black","7961438421066","Men's Organic Tank Top in Black",["100% organic cotton"],"e3b7cf444727d1a60f25102dc911f25c0c40aaa1a037201b3f88864608d6f1b7"],
  ["/products/womens-organic-unisex-style-v-neck-tee-in-black","7985726586954","Women's Organic Unisex Style V-Neck Tee in Black",["100% organic cotton"],"9763a6438c2bfcd907a203a90a8588820a454a606af327ae40cfcf16aa1289ab"],
  ["/products/mens-organic-shorts-in-black","6734729936970","Men's Organic Athletic Shorts in Black",["100% organic cotton"],"d9e6b046180ef18e90ed55a24a08dccdf934d62f4f73f68d7145469f09d8db6d"],
  ["/products/womens-organic-shorts-in-black","6734731509834","Women's Organic Athletic Shorts in Black",["100% organic cotton"],"5da85a755019bdbfe7919a858c6c05aa07cf785106d1ddcbfc8e99ee1ecc3fde"],
  ["/products/unisex-crew","6734730100810","Women's Organic Unisex Style Crew Tee",["100% organic cotton"],"71d80a1b68fbd391c4059ecc45307a01327e74834d690dc944d49efda12cb513"],
  ["/products/womens-crew","6734730035274","Women's Organic Crew Tee in Natural",["100% organic cotton"],"25655ef2a49c451b6274ac6dd40148b68d46c4e4f2e154e4be8e1de068920ba4"],
  ["/products/american-grown-indigo-light-blue-mens-crew-tee","6938523697226","Indigo Dyed Light Blue Men's Organic Crew Tee",["100% organic cotton"],"c2def15cf14ef7f7ac189aa78dc6d18a6462db5c62e988805f17ef3a29e6bbca"],
  ["/products/american-grown-indigo-light-blue-womens-unisex-style-crew-tee","6938536575050","Indigo Dyed Light Blue Women's Organic Unisex Style Crew Tee",["100% organic cotton"],"ab52532dc115a26239cf41831783e835428dfdfca9d357898a2ca95bd612c583"],
 ]),
 ...claims("conscious-step","apparel","https://consciousstep.com",null,"Conscious Step lists this pair of socks as vegan.",[
  ["/products/ankle-socks-that-plant-trees-lemons","8076888867016","Socks that Plant Trees",["70% organic cotton","15% recycled polyester","5% recycled polyamide","8% polyamide","2% elastane"],"857aa173c9b63f1ee9009951fdd672a8483a53dbe58e0ffc078257b3d006ecfa"],
  ["/products/socks-that-protect-bees-purple","8306816516296","Socks that Protect Bees",["75% organic cotton","16% recycled polyester","4% recycled polyamide","3% polyamide","2% elastane"],"a6e7499b0724f87130f7da8e7b5bcef233257861f4a3e5f114c5dbf54c1f8fe7"],
 ]),
 ...claims("terra-thread","other","https://terrathread.com","https://terrathread.com/pages/frequently-asked-questions","Terra Thread describes all its products as vegan.",[
  ["/products/organic-cotton-canvas-tote-bag","4757627863124","Avani canvas tote",["Organic cotton canvas"]],
  ["/products/sustainable-backpacks","4587061772372","Earth laptop backpack",["Organic cotton canvas"]],
 ]),
 ...claims("equal-exchange","food","https://shop.equalexchange.coop",null,"Equal Exchange lists this chocolate as vegan. Check the package for allergen warnings.",[
  ["/collections/chocolate/products/organic-very-dark-chocolate-71-cacao","10571610184","Organic Very Dark Chocolate · 71% cacao",["Organic cacao"]],
  ["/products/organic-total-eclipse-dark-chocolate-92-cacao","2050752020547","Organic Total Eclipse dark chocolate · 92% cacao",["92% cacao","Organic cocoa butter, cane sugar and ground vanilla beans"]],
  ["/products/organic-chocolate-with-coconut-milk-55-cacao","2050752446531","Organic Chocolate with Coconut Milk, 55% cacao",["55% cacao"],"4c63224ffe090a5e3ec06bc6297a241b3af5794c56433be5a2b733beeaced7a3"],
  ["/products/organic-dark-chocolate-almond-sea-salt-55-cacao","2050751594563","Organic Dark Chocolate Almond & Sea Salt, 55% cacao",["55% cacao"],"5587fefef733e442840af968fbfa196b8d4462455a2aaf147ee767c242f88787"],
  ["/products/organic-dark-chocolate-mint-crunch-67-cacao","10571609864","Organic Dark Chocolate Mint Crunch, 67% cacao",["67% cacao"],"cfe063842212b8a730b1a7e4c07511f3dfc7543f02acb0ec36431fd642ce4f26"],
  ["/products/organic-dark-chocolate-orange-65-cacao","10571618952","Organic Dark Chocolate Infused Orange, 65% cacao",["65% cacao"],"f0bef3ca67a6d4f53f9d44192b6a0d1a21aca654708b3070c234dc2727dc6a8d"],
  ["/products/organic-extreme-dark-chocolate-88-cacao","10571620360","Organic Extreme Dark Chocolate, 88% cacao",["88% cacao"],"32adf0c8788221d6f09164a85b4849ab68813f85adf132e25df498f13128ecde"],
  ["/products/organic-panama-extra-dark-chocolate-80-cacao","10571619016","Organic Panama Extra Dark Chocolate, 80% cacao",["80% cacao"],"df6b869a00215244458a81e9895d5081dbe7002ea018b705eec04ee1c564a170"],
  ["/products/organic-bittersweet-chocolate-chips-70-cacao","10571633288","Organic Bittersweet Chocolate Chips, 70% cacao",["70% cacao"],"d6ae48a3fe5b03e676603389298b820d2ce447b7561f6c274d420e6810c6aee5"],
  ["/products/organic-semi-sweet-chocolate-chips-55-cacao","10571632264","Organic Semi-Sweet Chocolate Chips, 55% cacao",["55% cacao"],"fcf79acca13e5a1b8f2b5e74ad2b66e51805bf9bc6fea54e430cf47bd19e27a5"],
 ]),
 ...claims("olipop","food","https://drinkolipop.com","https://drinkolipop.com/pages/ingredients","OLIPOP lists vegan among the features of every can of its soda.",[
  ["/products/vintage-cola-6g-fiber-prebiotic-soda","10911708217503","Vintage Cola",["Cola with added fiber"]],
 ]),
 ...claims("ethique","household","https://ethique.com","https://ethique.com/pages/faq-product","Ethique describes its haircare formulas as vegan.",[
  ["/products/clarifying-shampoo-bar","7765538242675","Clarifying shampoo bar",["Solid shampoo bar"]],
 ]),
 ...claims("dr-bronners","household","https://www.drbronner.com",null,"Dr. Bronner’s identifies this unscented bar soap as vegan.",[
  ["/products/baby-unscented-pure-castile-bar-soap","5636613537956","Unscented Pure-Castile Bar Soap",["Organic oils"]],
 ]),
 ...claims("meliora-cleaning-products","household","https://meliorameansbetter.com","https://meliorameansbetter.com/pages/faqs","Meliora says its products are vegan and use no animal-derived ingredients.",[
  ["/products/laundry-powder-detergent","7233517766","Laundry powder detergent",["Powder in plastic-free packaging"]],
  ["/products/dish-soap-bar-boxed","4534304047219","Dish soap bar",["Solid dish soap in a box"]],
  ["/products/foaming-hand-soap-refill-tablets","6729826107507","Foaming hand soap refill · six tablets",["Vegetable soap made with organic coconut and sunflower oils","Paperboard box"]],
  ["/products/all-purpose-home-cleaner-spray-bottle-kit","7738164281459","All-purpose cleaner · spray bottle kit",["Vegetable soap made with organic coconut oil","Glass bottle with plastic sprayer"]],
  ["/products/oxygen-brightener-bleach-alternative-booster","4334521909363","Oxygen Brightener laundry booster",["Sodium percarbonate and washing soda","Paper and steel canister"]],
  ["/products/soap-stick-stain-remover","7444728902","Soap Stick stain remover",["Vegetable soap made with organic coconut oil","Paperboard box"]],
  ["/products/gentle-home-cleaning-scrub-powder","1593026838643","Gentle Home Cleaning Scrub powder",["Baking soda and vegetable soap made with organic coconut oil"]],
  ["/products/all-purpose-home-cleaner-spray-refill-tablets","4556797739123","All-Purpose Home Cleaner - Refill Tablets",["Vegetable soap with coconut oil"],"3d8ba59c45c750054131b0f220e51f3569948cacd0bae6b3c783da72818d5e0f"],
  ["/products/oxygen-brightener-bleach-alternative-booster-refill","6666321854579","Oxygen Brightener Bleach Alternative Booster - Refill",["Sodium percarbonate and washing soda"],"de1db556f10f9818ca985dd157127a001caf0fc5ec7a5da8f80d10bfa63ee7ed"],
  ["/products/oxygen-brightener-bleach-alternative-booster-zero-waste-bucket","6666269393011","Oxygen Brightener Bleach Alternative Booster - Zero-Waste Bucket",["Sodium percarbonate and washing soda"],"e165953d56d2a8e7cef9e93b6fca4f0530bf545a1e381404ee861b3bf86a0316"],
 ]),
]);

// Apply this to a catalog card, never to arbitrary scanner text. Require
// fresh checks even for hand-reviewed items allowed in the general index.
export function veganEvidence(product,policy,brand='',now=Date.now()){
 const row=bySku.get(product?.sku_id);
 const item=policy?.items?.[product?.sku_id];
 if(!row||!item?.status||!Number.isFinite(now))return;
 const age=now-Date.parse(row.proof.checked);
 if(!(age>=0&&age<maxAge))return;
 if(product.maker_id!==row.maker_id||product.category!==row.category||
    product.name!==row.name||item.name!==row.name||product.product!==row.url||
    product.merchant_product_id!==row.id||item.status.product_id!==row.id||
    product.specification!==row.specification||
    JSON.stringify(product.material_claims)!==JSON.stringify(row.materials))return;
 if(item.status.recall_source!==(row.category==='food'?'openfda':'cpsc')||
    screeningIds(product).some(id=>nameScreen(policy.treasury,id,now)!=='no_match'))return;
 const approved=candidate(product,brand,policy,now);
 if(approved?.check.nearby)return row.proof;
}
