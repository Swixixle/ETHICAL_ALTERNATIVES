// This is a glossary of English label terms. It cannot establish ingredient
// absence, exposure, certification or whether a product is safe for anyone.
export const ingredientSources = [
  {label:'FDA · food allergen names and warnings', url:'https://www.fda.gov/consumers/consumer-updates/have-food-allergies-read-label'},
  {label:'GOV.UK · allergens and precautionary wording', url:'https://www.gov.uk/understanding-food-labelling/allergen-labelling'},
  {label:'FDA · gluten and grains', url:'https://www.fda.gov/consumers/consumer-updates/gluten-free-means-what-it-says'},
  {label:'FDA · fragrance and preservatives', url:'https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics'},
  {label:'FDA · parabens', url:'https://www.fda.gov/cosmetics/cosmetic-ingredients/parabens-cosmetics'},
  {label:'FDA · phthalates', url:'https://www.fda.gov/cosmetics/cosmetic-ingredients/phthalates-cosmetics'},
  {label:'COSMILE Europe · sodium lauryl sulfate', url:'https://cosmileeurope.eu/inci/detail/14906/sodium-lauryl-sulfate/'},
  {label:'COSMILE Europe · sodium laureth sulfate', url:'https://cosmileeurope.eu/inci/detail/14857/sodium-laureth-sulfate/'},
  {label:'WWF · palm and palm kernel oil', url:'https://www.wwf.org.uk/updates/8-things-know-about-palm-oil'},
];

// Match the named food or substance, not recipes, manufacturing guesses or
// unspecified sources (e.g. lecithin, natural flavors, vegetable oil, flour).
const glossary = [
  ['milk', /milk(?: protein)?|buttermilk|milkfat|butterfat|butter|dairy|ghee|cheese|yogh?urt|(?:heavy whipping |heavy |sour |whipped |whipping )?cream|whey|caseins?|(?:(?:calcium|sodium|potassium) )?caseinates?|lactalbumin|lactoglobulin|lactose/,
    'Milk-related wording. Whey and casein are milk proteins. Lactose is milk sugar.'],
  ['egg', /egg (?:whites?|yolks?)|eggs?|ovalbumin|ovomucoid/,
    'Egg-related wording. Ovalbumin and ovomucoid are egg white proteins.'],
  ['gluten', /gluten|wheat|barley|rye|spelt|durum|triticale|farro|khorasan|kamut/,
    'Names gluten or a grain that naturally contains it. Processing matters and the wording alone gives no gluten level.'],
  ['peanut', /peanuts?|groundnuts?|arachis oil/,
    'Peanuts are legumes. Groundnut and arachis oil are also peanut terms.'],
  ['tree-nuts', /tree nuts?|almonds?|cashews?|hazelnuts?|pecans?|pistachios?|macadamias?|brazil nuts?|walnuts?|filberts?|pine nuts?/,
    'Names a tree nut or the tree nut category. Peanuts are listed separately.'],
  ['soy', /soya?(?: ?beans?)?|tofu|edamame/,
    'Soybean-related wording. Tofu and edamame are common soy foods.'],
  ['sesame', /sesame|tahini|benne seeds?/,
    'Sesame-related wording. Tahini is usually sesame paste.'],
  ['fish', /fish|anchov(?:y|ies)|salmon|sardines?|tuna|cod|pollock|haddock|tilapia|trout|mackerel|bonito|halibut/,
    'Fish-related wording. Shellfish are listed separately.'],
  ['shellfish', /shellfish|crustaceans?|mollus[ck]s?|shrimp|prawns?|crabs?|lobsters?|crayfish|crawfish|oysters?|clams?|scallops?|mussels?|squid|octopus|krill/,
    'Shellfish wording, including crustaceans or mollusks.'],
  ['fragrance', /fragrances?|parfums?|perfumes?/,
    'A scent mixture can be listed under one name. Its individual ingredients may be undisclosed.'],
  ['sulfates', /sodium (?:lauryl(?: ether)?|laureth|dodecyl) sul(?:f|ph)ate|sls|sles/,
    'SLS and SLES are cleansing agents that help lift oils and create foam.'],
  ['phthalates', /(?:diethyl|dibutyl|dimethyl|diethylhexyl|bis\(2 ethylhexyl\)) ?phthalate|dehp|dbp|dep|dmp/,
    'Names or abbreviations used for phthalates. Their roles can include solvents and plasticizers.'],
  ['preservatives', /(?:methyl|ethyl|propyl|butyl|isopropyl|isobutyl) ?paraben|parabens?|phenoxyethanol|methyl(?:chloro)?isothiazolinone|(?:imidazolidinyl|diazolidinyl) urea|dmdm hydantoin|sodium benzoate|potassium sorbate/,
    'Commonly used to slow microbial growth. The label term alone gives no concentration.'],
  ['palm', /palm (?:kernel |fruit )?oils?|elaeis guineensis (?:\(palm\) )?(?:kernel |fruit )?oil/,
    'Palm fruit or kernel oil is named. Check the maker’s sourcing information separately.'],
].map(([key, pattern, reason]) => ({key, regex:new RegExp('\\b(?:' + pattern.source + ')\\b', 'g'), reason}));

