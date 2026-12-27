// Evidence from English label text only. Never infer certification, manufacturing
// practices, animal testing or allergy safety from an ingredient scan.
export const veganSources = [
  {label:'The Vegan Society · ingredients and additives', url:'https://www.vegansociety.com/news/blog/how-avoid-buying-non-vegan-products'},
  {label:'The Vegan Society · textiles and materials', url:'https://www.vegansociety.com/news/blog/vegan-interior-design'},
  {label:'Vegetarian Resource Group · ingredient origins', url:'https://www.vrg.org/ingredients/'},
  {label:'GOV.UK · vegan labels and allergen warnings', url:'https://www.gov.uk/understanding-food-labelling/vegan-food-labelling'},
];

// Only matched vocabulary leaves the parser, never the surrounding OCR text.
// Keep long alternatives first within each group.
const animal = [
  [/milk|buttermilk|milkfat|butterfat|whey|caseins?|caseinates?|lactose|lactalbumin|lactoglobulin|dairy/, 'Milk or a milk derivative.'],
  [/butter|cheese|yoghurts?|yogurts?|ghee|kefir|(?:heavy |double |single |sour |sweet |whipped |whipping |heavy whipping )?cream/, 'Usually a dairy product.'],
  [/egg whites?|eggs?|yolks?|ovalbumin/, 'Egg ingredient.'],
  [/honey|honeycomb|bees ?wax|cera alba|cera flava|royal jelly|bee pollen|propolis|e901/, 'Produced by bees.'],
  [/carmine|carminic acid|cochineal|natural red 4|ci 75470|e120/, 'Insect-derived red coloring.'],
  [/shellac|confectioners glaze|e904/, 'Glaze from lac insects.'],
  [/gelatine?|e441|collagen|elastin|keratin/, 'Typically derived from animal tissue.'],
  [/tallow|tallowate|lard|lardate|suet|animal fats?|bone broth|bone char/, 'Animal fat or bone derivative.'],
  [/beef|pork|chicken|turkey|mutton|lamb|veal|venison|bacon|ham|meat|poultry/, 'Meat or poultry.'],
  [/fish|anchov(?:y|ies)|sardines?|salmon|tuna|cod liver oil|oysters?|clams?|shrimp|prawns?|crab|lobster|krill|shellfish|isinglass/, 'Fish, shellfish or a derivative.'],
  [/merino wool|wool|merino|lambswool|cashmere|mohair|angora|alpaca|lanolin|woolwax|adeps lanae|woolmark/, 'Animal fleece, hair or wool wax.'],
  [/silk|sericin|fibroin/, 'Usually obtained from silkworms.'],
  [/leather|suede|nubuck|cowhide|sheepskin|lambskin|goatskin|calfskin|shearling|fur/, 'Animal hide or fur.'],
  [/down|feathers?/, 'Usually collected from birds.'],
];
const variable = [
  [/glycerin(?:e)?|glycerol|glyceryl stearate|stearic acid|(?:magnesium |calcium |sodium )?stearate|e422|e570/, 'Fat sources can vary. Ask whether the source is plant, synthetic or animal.'],
  [/mono (?:and |or )?diglycerides?|(?:mono|di)glycerides?|e471|e472[a-f]?|lecithin|e322/, 'Check the source of this emulsifier.'],
  [/vitamin d ?3|cholecalciferol|d3/, 'D3 can come from wool wax or a non-animal source such as lichen.'],
  [/natural flavou?r(?:s|ings?)?|enzymes?|rennet|l ?cysteine|e920|e627|e631|e635|disodium inosinate|disodium guanylate/, 'The label needs to specify the source or production method.'],
  [/squalene|squalane|retinol|omega 3|glycerides?|albumin|chitosan|hyaluronic acid/, 'Animal and non-animal sources are possible.'],
];
const vocabulary = [...animal, ...variable].map(([pattern, reason], index) => ({
  regex:new RegExp('\\b(?:' + pattern.source + ')\\b', 'g'), reason, mixed:index >= animal.length,
}));

function normalize(text) {
  return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[\u2010-\u2015\u2212-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/\be\s+(?=\d{3}\b)/g, 'e').replace(/\bci\s*75470\b/g, 'ci 75470')
    .replace(/\bmono\s*[&/]\s*di/g, 'mono and di').trim();
}

