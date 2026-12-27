// Manually checked against each product page and its Shopify product JSON.
// Merchant IDs identify listings, not variants. Stock must be refreshed separately.
// The labor links document maker practices only, never an audit of an individual item.
import {makers} from './makerLedger.js';

const supply={
  maker_id:'known-supply',category:'apparel',focus:['materials','workers'],
  source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/known-supply/']
};
const exchange={
  maker_id:'equal-exchange',category:'food',focus:['ownership','workers','materials'],
  source:['Cooperative profile · ownership, 2020','https://us.coop/blog/at-equal-exchange-democratizing-the-food-system-is-a-job-for-worker-owners-farmers-and-consumers/']
};
const meliora={
  maker_id:'meliora-cleaning-products',category:'household',focus:['materials','production'],
  proof:'https://meliorameansbetter.com/pages/about-us',
  source:['B Lab · company profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/meliora-cleaning-products/']
};

function listing(company,merchant_product_id,handle,item){
  const maker=makers.find(m=>m.entity_id===company.maker_id);
  const product=maker.origins[0]+'/products/'+handle;
  return {...company,...item,maker:maker.name,merchant_product_id,product,
    labor_source:maker.labor_url,proof:company.proof||maker.labor_url,
    availability_url:product,review_status:item.review_status||'draft'};
}

