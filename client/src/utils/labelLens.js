import {foodSignal,priceCue} from './foodIdentity.js';
import {checkLabel,liveLabels,sampleLabels} from './veganScan.js';
import {ingredientNotes} from './labelIngredients.js';
import {materialNotes,originNotes,printedCodes} from './labelMaterials.js';
import {supplementNotes,menuNotes} from './labelContext.js';
import {findBrands} from './scanMatch.js';
export {codeNotices} from './recallLens.js';
import {packageIds} from './recallLens.js';
import {labelWords,openQualifier} from './labelWords.js';

export const modes={
 company:{label:'Company',title:'Who’s behind it?',guide:'Show a brand name, logo or manufacturer label.'},
 food:{label:'Food',title:'Your grocery check',guide:'Show the front of the food package. Add the shelf tag for a price check.'},
 vegan:{label:'Vegan',title:'Is it vegan?',guide:'Show the ingredients, fabric tag or vegan statement.'},
 ingredients:{label:'Ingredients',title:'What’s in it?',guide:'Show the ingredient list, warnings, supplement facts or a menu item.'},
 materials:{label:'Materials',title:'What’s it made of?',guide:'Show the fabric percentages, lining, origin and care instructions.'}
};
export const samples={
 ...sampleLabels,
 'Co-op coffee':"DEAN'S BEANS\nOrganic coffee",
 'Coffee record':'STARBUCKS\nGround coffee',
 'Oats':'QUAKER OATS\nOld fashioned oats',
 'Store brand':'GREAT VALUE\nWhole milk\nDistributed by Walmart Inc.',
 'Organic eggs':'Organic eggs',
 'Ice cream':'BLUE BELL ICE CREAM',
 Cookies:'OAT COOKIES\nIngredients: oats, wheat flour, palm oil, sodium caseinate, soy lecithin. May contain peanuts and sesame.',
 Bilingual:'OAT COOKIES\nIngredientes: trigo, leche en polvo, aceite de palma. Puede contener trazas de cacahuates.',
 'Care tag':'BLACK SWEATSHIRT\nBody: 65% recycled polyester 35% cotton\nMade in Portugal\nMachine wash cold. Do not bleach. Tumble dry low.',
 'Face wash':'FOAMING FACE WASH\nIngredients: water, sodium laureth sulfate, glycerin, parfum, methylparaben.',
 Soap:'BAR SOAP\nIngredients: sodium tallowate, water, parfum.',
 Supplement:'Supplement Facts\nServing size: 2 capsules\nProprietary blend 550 mg\nOther ingredients: gelatin.',
 Wine:'RED WINE\nCabernet Sauvignon. 13% alcohol by volume.',
 Menu:'Dinner menu\nPasta with pesto sauce, roasted tomatoes and seasonal vegetables.',
 Doritos:'DORITOS\nNacho cheese tortilla chips',
 Converse:'CONVERSE\nBlack sneakers\nUpper: leather. Made in Vietnam.',
 'Food notice':'HOME RUN INN PIZZA\nUPC 031205051009\nLot 1ABB · EST. 18498-A',
 'Shampoo notice':'ORIBE SERENE SCALP DENSIFYING SHAMPOO\nUPC 840035231242',
 'UPC example':'HAMPTON BAY HALWIN 52-INCH CEILING FAN\nUPC 840059614922'
};
export const examplesByMode={
 food:['Co-op coffee','Coffee record','Oats','Store brand','Organic eggs','Ice cream','Doritos','Food notice'],
 company:['Converse','Doritos','UPC example','Food notice','Shampoo notice'],vegan:['Chocolate','Hoodie','Shampoo','Oat drink','Menu','Wine'],
 ingredients:['Cookies','Bilingual','Food notice','Face wash','Soap','Oat drink','Supplement','Menu','Wine'],materials:['Care tag','Hoodie','Converse']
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

// The apparel scanner also recognizes these names as logos. Keep an
// unambiguous printed heading available even without an ownership record.
const apparelBrands=['Adidas','Nike','Puma','Under Armour','Reebok','New Balance','Fila','The North Face'];
function apparelHeading(text,item){
 const title=text.split(/[\r\n]/,1)[0].trim().toLowerCase().replace(/[®™]/g,'');
 return apparelBrands.find(name=>title===name.toLowerCase()||item&&title.startsWith(name.toLowerCase()+' ')&&
   /\b(hoodie|sweatshirt|shirt|shoes|sneakers|jacket|shorts|pants|socks|leggings|boots|backpack)\b/.test(item));
}
export function interpret(result,profiles=[],detected='',mark=''){
 const {text}=result;
 const heading=text.split(/\b(?:ingredients?|contains?|materials?|nutrition facts|supplement facts|drug facts)\b/i)[0].slice(0,250);
 const matches=findBrands(profiles,heading).filter(p=>p.level!=='possible');
 const brand=result.brand||(matches.length===1?matches[0].name:apparelHeading(heading,result.item)||'');
 // Neither a logo nor a barcode is evidence of what the item contains.
 const detectedCode=printedCodes(detected)[0]||'';
 const codes=[...new Set([...printedCodes(text),...(detectedCode?[detectedCode]:[])])];
 const ingredients=ingredientNotes(text);
 const additional=[...result.analysis.hits,...result.analysis.ambiguous].filter(n=>
  n.term!=='not vegan'&&!ingredients.some(i=>!i.trace&&i.term.includes(n.term)));
 const materials=materialNotes(text);
 const origin=originNotes(text).filter(n=>n.key!=='upc'||!codes.length);
 const supplement=supplementNotes(text);
 return {...result,brand,detectedCode,boundary:openQualifier(text),mark:brand?'':mark,codes,ingredients,additional,materials,origin,supplement,
  menu:supplement.length?[]:menuNotes(text),testing:testingNote(text)};
}
export function labelResult(text,profiles,detected,mark){
 const raw=String(text||'').slice(0,10000);
 const translated=labelWords(raw);
 return {...interpret(checkLabel(translated.text),profiles,detected,mark),text:raw,glosses:translated.glosses};
}
export function correctLabel(previous,text,profiles){
 return labelResult(text,profiles,previous?.detectedCode);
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
// Different lenses need different stopping signals. Switching lenses keeps the
// camera alive but starts a fresh evidence count for the selected lens.
export function liveLens(profiles,adding=false,before){
 let read;
 let last='',times=0,lastMode='';
 return (text,mode,view='',code='',mark='')=>{
  if(mode!==lastMode){
   read=liveLabels({protectClaim:mode==='vegan'});
   lastMode=mode;last='';times=0;
  }
  const decoded=labelWords(text);
  const current=read(decoded.text,view);
  if(!text.trim()&&!code&&!mark)return {done:false,retry:true};
  const base=mode==='company'||mode==='food'?checkLabel(decoded.text):current.result&&text.trim()?current.result:checkLabel('');
  const r=interpret(base,profiles,code,mark);
  if(!r.conflict){
   r.text=text;
   r.glosses=decoded.glosses;
  }
  const panel=mode==='materials'?r.materials:mode==='ingredients'?[...r.ingredients,...r.additional,...r.supplement,...r.menu]:[];
  let key=mode==='food'?foodSignal(r,adding,before):mode==='company'?(r.brand||r.mark):panel.map(n=>[n.key,n.term,n.trace].join(' ')).join('|');
  // A partial shelf price must not confirm on the brand alone. Keep the
  // camera open for another frame, while still allowing a notice code.
  const unclearPrice=mode==='food'&&adding&&priceCue(text)&&!key;
  if(!key){
   const {plants,lots}=packageIds(text);
   key=[...plants,...lots].join('|');
  }
  if(!key&&!unclearPrice&&mode!=='vegan')key=r.origin.map(n=>n.key+n.term).join('|');
  if(!key&&r.codes.length)key=r.codes.join(',');
  if(!key&&mode==='ingredients'&&r.panel)key='unrecognized panel '+text.replace(/\s+/g,' ').trim().toLowerCase();
  if(!key&&mode==='vegan'&&r.menu.length)key=r.menu.map(n=>n.key).join('|');
  // On another side the most useful evidence can belong to a different
  // view. Keep the shopper's current view and accept repeated panel text.
  if(!key&&adding&&!unclearPrice&&(r.panel||r.ingredients.length||r.materials.length||r.supplement.length||
    r.origin.length||r.analysis.status!=='unknown'||r.brand||r.mark)){
   key='added '+(text.trim().replace(/\s+/g,' ').toLowerCase()||mark);
  }
  // A normal second (or third) confirming frame is part of one read.
  // A missing signal or discarded candidate causes an extra camera pass.
  const veganSignal=mode==='vegan'&&(r.panel||r.analysis.status!=='unknown');
  const doneVegan=mode==='vegan'&&current.done;
  const retry=!doneVegan&&(veganSignal?!!current.lostCandidate:!key||!!last&&last!==key);
  times=key&&lastMode===mode&&last===key?times+1:1;
  last=key;
  return {result:r,retry,done:doneVegan||!!key&&times>=2};
 };
}
