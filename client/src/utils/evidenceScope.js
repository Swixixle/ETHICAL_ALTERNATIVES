// One read-only projection for company reports, the scanner and exported
// evidence. Neither a parent nor an archive folder establishes a party match.
import {key,isAmbiguous} from './entityEvidence.js';
import {makers,makerIdentity} from './makerLedger.js';
import {checkedFood,archiveContext,currentRecords,reviewLibrary,historyFor,ownershipProof} from './reviewLedger.js';

const documents=new Map();
for(const row of reviewLibrary(makers)){
 // An ambiguous link cannot select one of two conflicting approvals.
 documents.set(row.url,documents.has(row.url)?null:row);
}
export function canonicalRecord(item){
 const row=documents.get(item?.url);
 if(!row||!['actor','date','status','topic','source','summary','publisherUrl'].every(k=>row[k]===item[k])||
   !Object.keys(row.proof).every(k=>row.proof[k]===item.proof?.[k]))return null;
 return row;
}
const eligibleName=s=>typeof s==='string' && s.trim() && !isAmbiguous(s) && !/[\n\r\t\/@:<>]/.test(s);

// Short label aliases can be useful on a package, but a bare "Blue Bell"
// in a vendor list is ambiguous. Keep it out of company matches.
export function foodForName(name){
 if(!eligibleName(name))return [];
 const token=key(name);
 if(['bluebell','quaker'].includes(token))return [];
 return currentRecords(checkedFood.filter(r=>r.terms.some(t=>key(t)===token)));
}

export function companyEvidence(name,folder,maker){
 const food=foodForName(name);
 const identity=maker&&makerIdentity(name);
 const ownership=identity&&maker.entity_id===identity.entity_id&&maker.name===identity.name?ownershipProof(identity):null;
 return {food,ownership,context:archiveContext(folder)};
}

// Count older documents in the same matter once as evidence, without
// counting an original complaint as a second current case.
export function evidenceCounts(rows){
 const records=currentRecords(rows);
 const urls=new Set();
 let timelines=0;
 for(const r of records){
  const chain=historyFor(r);
  if(chain)timelines++;
  for(const part of chain?.history||[r])urls.add(part.url);
 }
 return {records:records.length,documents:urls.size,timelines};
}

// Only resolve the exact key of a local document. A fragment is never
// a redirect, a fetch target, a statement or an identity from the caller.
export function linkedRecord(hash){
 const params=new URLSearchParams(String(hash).replace(/^#/,''));
 if(params.size!==1)return;
 const url=params.get('source');
 const item=documents.get(url);
 return item&&(historyFor(item)?.current||item);
}
export function evidenceLink(item){
 if(!canonicalRecord(item))return '';
 const current=historyFor(documents.get(item.url))?.current||documents.get(item.url);
 return '/compare#source='+encodeURIComponent(current.url);
}

export function evidenceText(item){
 if(!canonicalRecord(item))return 'Evidence unavailable. Recheck the source.';
 const steps=historyFor(item)?.history||[item];
 return steps.map(r=>[
  [r.actor,r.date,r.status,r.source].filter(Boolean).join(' · '),r.summary,
  '“'+r.proof.quote+'”',r.proof.locator,r.proof.limit,'Checked '+r.proof.checked,
  r.publisherUrl||r.url
 ].join(' — ')).join(' → ');
}
