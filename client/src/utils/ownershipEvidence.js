// Portfolio evidence checked against the cited documents. The archive slug belongs
// to the named record only. Never inherit a group's allegations or legal identity.
import {additionalGroups} from './additionalGroups.js';
const asOf = '2026-12-27';
const source = (title, url) => ({title, url});
const demerger = source('Unilever · 2025 results, note 6, page 28',
  'https://www.unilever.com/files/ir-q4-2025-full-announcement.pdf#page=28');
const separation = {
  date: '2025-12-06',
  text: 'Unilever separated its ice cream business into The Magnum Ice Cream Company. It retained 19.85% at separation. Its current stake was not checked.',
  url: demerger.url
};
const magnum = 'The Magnum Ice Cream Company N.V.';
const iceCream = source('The Magnum Ice Cream Company · Brand portfolio',
  'https://corporate.magnumicecream.com/en/brands.html');
const nike = source('NIKE · FY 2026 Form 10-K, note 1',
  'https://www.sec.gov/Archives/edgar/data/320187/000032018726000088/nke-20260531.htm');
const pepsico = source('PepsiCo · FY 2025 Form 10-K, Our Brands and Intellectual Property Rights',
  'https://www.sec.gov/Archives/edgar/data/77476/000007747626000007/pep-20251227.htm');
const alphabet = source('Alphabet · Founders’ letter on the Google organization',
  'https://abc.xyz/');
const services = source('Alphabet · FY 2025 Form 10-K, Google Services',
  'https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/goog-20251231.htm');
const restaurants = source('Restaurant Brands International · Corporate overview',
  'https://www.rbi.com/English/about-us/overview/default.aspx');

function record(group, brand, aliases, sources, note, slug = null, events) {
  return {brand, aliases, group, slug, asOf, sources, note, ...(events ? {events} : {})};
}

export const ownershipEvidence = [
  ...additionalGroups,
  record('Small Shop','Mata Traders',[],[
    source('Chicago Sun-Times · Small Shop acquisition','https://chicago.suntimes.com/small-business/2026/01/10/small-shop-mata-traders-tariffs-ravenswood'),
    source('Mata Traders · team','https://matatraders.com/pages/who-we-are')
  ],'Small Shop acquired Mata Traders in April 2025. The two companies operate separately.','mata-traders'),
  record(magnum, 'The Magnum Ice Cream Company',
    ['The Magnum Ice Cream Company N.V.', 'Magnum Ice Cream Company', 'TMICC'],
    [iceCream, demerger], 'Unilever reported that the ice cream group became an independent listed company.', null, [separation]),
  ...[
    ["Ben & Jerry’s", ["Ben & Jerry's", "Ben and Jerry's", 'Ben and Jerrys', 'Ben Jerrys', 'Ben & Jerry’s Homemade Inc.', 'Ben and Jerry'], 'ben-jerrys'],
    ['Talenti', ['Talenti Gelato', 'Talenti Gelato & Sorbetto']],
    ['Magnum ice cream', ['Magnum']],
    ['Breyers', []], ['Klondike', []], ['Yasso', []], ['Cornetto', []], ['Carte d’Or', []], ['Wall’s ice cream', ['Wall’s']]
  ].map(([brand, aliases, slug]) => record(magnum, brand, aliases, [iceCream, demerger],
    brand === "Ben & Jerry’s"
      ? 'The current Magnum portfolio includes Ben & Jerry’s. The archive’s Unilever parent entry is outdated.'
      : 'The Magnum Ice Cream Company lists this ice cream brand in its portfolio.',
    slug, [separation])),

  record('Unilever PLC', 'Unilever', ['Unilever PLC'],
    [source('Unilever · Brand portfolio', 'https://www.unilever.com/brands/'), demerger],
    'The archive still associates Unilever with former ice cream brands. Check the separation date before grouping sponsors.',
    'unilever', [separation]),
  ...[
    ['Dove (personal care)', ['Dove', 'Dove soap', 'Dove Beauty'], 'beauty-wellbeing/dove'],
    ['Vaseline', [], 'beauty-wellbeing/vaseline'],
    ['Axe (personal care)', ['Axe'], 'personal-care/axe'],
    ['Rexona', [], 'personal-care/rexona']
  ].map(([brand, aliases, path]) => record('Unilever PLC', brand, aliases,
    [source('Unilever · ' + brand, 'https://www.unilever.com/brands/' + path + '/')],
    brand.startsWith('Dove')
      ? 'This match covers Dove personal care only. Confirm the product category before relying on the name.'
      : 'Unilever lists this brand on its corporate website.')),

  ...[
    ['Nike', ['Nike Inc.', 'Nike Brand'], 'nike'],
    ['Converse', ['Converse Inc.']],
    ['Jordan Brand', ['Air Jordan', 'Jordan']]
  ].map(([brand, aliases, slug]) => record('NIKE, Inc.', brand, aliases, [nike],
    'NIKE’s annual filing groups Nike, Jordan Brand and Converse in one portfolio.', slug)),

  record('PepsiCo, Inc.', 'PepsiCo', ['PepsiCo Inc.', 'Pepsi Co'], [pepsico],
    'PepsiCo reports its trademark portfolio in its annual filing.', 'pepsico'),
  ...[
    ['Frito-Lay', ['Frito Lay', 'Frito-Lay Inc.']], ['Pepsi', ['Pepsi Cola']],
    ['Doritos', []], ['Gatorade', []], ['Cheetos', []], ['Lay’s', ['Lays']],
    ['Mountain Dew', ['Mtn Dew']], ['Aquafina', []], ['Fritos', []],
    ['Bubly', []], ['Muscle Milk', []], ['Pepsi Zero Sugar', []]
  ].map(([brand, aliases]) => record('PepsiCo, Inc.', brand, aliases, [pepsico],
    'PepsiCo lists this trademark among those it owns. A local bottler or distributor may be a different company.')),

  // The record with slug "google" is titled Alphabet Inc. in the archive.
  record('Alphabet Inc.', 'Alphabet', ['Alphabet Inc.'], [alphabet, services],
    'Alphabet reports Google Services as part of its business.', 'google'),
  record('Alphabet Inc.', 'Google', ['Google LLC'], [alphabet, services],
    'Alphabet identifies Google as a company in its group.'),
  ...[
    ['YouTube', ['YouTube LLC'], 'youtube'],
    ['Android', []], ['Google Maps', []], ['Google Play', []], ['Google Chrome', ['Chrome']]
  ].map(([brand, aliases, slug]) => record('Alphabet Inc.', brand, aliases, [services],
    'Alphabet includes this product in its Google Services reporting segment.', slug)),

  record('Restaurant Brands International Inc.', 'Restaurant Brands International',
    ['Restaurant Brands International Inc.'], [restaurants],
    'The company lists four restaurant brands in North America.', 'restaurant-brands-international'),
  ...[
    ['Burger King', [], 'burger-king'], ['Tim Hortons', []],
    ['Popeyes', ['Popeyes Louisiana Kitchen']], ['Firehouse Subs', []]
  ].map(([brand, aliases, slug]) => record('Restaurant Brands International Inc.', brand, aliases,
    [restaurants], 'Restaurant Brands International lists this brand. Verify the operator of any individual franchise separately.', slug))
];
