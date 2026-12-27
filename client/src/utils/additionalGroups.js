// An issuer identifies the group whose SEC filings can be inspected.
// A brand has no direct archive slug unless it has its own named profile.
const asOf = '2026-12-27';
const source = (title, url) => ({title, url});
const sec = (title, path) => source(title, 'https://www.sec.gov/Archives/edgar/data/' + path);
const pg = 'The Procter & Gamble Company';
const coke = 'The Coca-Cola Company';
const target = 'Target Corporation';
const walmart = 'Walmart Inc.';
const kroger = 'The Kroger Co.';
const mondelez = 'Mondelēz International, Inc.';
const tyson = 'Tyson Foods, Inc.';
const darden = 'Darden Restaurants, Inc.';
const yum = 'Yum! Brands, Inc.';
const amazon = 'Amazon.com, Inc.';
const meta = 'Meta Platforms, Inc.';

export const additionalIssuerIds = {
  [pg]:'procter-and-gamble', [coke]:'coca-cola', [target]:'target',
  [walmart]:'walmart', [kroger]:'kroger', [mondelez]:'mondelez-international',
  [tyson]:'tyson-foods', [darden]:'darden-restaurants', [yum]:'yum-brands',
  [amazon]:'amazon', [meta]:'meta'
};

function portfolio(group, sources, note, names, events) {
  return names.map(([brand, aliases = [], slug = null]) => ({
    brand, aliases, group, slug, asOf, sources, note, ...(events ? {events} : {})
  }));
}

const consumer = source('P&G · U.S. brand directory', 'https://us.pg.com/brands/');
const beverages = source('The Coca-Cola Company · Beverage portfolio',
  'https://www.coca-colacompany.com/brands');
const targetLabels = source('Target · Owned brands and launch history',
  'https://corporate.target.com/about/products-services/target-brands');
const walmartReport = sec('Walmart · FY 2026 Form 10-K, item 1, U.S. and Sam’s Club segments',
  '104169/000010416926000055/wmt-20260131.htm');
const grocers = sec('The Kroger Co. · FY 2025 Form 10-K, exhibit 21.1, subsidiaries and trading names',
  '56873/000110465926037723/kr-20260131xex21d1.htm');
const snacks = source('Mondelēz International · Brand directory',
  'https://www.mondelezinternational.com/our-brands/');
const foods = sec('Tyson Foods · FY 2026 Form 10-K, item 1, Prepared Foods',
  '100493/000010049326000079/tsn-20261003.htm');
const dining = source('Darden Restaurants · Corporate overview',
  'https://investor.darden.com/');
const sale = source('Yum! Brands · Pizza Hut sale completed, September 1, 2026',
  'https://investors.yum.com/news-events/financial-releases/news-details/2026/Yum-Brands-Completes-Sale-of-Pizza-Hut-to-LongRange-Capital/default.aspx');
const yumEvents = [{
  date:'2026-09-01',
  text:'Yum! completed the sale of Pizza Hut outside mainland China to LongRange Capital. Yum China bought the mainland China business on August 7.',
  url:sale.url
}];
const amazonSubs = sec('Amazon · FY 2025 Form 10-K, exhibit 21.1, significant subsidiaries',
  '1018724/000101872426000004/amzn-20251231xex211.htm');
const amazonServices = source('Amazon · Business and entertainment portfolio',
  'https://www.aboutamazon.com/what-we-do');
const amazonGrocery = source('Amazon · 2025 shareholder letter, grocery business',
  'https://www.aboutamazon.com/news/company-news/amazon-ceo-andy-jassy-2025-letter-to-shareholders');
const metaReport = sec('Meta Platforms · FY 2025 Form 10-K, item 1, Family of Apps and Reality Labs',
  '1326801/000162828026003942/meta-20251231.htm');

