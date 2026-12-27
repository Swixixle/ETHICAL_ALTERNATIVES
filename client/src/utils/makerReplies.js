import {makerQuestion} from './labelLens.js';
import {productContext} from './veganScan.js';
import {assessVegan} from './veganLabel.js';
import {sourcedBrand} from './entityEvidence.js';
import {makerIdentity} from './makerLedger.js';

export const replyKey='ethicalalt.maker-replies.v1';
export const replyEvent='ethicalalt:maker-replies';
export const replyLimit=1200;
const unavailable='This browser couldn’t update your notes. Check local storage and try again.';

// Never persist the scanner result, even indirectly through a question heading.
// Rebuild a generic question from the public dictionaries alone.
function context(brand,item,candidates){
 const name=typeof brand==='string'?brand:'';
 brand=sourcedBrand(name)?.brand||makerIdentity(name)?.name||'';
 item=typeof item==='string'?productContext(item).item:'';
 const terms=[...new Set(candidates.filter(t=>typeof t==='string'&&t.length<=90&&t!=='not vegan'&&
   assessVegan(t).ambiguous.some(a=>a.term===t)))];
 const question=makerQuestion({brand,item:item||(brand?'product':''),text:'',analysis:{ambiguous:terms.map(term=>({term}))}});
 return {brand,item,terms,question};
}
export function replyContext(result){
 return context(result.brand,result.item,result.analysis.ambiguous.map(a=>a.term));
}
function sourceLink(input){
 if(!input.trim())return '';
 try{
  const url=new URL(input.trim());
  const path=decodeURIComponent(url.pathname);
  if(url.protocol==='https:'&&!url.username&&!url.password&&!path.includes('@')&&url.href.length<=2048)
   return url.origin+url.pathname;
 }catch{}
 throw new Error('Use a public https:// page without sign-in details, or leave the link blank.');
}
function noteText(value){
 const note=value.trim();
 if(!note||note.length>replyLimit)throw new Error('Add a short summary of the maker’s reply.');
 if(/@|https?:\/\/|www\.|(?:\d[\s.()+-]*){9}/i.test(note))
  throw new Error('Remove contact details, links and long numbers from the reply.');
 return note;
}

// Use the same allowlist on read and export. A modified storage record cannot
// introduce a verdict, arbitrary fields, or a link with a different protocol.
function safeRow(row){
 try{
  if(!/^[a-f0-9-]{36}$/i.test(row.id)||typeof row.id!=='string'||
     new Date(row.createdAt).toISOString()!==row.createdAt)return null;
  return {id:row.id,createdAt:row.createdAt,...context(row.brand,row.item,row.terms),
   reply:noteText(row.reply),source:sourceLink(row.source),reviewed:row.reviewed===true};
 }catch{return null;}
}
function load(store){
 const raw=(store??window.localStorage).getItem(replyKey);
 if(raw==null)return [];
 const rows=JSON.parse(raw).map(safeRow);
 if(rows.includes(null))throw new Error('Invalid reply');
 return rows;
}
export function readReplies(store){
 try{return load(store);}catch{return [];}
}
function change(update,store){
 try{
  const storage=store??window.localStorage;
  const rows=update?update(load(storage)):[];
  if(rows.length)storage.setItem(replyKey,JSON.stringify(rows));
  else storage.removeItem(replyKey);
 }catch{throw new Error(unavailable);}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(replyEvent));
}
export function saveReply(result,reply,source='',store){
 const row={...replyContext(result),reply:noteText(reply),source:sourceLink(source),
  id:globalThis.crypto.randomUUID(),createdAt:new Date().toISOString(),reviewed:false};
 change(rows=>[row,...rows],store);
 return row;
}
export function setReplyReviewed(id,reviewed,store){
 change(rows=>rows.map(row=>row.id===id?{...row,reviewed:reviewed===true}:row),store);
}
export function removeReply(id,store){
 change(rows=>rows.filter(row=>row.id!==id),store);
}
export function clearReplies(store){change(null,store);}
export function exportReplies(rows){
 return JSON.stringify({description:'Private maker reply notes. Reviewed means read by the shopper. These notes do not affect scanner results.',
  replies:rows.map(safeRow).filter(Boolean)},null,2);
}
