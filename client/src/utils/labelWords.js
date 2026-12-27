// A small vocabulary for labels with a second language. Translate entire
// qualifiers before individual nouns. Keep OCR text untouched for correction.
export const wordSources=[
 {label:'FDA · Spanish food labels',url:'https://www.fda.gov/consumers/articulos-para-el-consumidor-en-espanol/tiene-alergias-los-alimentos-lea-la-etiqueta'},
 {label:'CFIA · French allergen wording',url:'https://inspection.canada.ca/fr/inspecter-proteger/articles/conseils-lire-etiquettes-produits-ali'},
 {label:'EU · textile fiber names',url:'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=celex%3A32011R1007'}
];
const phrases=[
 ['may contain','puede contener|puede contener trazas de|peut contenir|peut contenir des traces de|trazas de|traces de'],
 ['contains','contiene|contient'],['ingredients','ingredientes|ingredientes activos'],
 ['without','sin|sans|libre de|ne contient pas|no contiene|ne contient pas de|exempt de'],
 ['not vegan','no apto para veganos|no apta para veganos|no es vegan|no es vegano|no es vegana|no vegano|no vegana|non vegane|non vegan|pas vegan|pas vegane'],
 ['oat milk','leche de avena|lait d avoine'],['soy milk','leche de soja|leche de soya|lait de soja|lait de soya'],
 ['coconut milk','leche de coco|lait de coco'],['almond milk','leche de almendra|leche de almendras|lait d amande|lait d amandes'],
 ['cocoa butter','manteca de cacao|beurre de cacao'],['shea butter','manteca de karite|beurre de karite'],
 ['peanut butter','mantequilla de mani|beurre d arachide|beurre d arachides'],
 ['milk','leche|lait|lait en poudre|leche en polvo'],['butter','mantequilla|beurre'],
 ['whey','suero de leche|lactosuero|lactoserum|petit lait'],['casein','caseina|caseine'],['lactose','lactosa'],
 ['milk','productos lacteos|produits laitiers'],['cheese','queso|fromage'],['egg','huevo|huevos|oeuf|oeufs'],
 ['wheat','trigo|ble'],['soy','soja'],['almond','almendra|almendras|amande|amandes'],
 ['peanut','cacahuate|cacahuates|cacahuete|cacahuetes|mani|arachide|arachides'],['sesame','ajonjoli|sesamo'],
 ['fish','pescado|poisson|poissons'],['shellfish','mariscos|crustaces'],['honey','miel'],['gelatin','gelatina|gelatine'],
 ['palm oil','huile de palme|aceite de palma'],['fragrance','fragancia'],['glycerin','glicerina|glycerine'],
 ['natural flavors','aromas naturales|aromes naturels|saborizantes naturales'],
 ['composition','composicion'],['cotton','coton|algodon'],['polyester','poliester'],['wool','lana|laine'],
 ['silk','soie|seda'],['leather','cuero|cuir'],['elastane','elastano|elasthanne'],['lining','forro|doublure'],
 ['recycled polyester','poliester reciclado|polyester recycle'],['organic cotton','algodon organico|coton biologique'],
 ['made in','hecho en|fabrique en|fabricado en'],['assembled in','ensamblado en|assemble en'],
 ['distributed by','distribuido por|distribue par']
];
const gloss=new Map(phrases.flatMap(([meaning,words])=>words.split('|').map(word=>[word,meaning])));
const keys=[...gloss.keys()].sort((a,b)=>b.length-a.length);
const pattern=new RegExp('\\b(?:'+keys.join('|')+')\\b','gi');
const signal=/\b(?:ingredients|ingredientes|contiene|contient|contener|contenir|lait|leche|cuir|cuero|soie|seda|huevo|miel|beurre|arachides?|cacahuetes?|sin|sans|composicion|coton|algodon|laine|lana|poliester|glicerina|peut|trazas|huevos?|oeufs?|trigo|soja|fabricado|hecho|fabrique|no (?:(?:es )?vegan[oa]?|apt[oa])|pas vegane?|non vegane?)\b/i;
export function labelWords(raw){
 const original=String(raw||'').slice(0,10000);
 const flat=original.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/œ/gi,'oe').replace(/[’']/g,' ');
 if(!signal.test(flat))return {text:original,glosses:[]};
 const terms=new Map();
 const text=flat.replace(/[ \t]+/g,' ').replace(/\b(isn|doesn|don|can) t\b/gi,"$1't").replace(pattern,match=>{
  const meaning=gloss.get(match.toLowerCase());
  if(!terms.has(meaning))terms.set(meaning,match);
  return meaning;
 }).replace(/\b(without|may contain|contains) (?:de |des |du |d )?/gi,'$1 ')
  .replace(/\bni (?:d |de |des |du )?(?=milk|egg|peanut|soy|sesame|wheat|fish|almond|butter|honey|cheese|casein|whey)/gi,'and ')
  .replace(/\b(milk|egg|peanut|soy|sesame|wheat|fish|almond) (?:et|ou|y|o) (?=milk|egg|peanut|soy|sesame|wheat|fish|almond)/gi,'$1 and ');
 if(!terms.size)return {text:original,glosses:[]};
 return {text,glosses:[...terms].map(([meaning,word])=>({meaning,word}))};
}

export function openQualifier(text){
 return /\b(?:may (?:also )?contain|traces? of|free (?:of|from)|without)(?:\s+(?:de|des|du|d|traces|trazas))?\s*[:,-]?\s*$/i.test(text);
}