function clean(text) {
  return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[\u2010-\u2015\u2212-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/\band\/or\b/g, 'or').replace(/(?:\d|¢) *dep\b/g, ' ')
    // Retain the actual plant, e.g. almond in almond milk or peanut in peanut butter.
    .replace(/\b(coconut|oats?|soya?|almond|peanut|nut|cashew|hazelnut|walnut|pecan|pistachio|rice|pea|hemp|flax|macadamia|plant)(?: based)? ?(?:milk|butter|yogh?urt|cheese|(?:whipped |whipping |sour )?cream)\b/g, '$1')
    .replace(/\b(?:seed|sunflower|body|lip|cocoa|cacao|shea|mango|apple|pumpkin|avocado|cookie) butter\b/g, ' ')
    .replace(/\b(?:non dairy|dairy free|plant based|vegan|imitation|faux)(?: (?:egg|milk|cheese|butter|yogh?urt|fish|shrimp|(?:whipped |whipping |sour )?cream))?\b/g, ' ')
    .replace(/\b(?:butter beans?|butter lettuce|milk thistle|milk of magnesia|egg replacers?|egg substitutes?|oyster mushrooms?|wheat grass|buck wheat|glutinous rice|corn gluten|non gluten)\b/g, ' ');
}

// Advisory text can wrap over several OCR lines. Stop it at a new statement
// or fresh list heading, including a direct "Contains" on the same line.
const warning = /\b(?:may (?:also )?contain(?: traces? of)?|(?:possible )?traces? of|(?:made|manufactured|packaged|processed|packed|produced) (?:in|on|at|using) (?:a |the |shared |same )*(?:\w+ free )?(?:facility|factory|plant|line|equipment)|shared (?:facility|equipment|line)|not suitable for (?:those|people) with)\b/g;
const newList = /\b(?:ingredients?(?! *,)|contains?|made with|but|also includes?)\b/g;
const negative = /\b(?:(?:no|zero|without|excludes?|free (?:of|from))\b|0 ?%) *:? *(?:any )?(?:added )?(?:synthetic |artificial |natural |hydrogenated )?/;
// Keep the scope of an exclusion across common unnamed categories without
// equating e.g. "sulfates" with the specific surfactants SLS and SLES.
const linked = /^(?: (?:ingredients?|derivatives?|products?|powder|oil))?[ ,/&]*(?:(?:nuts|phthalates|sul(?:ph|f)ates|colors|dyes|preservatives|mineral oils?|petrolatum)[ ,/&]+)*(?:(?:and|or) *)?$/;
const trailingFree = /^ *(?:products? |proteins? |powder |seeds? |oil )?free\b/;

function mentions(section) {
  const matches = [];
  for (const {key, regex, reason} of glossary) {
    for (const {index, 0:term} of section.matchAll(regex)) {
      if (term === 'cream' && (!/[(:,] *$/.test(section.slice(Math.max(0, index - 4), index)) ||
        !/^(?: *[(),]| *$)/.test(section.slice(index + term.length, index + term.length + 4)))) continue;
      matches.push({key, term, reason, index, end:index + term.length});
    }
  }
  matches.sort((a,b) => a.index - b.index);
  // Resolve "no milk or eggs" forward and "milk and egg free" backward.
  let previous;
  for (const m of matches) {
    const prefix = section.slice(Math.max(0, m.index - 65), m.index);
    const phrases = prefix.split(negative);
    m.excluded = (phrases.length > 1 && linked.test(phrases.at(-1))) ||
      (previous?.excluded && linked.test(section.slice(previous.end, m.index)));
    previous = m;
  }
  let next;
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    const between = next && section.slice(m.end, next.index);
    m.freeList = next?.free && (/^(?:,? (?:and|or) | *[&/] *)$/.test(between) ||
      (next.freeList && /^ *, *$/.test(between)));
    m.free = trailingFree.test(section.slice(m.end, m.end + 30)) || m.freeList;
    next = m;
  }
  return matches.filter(m => !m.excluded && !m.free);
}

export function ingredientNotes(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const sections = clean(text)
    .replace(/\b(?:does not|do not|doesnt) contain\b/g, 'without')
    .replace(warning, '\u0001').replace(newList, '\u0002')
    .split(/([.!?;|\u0001\u0002])/);
  const notes = new Map();
  let trace = false;
  for (const section of sections) {
    if (section === '\u0001') trace = true;
    else if (/^[.!?;|\u0002]$/.test(section)) trace = false;
    else if (section.trim()) {
      for (const {key, term, reason} of mentions(section)) {
        const id = key + ':' + trace;
        if (!notes.has(id)) notes.set(id, {key, terms:new Set(), reason, trace});
        notes.get(id).terms.add(term);
      }
    }
  }
  return Array.from(notes.values(), ({key, terms, reason, trace}) => ({
    key, term:[...terms].join(', '), reason, trace,
  }));
}
