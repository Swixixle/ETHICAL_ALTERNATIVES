import {checkLabel,liveLabels,sampleLabels} from './veganScan.js';
import {ingredientNotes} from './labelIngredients.js';
import {materialNotes,originNotes,printedCodes} from './labelMaterials.js';
import {supplementNotes,menuNotes} from './labelContext.js';
import {findBrands} from './scanMatch.js';

export const modes={
 company:{label:'Company',title:'Who’s behind it?',guide:'Show a brand name, logo or manufacturer label.'},
 vegan:{label:'Vegan',title:'Is it vegan?',guide:'Show the ingredients, fabric tag or vegan statement.'},
 ingredients:{label:'Ingredients',title:'What’s in it?',guide:'Show the ingredient list, warnings, supplement facts or a menu item.'},
 materials:{label:'Materials',title:'What’s it made of?',guide:'Show the fabric percentages, lining, origin and care instructions.'}
};
export const samples={
 ...sampleLabels,
 Cookies:'OAT COOKIES\nIngredients: oats, wheat flour, palm oil, sodium caseinate, soy lecithin. May contain peanuts and sesame.',
 'Care tag':'BLACK SWEATSHIRT\nBody: 65% recycled polyester 35% cotton\nMade in Portugal\nMachine wash cold. Do not bleach. Tumble dry low.',
 'Face wash':'FOAMING FACE WASH\nIngredients: water, sodium laureth sulfate, glycerin, parfum, methylparaben.',
 Soap:'BAR SOAP\nIngredients: sodium tallowate, water, parfum.',
 Supplement:'Supplement Facts\nServing size: 2 capsules\nProprietary blend 550 mg\nOther ingredients: gelatin.',
 Wine:'RED WINE\nCabernet Sauvignon. 13% alcohol by volume.',
 Menu:'Dinner menu\nPasta with pesto sauce, roasted tomatoes and seasonal vegetables.',
 Doritos:'DORITOS\nNacho cheese tortilla chips',
 Converse:'CONVERSE\nBlack sneakers\nUpper: leather. Made in Vietnam.',
 'UPC example':'HAMPTON BAY HALWIN 52-INCH CEILING FAN\nUPC 840059614922'
};
export const examplesByMode={
 company:['Converse','Doritos','UPC example'],vegan:['Chocolate','Hoodie','Shampoo','Oat drink','Menu','Wine'],
 ingredients:['Cookies','Face wash','Soap','Oat drink','Supplement','Menu','Wine'],materials:['Care tag','Hoodie','Converse']
};
export const rules={
 strict:'Strict vegan',palm:'Palm oil',fragrance:'Fragrance',milk:'Milk',gluten:'Gluten grains',
 peanut:'Peanuts','tree-nuts':'Tree nuts',soy:'Soy',sesame:'Sesame',egg:'Egg',fish:'Fish',shellfish:'Shellfish'
};
const storageKey='ethicalalt.label-profile.v1';
export function validRules(values){
 return Array.isArray(values)?Object.keys(rules).filter(k=>values.includes(k)):[];
}
export function readRules(store){
 try{return validRules(JSON.parse((store||window.localStorage).getItem(storageKey)))}catch{return []}
}
export function writeRules(values,store){
 try{
  const prefs=validRules(values),target=store||window.localStorage;
  if(prefs.length)target.setItem(storageKey,JSON.stringify(prefs));
  else target.removeItem(storageKey);
  return true;
 }catch{return false}
}