// A property of the upper, filling or one ingredient is not a product claim.
function findClaim(text, ambiguous) {
  const denied = /\b(?:(?:not |isnt |never |non ?)(?:suitable for |for |certified |100 ?% )?(?:a |all )?|unsuitable for )vegans?\b|\bvegan *: *no\b/;
  if (denied.test(text)) {
    ambiguous.set('not vegan', 'The label negates or limits a vegan claim. Check with the maker.');
    return '';
  }
  const scoped = /\bvegan (?:friendly )?(?:faux |synthetic |pu )?(?:leather|suede|fur|wool|silk|cashmere|down|fill|lining|uppers?|trim|glue|fabrics?|materials?|ingredients?|collagen|keratin|glycerine?|d3|protein|milk|butter|cheese|egg|honey|options?|alternative|diet|version|recipes?|collection|range)\b/g;
  const product = text.replace(scoped, ' ')
    .replace(/\b(?:upper|lining|trim|sole|glue|filling|insulation) *(?::|is) *(?:100 ?% )?vegan\b/g, ' ')
    .replace(/\b(?:may be|might be|possibly|is it|are these|made with|contains?|with|for) vegan\b|\bvegan *\?/g, ' ');
  return product.match(/\b(?:certified vegan|vegan certified|suitable for vegans|100 ?% vegan|vegan friendly|vegan)\b/)?.[0] || '';
}

function removeLookalikes(text) {
  return text
    .replace(/\b(?:made|manufactured|produced|knit|woven|printed) in turkey\b|\bcountry of origin *:? *turkey\b/g, ' ')
    .replace(/\bsilk (?=(?:unsweetened |organic )?(?:soy|almond|oat|coconut|cashew))/g, ' ')
    .replace(/\b(?:body|lip|cocoa|cacao|shea|mango|peanut|almond|cashew|hazelnut|nut|seed|sunflower|apple|pumpkin|pistachio|walnut|coconut|macadamia|soy|cookie|avocado) butter\b/g, ' ')
    .replace(/\b(?:coconut|oats?|soya?|almond|nut|cashew|hazelnut|rice|pea|hemp|quinoa|flax|macadamia|plant|non dairy|dairy free)(?: based)? (?:milk|yogh?urt|cheese|(?:ice |whipped |whipping |heavy whipping |heavy |sour )?cream|butter|kefir)\b/g, ' ')
    .replace(/\b(?:cotton|wood|stone|rock|mineral|steel|glass) wool\b|\b(?:corn|art|bamboo|soy) silk\b/g, ' ')
    .replace(/\b(?:button|turn|lay|pull|cool|slow|break|zip|upside|wipe|rinse|face|fold|alternative) down\b|\bdown (?:alternatives?|payment|the|to|for|on|and out)\b/g, ' ')
    .replace(/\b(?:non dairy|milk thistle|milk of magnesia|butter beans?|butter lettuce|oyster mushrooms?|meat substitutes?|egg replacers?|fruit leather|honey locust)\b/g, ' ')
    .replace(/\b(?:leather|suede|fur|wool|silk|cashmere|down|milk|cheese|egg|meat|honey) (?:like|style|alternatives?|substitutes?|replacements?)\b/g, ' ');
}