const sweater=/^(?!.*\b(?:wool|cashmere|cardigan|vest|hooded|dog|baby|kids?)\b).*\bsweaters?\b/;
export const reviewedProducts=[
  listing({
    maker_id:'zacks-mighty',category:'food',focus:['materials','production'],
    source:['A Greener World · corn sourcing','https://agreenerworld.org/northeast/zacks-mighty-tortilla-chips-new-york-ny/']
  },'9539374088359','nacho-tortilla-chips-1',{
    review_status:'published',last_verified:'2026-12-27',name:'Nacho tortilla chips · four bags',
    match:/^(?!.*\b(?:plain|unflavored|vegan|dairy free|no dairy|no milk|without milk)\b).*\b(?:tortilla|nacho|corn) chips?\b/,
    tags:['corn','nacho','chips','tortilla','cheese'],
    material_claims:['Heirloom flint corn','Organic avocado oil'],
    detail:'The maker lists organic avocado oil and heirloom flint corn. A Greener World documents the corn farming practices. The source does not establish worker pay.'
  }),
  listing(supply,'9532164669653','unisex-standard-tee-storm',{
    review_status:'published',last_verified:'2026-12-27',name:'Unisex Standard Tee · Storm',
    match:/^(?!.*\b(?:long sleeve|crop|cropped|kids?|polo|sleeveless)\b).*\b(?:t shirts?|tees?|tshirts?)\b/,
    tags:['storm','washed','unisex','standard','organic','cotton','tee'],
    material_claims:['100% organic cotton','Garment dyed'],
    detail:'KNOWN SUPPLY lists a garment-dyed organic cotton tee made in India. The dye gives the Storm color a washed finish.'
  }),
  listing(supply,'8664218599637','womens-easy-crop-tee-black',{
    review_status:'published',last_verified:'2026-12-27',name:'Women’s Easy Crop Tee · Black',
    match:/^(?=.*\b(?:cropped|crop|women|womens)\b)(?!.*\b(?:long sleeve|kids?|polo)\b).*\b(?:t shirts?|tees?|tshirts?)\b/,
    tags:['cropped','crop','black','slub','women','womens','organic','cotton','tee'],
    material_claims:['100% organic cotton slub'],
    detail:'The maker describes a cropped cut and textured slub cotton. Compare the hem length with your usual tee.'
  }),
  listing(supply,'8897672610005','womens-relaxed-hoodie',{
    review_status:'published',last_verified:'2026-12-27',name:'Women’s Relaxed Hoodie · Taupe',
    match:/^(?=.*\b(?:women|womens|taupe|relaxed|crop|cropped)\b)(?!.*\b(?:zip|kids?)\b).*\b(?:hoodies?|hooded sweatshirt)\b/,
    tags:['taupe','relaxed','cropped','women','womens','fleece','hoodie','organic','cotton'],
    material_claims:['100% organic cotton fleece'],
    detail:'The maker describes a wide, slightly cropped hoodie. The fleece can shrink in the wash.'
  }),
  listing(supply,'15514360611029','cabot-sweater-washed-black',{
    review_status:'published',last_verified:'2026-12-27',name:'Cabot Sweater · Washed Black',match:sweater,
    tags:['washed','black','sweater','wide','neck','organic','cotton'],
    material_claims:['100% organic cotton'],
    detail:'KNOWN SUPPLY lists organic cotton and a wide neckline with a seam detail down the front.'
  }),
  listing(supply,'15518870765781','belmont-sweater',{
    review_status:'published',last_verified:'2026-12-27',name:'Belmont V-neck sweater',match:sweater,
    tags:['blue','yellow','boxy','fair','isle','v','neck','sweater','organic','cotton'],
    material_claims:['100% organic cotton'],
    detail:'The maker describes a boxy cotton sweater with a blue and yellow Fair Isle pattern. Check the listed length for your size.'
  }),
  listing(supply,'9239779934421','elderberry-quilted-jacket',{
    review_status:'published',last_verified:'2026-12-27',name:'Elderberry quilted jacket · Chocolate',
    match:/^(?!.*\b(?:leather|denim|wool|rain|waterproof|down|no polyester|plastic free|kids?)\b).*\b(?:jackets?|coats?)\b/,
    tags:['quilted','jacket','brown','zipper','organic','cotton','recycled','polyester'],
    material_claims:['Outer fabric · 100% organic cotton','Batting · 100% recycled polyester'],
    detail:'The shell is organic cotton. The maker lists recycled polyester inside the quilting, so this jacket still contains synthetic fiber.'
  }),
  listing(supply,'8664246124757','ziggy-shirt-jacket-khaki-green',{
    review_status:'published',last_verified:'2026-12-27',name:'Ziggy shirt jacket · Khaki Green',
    match:/^(?!.*\b(?:leather|denim|rain|waterproof|insulated|quilted|down|wool|kids?)\b).*\b(?:jackets?|shackets?)\b/,
    tags:['jacket','green','khaki','lightweight','twill','shacket','organic','cotton'],
    material_claims:['100% organic cotton twill'],
    detail:'KNOWN SUPPLY lists lightweight cotton twill for layering. This is a shirt jacket for mild weather.'
  }),
  listing(exchange,'10571661896','organic-dried-mango-5oz',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic dried mango · six 5 oz bags',
    match:/^(?!.*\b(?:juice|tea|chocolate|salsa|powder|yogurt|drink)\b).*\bdried mango(?:es)?\b/,
    tags:['organic','dried','mango','unsweetened'],
    material_claims:['Organic mango'],
    detail:'Equal Exchange lists mango from Burkina Faso as the only ingredient. The online order is a six-pack.'
  }),
  listing(exchange,'10571661000','organic-natural-almonds-8oz',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic natural almonds · six 8 oz bags',
    match:/^(?!.*\b(?:roasted|salted|milk|butter|flour|chocolate|oil|extract|cream|bars?|cookies?|sliced)\b).*\balmonds\b/,
    tags:['organic','almonds','natural','unroasted'],
    material_claims:['Organic almonds'],
    detail:'Equal Exchange lists unroasted California almonds treated with steam. The online order includes six bags.'
  }),
  listing(exchange,'10571661640','organic-natural-cashews-8oz',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic natural cashews · six 8 oz bags',
    match:/^(?!.*\b(?:roasted|salted|milk|butter|flour|chocolate|oil|cream|bars?|cookies?|cheese)\b).*\bcashews\b/,
    tags:['organic','cashews','natural','unroasted'],
    material_claims:['Organic cashews'],
    detail:'The cooperative lists unroasted cashews, with heat used during shelling. This listing is for six bags.'
  }),
  listing(exchange,'10571597192','organic-ethiopian-coffee-12oz',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic Ethiopian coffee · six 12 oz bags',
    match:/^(?!.*\b(?:decaf|instant|french roast|dark roast|espresso|iced|cold brew|milk|creamer|cake|syrup|soap|pods?|capsules?|filters?|mugs?|makers?|grinders?|machines?|cups?|tables?|pots?|ice cream)\b).*\bcoffee\b/,
    tags:['organic','ethiopian','coffee','arabica','whole','bean','drip'],
    material_claims:['100% organic Arabica coffee'],
    detail:'Equal Exchange describes naturally processed beans from Ethiopia. Choose whole beans or a drip grind for this six-pack.'
  }),
  listing(exchange,'2050752020547','organic-total-eclipse-dark-chocolate-92-cacao',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic Total Eclipse dark chocolate · 92% cacao',
    match:/^(?=.*\b(?:92|eclipse|extra dark|very dark|dark chocolate)\b)(?!.*\b(?:milk|white|hot|cookies?|chips?|powder|syrup|ice cream|cakes?|protein|mint|almonds?|caramel)\b).*\bchocolate\b/,
    tags:['organic','very','dark','chocolate','bar','cacao','92','eclipse'],
    material_claims:['92% cacao','Organic cocoa butter, cane sugar and ground vanilla beans'],
    detail:'Equal Exchange lists cacao from Togo. This is a very dark chocolate sold in a case of twelve 80 g bars.'
  }),
  listing(exchange,'10571573640','organic-chai-tea',{
    review_status:'published',last_verified:'2026-12-27',name:'Organic chai tea · six boxes',
    match:/^(?!.*\b(?:decaf|herbal|rooibos|green|iced|latte|mix|powder|concentrate|syrup|oil|bottled)\b).*\bchai(?: tea)?\b/,
    tags:['organic','chai','spiced','black','tea'],
    material_claims:['Organic black tea with cinnamon, cardamom, ginger, black pepper and cloves'],
    detail:'The cooperative lists black tea blended with five spices. The case contains six boxes of 20 tea bags each.'
  }),
  listing(meliora,'6729826107507','foaming-hand-soap-refill-tablets',{
    review_status:'published',last_verified:'2026-12-27',name:'Foaming hand soap refill · six tablets',
    match:/^(?!.*\b(?:dish|body|laundry|bar|liquid|dispenser)\b).*\b(?:foaming hand soap|hand soap refill)\b/,
    tags:['foaming','hand','soap','refill','tablets','unscented'],
    material_claims:['Vegetable soap made with organic coconut and sunflower oils','Paperboard box'],
    detail:'Meliora lists a six-pack of dissolvable tablets. You’ll need a foaming soap dispenser. Unscented and scented options are listed.'
  }),
  listing(meliora,'7738164281459','all-purpose-home-cleaner-spray-bottle-kit',{
    review_status:'published',last_verified:'2026-12-27',name:'All-purpose cleaner · spray bottle kit',
    match:/^(?!.*\b(?:disinfectant|sanitizer|antibacterial|bleach|laundry|dish|carpet)\b).*\b(?:all purpose|multipurpose|multi purpose|multi surface)(?: home)? cleaner\b/,
    tags:['all','purpose','home','cleaner','spray','kit','unscented'],
    material_claims:['Vegetable soap made with organic coconut oil','Glass bottle with plastic sprayer'],
    detail:'Meliora lists an unscented tablet cleaner in a reusable glass bottle with a plastic sprayer. The kit includes three extra tablets.'
  }),
  listing(meliora,'4334521909363','oxygen-brightener-bleach-alternative-booster',{
    review_status:'published',last_verified:'2026-12-27',name:'Oxygen Brightener laundry booster',
    match:/^(?!.*\b(?:chlorine|disinfectant|dishwasher|pool|sanitizer)\b).*\b(?:oxygen brightener|oxygen bleach|laundry booster|bleach alternative)\b/,
    tags:['oxygen','brightener','bleach','alternative','laundry','booster','unscented'],
    material_claims:['Sodium percarbonate and washing soda','Paper and steel canister'],
    detail:'The maker lists two ingredients in this unscented powder and describes it as a booster to use alongside laundry detergent.'
  }),
  listing(meliora,'7444728902','soap-stick-stain-remover',{
    review_status:'published',last_verified:'2026-12-27',name:'Soap Stick stain remover',
    match:/^(?!.*\b(?:carpet|upholstery|wood|deck|tooth|teeth|skin|stone|tile|grout|dish|toilet)\b).*\b(?:stain remover|stain stick)\b/,
    tags:['laundry','stain','stick','remover','soap','unscented'],
    material_claims:['Vegetable soap made with organic coconut oil','Paperboard box'],
    detail:'Meliora describes a solid, unscented stain treatment for wet fabric. The stick comes in a paperboard box.'
  }),
  listing(meliora,'1593026838643','gentle-home-cleaning-scrub-powder',{
    review_status:'published',last_verified:'2026-12-27',name:'Gentle Home Cleaning Scrub powder',
    match:/^(?!.*\b(?:face|foot|body|skin|stone|marble|granite|nonstick|non stick|disinfectant)\b).*\b(?:cleaning scrub|scrub powder|scouring powder)\b/,
    tags:['gentle','home','cleaning','scrub','powder','kitchen'],
    material_claims:['Baking soda and vegetable soap made with organic coconut oil'],
    detail:'The maker lists porcelain, ceramic tile and stainless steel as uses. Avoid natural or sealed stone and nonstick cookware.'
  })
];