export const additionalGroups = [
  ...portfolio(pg, [consumer], 'P&G lists these consumer brands in its U.S. portfolio. Check the package for the local manufacturer.', [
    ['Procter & Gamble', [pg, 'Procter & Gamble Co.', 'Procter & Gamble Company', 'P&G'], additionalIssuerIds[pg]],
    ['Pampers'], ['Luvs'], ['Ninjamas'], ['Tide', ['Tide detergent']], ['Downy'],
    ['Charmin'], ['Tampax'], ['Gillette'], ['Gillette Venus'], ['Head & Shoulders'],
    ['Herbal Essences'], ['Old Spice'], ['Pantene'], ['Dawn dish soap', ['Dawn dishwashing liquid']],
    ['Cascade dishwasher detergent'], ['Febreze'], ['Mr. Clean'], ['Swiffer'], ['Oral-B'],
    ['Crest toothpaste'], ['Bounty paper towels']
  ]),
  ...portfolio(coke, [beverages], 'The Coca-Cola Company lists these drinks. The bottler or distributor on a local label can be a separate business.', [
    ['Coca-Cola', [coke, 'Coca-Cola Co.', 'Coca-Cola Company'], additionalIssuerIds[coke]],
    ['Diet Coke'], ['Fanta'], ['Sprite'], ['BODYARMOR sports drink'],
    ['Dasani'], ['Powerade'], ['smartwater'], ['Topo Chico mineral water'],
    ['Gold Peak Tea'], ['Peace Tea'], ['fairlife'], ['Minute Maid']
  ]),
  ...portfolio(target, [targetLabels], 'Target lists these labels as owned brands. Check the garment tag or package to identify the supplier.', [
    ['Target', [target, 'Target Corp.'], additionalIssuerIds[target]],
    ['A New Day'], ['All in Motion'], ['AVA & VIV'], ['Boots & Barkley'], ['Casaluna'],
    ['Cat & Jack'], ['Favorite Day'], ['Figmint'], ['Gigglescape'], ['Good & Gather'],
    ['Goodfellow & Co.', ['Goodfellow & Company']], ['JoyLab'], ['Universal Thread'],
    ['up & up'], ['Wild Fable'], ['Wondershop']
  ]),
  ...portfolio(walmart, [walmartReport], 'Walmart reports these private labels in its annual filing. The supplier can vary by product.', [
    ['Walmart', [walmart], additionalIssuerIds[walmart]],
    ['Athletic Works'], ['bettergoods'], ['Equate'], ['Free Assembly'], ['Great Value'],
    ['Hyper Tough'], ['Joyspun'], ['Mainstays'], ['Marketside'], ['Member’s Mark'],
    ['No Boundaries apparel'], ['Ozark Trail'], ['Parent’s Choice'], ['Sam’s Choice'],
    ['Time and Tru'], ['Wonder Nation']
  ]),
  ...portfolio(walmart, [walmartReport], 'Walmart reports Sam’s Club U.S. as a separate operating segment within the group.', [
    ['Sam’s Club', ['Sam’s Club U.S.']]
  ]),
  ...portfolio(kroger, [grocers], 'Kroger lists these U.S. store names in its subsidiary exhibit. Check the operating company on the receipt or contract.', [
    ['Kroger', [kroger, 'Kroger Co.'], additionalIssuerIds[kroger]],
    ['Ralphs'], ['Food 4 Less'], ['Fred Meyer'], ['Harris Teeter', ['Harris Teeter LLC']],
    ['King Soopers'], ['Dillons'], ['QFC']
  ]),
  ...portfolio(mondelez, [snacks], 'Mondelēz lists these snack brands in its global portfolio. Verify the local maker or licensee on the package.', [
    ['Mondelēz International', [mondelez, 'Mondelez'], additionalIssuerIds[mondelez]],
    ['Oreo'], ['Chips Ahoy!'], ['belVita'], ['Honey Maid'], ['Ritz crackers'], ['Tate’s Bake Shop'],
    ['Triscuit'], ['Wheat Thins'], ['Milka'], ['Toblerone']
  ]),
  ...portfolio(tyson, [foods], 'Tyson Foods identifies these brands in its prepared foods business. A package can also identify the specific plant.', [
    ['Tyson Foods', [tyson], additionalIssuerIds[tyson]],
    ['Jimmy Dean'], ['Hillshire Farm'], ['Ball Park hot dogs'], ['State Fair corn dogs'], ['Aidells'], ['Gallo Salame']
  ]),
  ...portfolio(darden, [dining], 'Darden reports owning and operating these restaurants through subsidiaries. Verify the business named on a local agreement.', [
    ['Darden Restaurants', [darden, 'Darden'], additionalIssuerIds[darden]],
    ['Olive Garden'], ['LongHorn Steakhouse'], ['Yard House'], ['Ruth’s Chris Steak House', ['Ruth’s Chris']],
    ['Cheddar’s Scratch Kitchen'], ['The Capital Grille'], ['Chuy’s'], ['Seasons 52'], ['Eddie V’s']
  ]),
  ...portfolio(yum, [sale], 'Yum! names KFC, Taco Bell and Habit in its remaining portfolio. The archive’s Pizza Hut reference is historical. Check the local franchise operator.', [
    ['Yum! Brands', [yum], additionalIssuerIds[yum]],
    ['KFC', ['Kentucky Fried Chicken', 'KFC Corporation']], ['Taco Bell', ['Taco Bell Corp.']],
    ['Habit Burger & Grill', ['The Habit Burger Grill']]
  ], yumEvents),
  ...portfolio(amazon, [amazonSubs], 'Amazon lists these subsidiaries as wholly owned at the end of 2025. Confirm which entity provides the service.', [
    ['Amazon', [amazon], additionalIssuerIds[amazon]],
    ['Amazon Web Services', ['AWS', 'Amazon Web Services Inc.']],
    ['Amazon Data Services', ['Amazon Data Services Inc.']], ['Amazon.com Services LLC'],
    ['Amazon.com Sales, Inc.'], ['Amazon Technologies, Inc.']
  ]),
  ...portfolio(amazon, [amazonServices], 'Amazon includes this service in its entertainment portfolio.', [
    ['Prime Video', ['Amazon Prime Video']], ['Amazon MGM Studios'], ['Amazon Music'], ['Audible'],
    ['Twitch', ['Twitch.tv'], 'twitch']
  ]),
  ...portfolio(amazon, [amazonGrocery], 'Amazon describes its purchase of Whole Foods Market in 2017 and its grocery operations.', [
    ['Whole Foods Market', ['Whole Foods']]
  ]),
  ...portfolio(meta, [metaReport], 'Meta Platforms lists these products in its annual report. Verify which regional company handles your agreement.', [
    ['Meta Platforms', [meta, 'Meta'], additionalIssuerIds[meta]], ['Facebook'], ['Instagram'],
    ['Facebook Messenger'], ['WhatsApp'], ['Meta Quest'], ['Threads by Meta']
  ])
];
