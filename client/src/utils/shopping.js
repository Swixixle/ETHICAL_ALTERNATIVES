import {suggestedItem} from './scanMatch.js';
import {suggestions} from './scanCatalog.js';
import {ownershipEvidence} from './ownershipEvidence.js';
import {isAmbiguous,sourcedBrand} from './companyCheck.js';

// A brand alone gives an example category only. Never infer fiber content,
// color, a specific model or a supplier from a logo.
const examples=new Map(Object.entries({
  'Nike':'sneakers','Converse':'sneakers','Jordan Brand':'sneakers',
  'Tide':'laundry detergent','Dawn dish soap':'dish soap','Dove (personal care)':'soap',
  'Pantene':'shampoo','Head & Shoulders':'shampoo','Herbal Essences':'shampoo',
  'Pepsi':'cola','Pepsi Zero Sugar':'cola','Coca-Cola':'cola','Diet Coke':'cola',
  'Doritos':'tortilla chips','Milka':'milk chocolate','Toblerone':'milk chocolate','Starbucks':'coffee'
}));
const words=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[’'\u0300-\u036f]/g,'')
  .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const tokens=ownershipEvidence.flatMap(entry=>[entry.brand,...entry.aliases]
 .filter(n=>!isAmbiguous(n)&&words(n).length>=4)
 .map(name=>({name:words(name),entry})));
const common=/^(?:tide|target|ring|audible|meta|equate|a new day|great value|all in motion|prime video|simple truth|up and up|favorite day)$/;
export function labelBrand(text){
 if(!text||isAmbiguous(text))return;
 const direct=sourcedBrand(text);
 if(direct)return direct;
 const value=' '+words(text.slice(0,400))+' ';
 const matches=tokens.filter(t=>value.includes(' '+t.name+' '));
 // A longer brand may contain a shorter one, as in Pepsi Zero Sugar.
 const longest=matches.filter(t=>!matches.some(m=>m.name.length>t.name.length&&(' '+m.name+' ').includes(' '+t.name+' ')));
 if(new Set(longest.map(t=>t.entry)).size!==1)return;
 const {entry,name}=longest[0];
 if(common.test(name)&&!(name==='tide'&&/\b(detergent|laundry|pods)\b/.test(value)))return;
 return entry;
}
export function shoppingLead(text,brand,chosenItem,policy){
 const entry=labelBrand(text);
 const raw=brand||entry?.brand||'';
 const name=/^starbucks(?: corporation)?$/i.test(raw)||/^starbucks(?: corporation)?$/i.test(text)?'Starbucks':raw;
 const typed=chosenItem??suggestedItem(text);
 const exact=words(text)===words(name)||sourcedBrand(text)?.brand===name||(name==='Starbucks'&&words(text)==='starbucks corporation');
 const recognizable=exact||/\b(doritos (?:nacho|cool ranch)|tide (?:original|pods|laundry)|pantene pro v)\b/.test(words(text));
 const example=!typed&&chosenItem==null&&recognizable&&examples.get(name);
 const item=typed||example||'';
 if(!item)return;
 // Strip unrelated OCR words from the item. Use the full label only to
 // exclude the same maker, never as a search term or an outbound URL.
 const product=suggestions(item,name+' '+text,policy,name)[0];
 if(product)return {item,product,example:!!example};
}