// Source qualifiers must be adjacent. "Vegetable oil, glycerin" tells us
// nothing about the glycerin. Don't carry a qualifier to the next item.
const plantBefore = /\b(?:plant|vegetable|vegetal|microbial|fungal|bacterial|synthetic|soy|soya|sunflower|rapeseed|corn|coconut|olive|lichen|algal|algae|yeast|palm|rice|pea)(?: (?:based|derived|sourced|origin))? $/;
const plantAfter = /^ *(?:[([] *(?:(?:derived |sourced )?from )?|(?:derived |sourced )?from )(?:plants?|vegetable|vegetal|microbial|synthetic|soy|soya|sunflower|coconut|palm|olive|lichen|algae|algal|yeast)\b/;
const substitute = /\b(?:vegan|vegan friendly|faux|synthetic|artificial|imitation|mock|veggie|plant based|plant derived|non animal|animal free|fermentation derived|precision fermented) $/;
const fauxMaterial = /\b(?:pu|pvc|polyurethane|plastic|cactus|mushroom|pineapple|apple|microfiber|polyester|recycled polyester|bamboo) $/;
const animalOrigin = /\b(?:animal|bovine|porcine|ovine|chicken|fish|shark|beef|pork)(?: (?:based|derived|sourced|origin))? $/;
const animalAfter = /^ *(?:[([] *(?:from )?|from )(?:animals?|bovine|porcine|ovine|fish|shark)\b/;
const exclusion = /\b(?:no(?: added)?|without|free (?:of|from)|excludes?) *:? *$/;
const listContinuation = /^(?: (?:products?|solids?|powder|protein))?[\s,/&]*(?:(?:soy|soya|gluten|wheat|nuts?|peanuts?|sesame)[ ,/&]+)*(?:(?:or|and) )?$/;
const freeSuffix = /^ (?:protein |powder |products? )?(?:(?:and |or |& |\/ *)[a-z]+ )?free\b/;

function matchesIn(part) {
  const matches = [];
  for (const {regex, reason, mixed} of vocabulary) {
    for (const {0:term, index} of part.matchAll(regex)) {
      matches.push({term, index, end:index + term.length, reason, mixed});
    }
  }
  return matches.sort((a, b) => a.index - b.index);
}

function inspect(part, trace, hits, ambiguous, traces) {
  const words = matchesIn(part);
  let previous = 0, excluded = false;
  for (const match of words) {
    const {index, end, term, reason, mixed} = match;
    const before = part.slice(Math.max(0, index - 70), index);
    const after = part.slice(end, end + 70);
    const between = part.slice(previous, index);
    previous = end;
    excluded = exclusion.test(before) || (excluded && listContinuation.test(between));
    if (excluded || freeSuffix.test(after)) continue;
    // The bare word also names a cosmetic or color. Require a list entry.
    if (term === 'cream' && (!/[(:,] *$/.test(before) || !/^(?: *[(),]| *$)/.test(after))) continue;
    if (substitute.test(before) || (/^(?:leather|silk|suede|fur|down|wool)$/.test(term) && fauxMaterial.test(before))) continue;
    if (mixed && (plantBefore.test(before) || plantAfter.test(after))) continue;
    if (trace) traces.add(term);
    else if (mixed && (animalOrigin.test(before) || animalAfter.test(after))) hits.set(term, 'The label specifies an animal source.');
    else if (mixed) ambiguous.set(term, reason);
    else hits.set(term, reason);
  }
}

// End advisory text at a new statement or explicit list heading, even on the
// same OCR line. Positive "contains" is distinct from "may contain".
const warning = /\b(?:may (?:also )?contain(?: traces? of)?|(?:possible )?traces? of|(?:made|manufactured|packaged|processed|packed|produced) (?:in|on|at|using) (?:a |the |shared |same )*(?:facility|factory|plant|line|equipment)|shared (?:facility|equipment|line))\b/g;
const reset = /\b(?:ingredients?|contains?|composition|materials?|made with|lining|filling|shell|upper|but)\b/g;
const asEvidence = map => Array.from(map, ([term, reason]) => ({term, reason}));

export function assessVegan(text) {
  const label = typeof text === 'string' ? normalize(text) : '';
  const hits = new Map(), ambiguous = new Map(), traces = new Set();
  const claim = findClaim(label, ambiguous);
  const sections = removeLookalikes(label)
    .replace(/\b(?:does not|do not|doesnt) contain\b/g, 'without')
    .replace(warning, '\u0001')
    .replace(reset, '\u0002')
    .split(/([.!?;|\u0001\u0002])/);
  let trace = false;
  for (const section of sections) {
    if (section === '\u0001') trace = true;
    else if (/^[.!?;|\u0002]$/.test(section)) trace = false;
    else inspect(section.replace(/\s+/g, ' '), trace, hits, ambiguous, traces);
  }
  const status = hits.size ? 'animal' : ambiguous.size ? 'uncertain' : claim ? 'claimed' : 'unknown';
  return {status, hits:asEvidence(hits), ambiguous:asEvidence(ambiguous), traces:[...traces], claim};
}
