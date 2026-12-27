// Each origin is a fixed, reviewed merchant endpoint. These records give
// company context. A program, membership or audit never certifies a product.
export const makerIntake=[
 {
  entity_id:'mamasuds',name:'MamaSuds',category:'household',origin:'https://www.mamasuds.com',
  aliases:['MamaSuds LLC','Mama Suds'],
  labor_scope:'Production in Michigan',labor_url:'https://www.mamasuds.com/pages/about-us',
  ownership_note:'MamaSuds identifies Michelle Smith as its founder and owner in a company release.',
  ownership_url:'https://www.mamasuds.com/pages/press-release',
  outside:['Indie Business Network · founder interview','https://indiebusinessnetwork.com/episode-42-michelle-smith-mamasuds-podcast/']
 },
 {
  entity_id:'la-relaxed',screen_only:['screen:vector-apparel-projects'],name:'LA Relaxed',category:'apparel',origin:'https://larelaxed.com',
  labor_scope:'Wages and workplace code',labor_url:'https://larelaxed.com/pages/code-of-conduct',
  ownership_note:'LA Relaxed reports producing its garments in its Los Angeles factory. The controlling owner is unconfirmed.',
  ownership_url:'https://larelaxed.com/pages/frequently-asked-questions',
  outside:['Good On You · labor review','https://directory.goodonyou.eco/brand/la-relaxed']
 },
 {
  entity_id:'brook-there',name:'Brook There',category:'apparel',origin:'https://www.brookthere.com',
  labor_scope:'Fabric and sewing locations',labor_url:'https://www.brookthere.com/pages/ethics-fabrics',
  ownership_note:'Brook There describes its origins in Maine. Current controlling ownership is unconfirmed.',
  ownership_url:'https://www.brookthere.com/pages/our-story',
  outside:['Bangor Daily News · brand history','https://www.bangordailynews.com/2012/08/05/news/maine-women-finding-success-with-organic-sustainable-clothing-lines/']
 },
 {
  entity_id:'little-red-cup-tea',name:'Little Red Cup Tea Co.',category:'food',origin:'https://littleredcuptea.com',
  aliases:['Little Red Cup Tea','Little Red Cup Tea Company'],
  labor_scope:'Grower cooperatives and sourcing',labor_url:'https://littleredcuptea.com/pages/our-company',
  ownership_note:'Little Red Cup describes itself as a family-owned business based in Brunswick, Maine.',
  ownership_url:'https://littleredcuptea.com/pages/our-company',
  outside:['The Bowdoin Orient · family and growers','https://bowdoinorient.com/2019/02/01/spilling-the-tea-professor-brings-the-flavor-home/']
 },
 {
  entity_id:'mata-traders',name:'Mata Traders',category:'apparel',origin:'https://matatraders.com',
  labor_scope:'Artisan partners and working conditions',labor_url:'https://matatraders.com/pages/who-makes-mata',
  ownership_note:'The Chicago Sun-Times reported that Small Shop bought Mata Traders in April 2025. The two businesses operate separately.',
  ownership_url:'https://chicago.suntimes.com/small-business/2026/01/10/small-shop-mata-traders-tariffs-ravenswood',
  outside:['Fair Trade Federation · member directory','https://fairtradefederation.org/pages/brands-on-faire'],
  related:[{entity_id:'small-shop-chicago',name:'Small Shop',role:'owner'}]
 },
 {
  entity_id:'conscious-step',name:'Conscious Step',category:'apparel',origin:'https://consciousstep.com',
  aliases:['Conscious Step Inc.'],
  labor_scope:'Cotton sourcing and factory standards',labor_url:'https://consciousstep.com/pages/faqs',
  ownership_note:'Prashant Mehta is identified as a founder. Current controlling ownership is unconfirmed.',
  ownership_url:'https://www.modernfellows.com/conscious-step-interview-prashant-mehta/',
  outside:['Fairtrade · cotton program','https://www.fairtrade.net/us-en/why-fairtrade/impact/impact-stories/cs.html']
 },
 {
  entity_id:'bgreen',name:'BGREEN',category:'apparel',origin:'https://bgreen.com',
  labor_scope:'Factory and in-house production',labor_url:'https://bgreen.com/pages/faq',
  ownership_note:'BGREEN describes family-owned manufacturing facilities in California. Factory ownership alone does not identify the brand’s current controlling owner.',
  ownership_url:'https://bgreen.com/pages/faq',
  outside:['All American · manufacturing profile','https://allamerican.org/brands/bgreen/'],
  related:[{entity_id:'nature-usa',name:'Nature USA',role:'production'}]
 },
 {
  entity_id:'pachamama-coffee',name:'Pachamama Coffee',category:'food',origin:'https://pachamamacoffee.com',
  aliases:['Pachamama Coffee Cooperative'],
  labor_scope:'Farmer ownership and governance',labor_url:'https://pachamamacoffee.com/pages/ownership',
  ownership_note:'The cooperative identifies its coffee growers as its owners.',
  ownership_url:'https://pachamamacoffee.com/pages/ownership',
  outside:['Specialty Coffee Association · ownership','https://sca.coffee/sca-news/community/meet-the-pachamama-coffee-cooperative-7pabc']
 },
 {
  entity_id:'just-coffee-cooperative',name:'Just Coffee Cooperative',publication_hold:true,category:'food',origin:'https://justcoffee.coop',
  labor_scope:'Worker ownership and sourcing',labor_url:'https://justcoffee.coop/pages/about-us',
  ownership_note:'The Madison roaster describes itself as a worker-owned cooperative.',
  ownership_url:'https://justcoffee.coop/pages/about-us',
  outside:['B Lab · cooperative profile','https://www.bcorporation.net/en-us/find-a-b-corp/company/just-coffee-cooperative/']
 },
 {
  entity_id:'the-tea-spot',name:'The Tea Spot',publication_hold:true,category:'food',origin:'https://www.theteaspot.com',
  aliases:['The Tea Spot PBC'],
  labor_scope:'B Lab · workers assessment',labor_url:'https://www.bcorporation.net/en-us/find-a-b-corp/company/the-tea-spot-pbc/',
  ownership_note:'The Tea Spot describes itself as a women-owned public benefit corporation.',
  ownership_url:'https://www.theteaspot.com/pages/b-corp-certified-tea',
  outside:['B Lab · company assessment','https://www.bcorporation.net/en-us/find-a-b-corp/company/the-tea-spot-pbc/']
 }
];