function testingNote(text){
 const statement=text.match(/\b(?:cruelty[ -]free|not tested on animals|no animal testing)\b/i)?.[0];
 if(statement&&!/\b(?:not|never|isn['’]?t) (?:certified )?cruelty[ -]free\b/i.test(text))
  return 'Label wording “'+statement+'” · supplier practices unverified';
 return 'Unverified';
}

export function interpret(result,profiles=[],detected='',mark=''){
 const {text}=result;
 const heading=text.split(/\b(?:ingredients?|contains?|materials?|nutrition facts|supplement facts|drug facts)\b/i)[0].slice(0,250);
 const matches=findBrands(profiles,heading).filter(p=>p.level!=='possible');
 const brand=result.brand||(matches.length===1?matches[0].name:'');
 // Neither a logo nor a barcode is evidence of what the item contains.
 const codes=[...new Set([...printedCodes(text),...printedCodes(detected)])];
 const ingredients=ingredientNotes(text);
 const additional=[...result.analysis.hits,...result.analysis.ambiguous].filter(n=>
  n.term!=='not vegan'&&!ingredients.some(i=>!i.trace&&i.term.includes(n.term)));
 const materials=materialNotes(text);
 const origin=originNotes(text).filter(n=>n.key!=='upc'||!codes.length);
 const supplement=supplementNotes(text);
 return {...result,brand,mark:brand?'':mark,codes,ingredients,additional,materials,origin,supplement,
  menu:supplement.length?[]:menuNotes(text),testing:testingNote(text)};
}
export function labelResult(text,profiles,detected,mark){
 return interpret(checkLabel(text),profiles,detected,mark);
}
export function priorities(result,prefs){
 const rows=result.ingredients.filter(x=>prefs.includes(x.key)).map(x=>({
  label:rules[x.key]+(x.trace?' · possible traces':' · label term'),detail:x.term
 }));
 if(prefs.includes('strict')){
  const {hits,ambiguous,claim}=result.analysis;
  const detail=hits.length?'Animal terms · '+hits.map(a=>a.term).join(', '):
   ambiguous.length?'Check the source · '+ambiguous.map(a=>a.term).join(', '):
    claim?'Label claims vegan. Processing and animal testing remain unverified.':
     'Vegan ingredients, processing and animal testing remain unverified.';
  rows.unshift({label:'Strict vegan',detail});
 }
 return rows;
}
// Use a short printed heading only in the shopper's local, previewable message.
// Omit codes, addresses, personal details, claims and arbitrary long OCR lines.
export function makerQuestion(result){
 const terms=result.analysis.ambiguous.map(a=>a.term).filter(t=>t!=='not vegan');
 const head=result.text.split(/[\n:;]|\b(?:ingredients?|contains?|composition|materials?|allergens?|nutrition facts|made in|may contain)\b/i)[0].trim();
 const extra=head.toLowerCase().replace(result.item,'').replace((result.brand||'').toLowerCase(),'').trim();
 const title=result.item&&head.toLowerCase().includes(result.item)&&head.length<=65&&
   (!extra||extra.split(/\s+/).every(w=>/^(?:organic|foaming|clarifying|moisturizing|gentle|solid|dry|dark|unscented|original|coconut|vanilla|mint|sensitive|daily|bar|free|fragrance)$/.test(w)))?head:'';
 let item=title||result.item||'this product';
 if(result.brand&&!item.toLowerCase().includes(result.brand.toLowerCase()))item=result.brand+' '+item;
 const about='Hi, I’m checking '+item+'. ';
 if(terms.length)return about+'Could you confirm the source of '+terms.join(' and ')+' in the current formula? Are any animal-derived inputs or processing aids used? Thank you!';
 return about+'Could you confirm whether any animal-derived materials or processing aids are used, and whether you or your suppliers test ingredients or finished products on animals? Thank you!';
}

// Additional statements on these two exact listing pages, reviewed 2026-12-27.
// Used only after the existing dated vegan receipt, SKU and stock checks pass.
const listingNotes={
 'dr-bronners:baby-unscented-pure-castile-bar-soap':{
  note:'The maker describes this bar as fragrance-free and lists organic palm oil.',without:['fragrance']},
 'ethique:clarifying-shampoo-bar':{
  note:'The maker lists a citrus scent, orange peel oil and sodium coco-sulfate.',without:[]}
};
export function profileOption({product,proof},prefs){
 const extra=listingNotes[product.sku_id];
 const personal=prefs.filter(k=>k!=='strict');
 // Do not infer absence from incomplete product descriptions. Never use
 // a vegan statement to clear a selected allergen or a trace warning.
 if(['food','household'].includes(product.category)&&personal.some(k=>!extra?.without.includes(k)))return;
 return {product,proof,note:extra?.note};
}
export function codeNotices(codes,snapshot){
 if(!Array.isArray(snapshot?.notices)||!codes.length)return [];
 const keys=new Set(codes.map(c=>c.padStart(14,'0')));
 return snapshot.notices.filter(r=>Array.isArray(r?.upcs)&&/^https:\/\/(?:www\.)?cpsc\.gov\//i.test(r.url)&&
  r.upcs.some(c=>typeof c==='string'&&/^\d{12,14}$/.test(c)&&keys.has(c.padStart(14,'0'))));
}

// Different lenses need different stopping signals. Switching lenses keeps the
// camera alive but starts a fresh evidence count for the selected lens.
export function liveLens(profiles){
 let read;
 let last='',times=0,lastMode='';
 return (text,mode,view='',code='',mark='')=>{
  if(mode!==lastMode){
   read=liveLabels({protectClaim:mode==='vegan'});
   lastMode=mode;last='';times=0;
  }
  const current=read(text,view);
  if(!text.trim()&&!code&&!mark)return {done:false};
  const base=mode==='company'?checkLabel(text):current.result&&text.trim()?current.result:checkLabel('');
  const r=interpret(base,profiles,code,mark);
  const panel=mode==='materials'?r.materials:mode==='ingredients'?[...r.ingredients,...r.additional,...r.supplement,...r.menu]:[];
  let key=mode==='company'?(r.brand||r.mark):panel.map(n=>[n.key,n.term,n.trace].join(' ')).join('|');
  if(!key&&mode!=='vegan')key=r.origin.map(n=>n.key+n.term).join('|');
  if(!key&&r.codes.length)key=r.codes.join(',');
  if(!key&&mode==='ingredients'&&r.panel)key='unrecognized panel '+text.replace(/\s+/g,' ').trim().toLowerCase();
  if(!key&&mode==='vegan'&&r.menu.length)key=r.menu.map(n=>n.key).join('|');
  times=key&&lastMode===mode&&last===key?times+1:1;
  last=key;
  return {result:r,done:(mode==='vegan'&&current.done)||!!key&&times>=2};
 };
}
