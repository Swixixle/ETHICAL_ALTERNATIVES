// This module has no input from a photo, search engine, user profile or model.
// A reviewed statement is scoped to one named party and one document version.
import {supportsClaim,validPassage,excerpt,resolveHistory} from './reviewGate.js';
import {foodHistory} from './foodHistory.js';
import {foodPassages} from './reviewFood.js';
import {expansionPassages} from './reviewExpansion.js';
import {contextPassages} from './reviewContext.js';
import {historicalPassages} from './reviewHistory.js';
import {reportingPassages} from './reviewReporting.js';
import {verifiedFindings} from './verifiedFindings.js';

const ownership=[
  {party:'deans-beans',actor:"Dean's Beans",source:'Massachusetts SBDC',date:'2023-06-30',
   summary:'The Massachusetts SBDC documents the transition to a worker-owned cooperative.',
   url:'https://www.msbdc.org/wmass/deans_beans.html',locator:'Company profile, opening paragraph',
   quote:'transitioned to a 100% employee-owned cooperative on June 30, 2023',
   limit:'The profile documents the transfer in 2023. It provides no current farm-level audit.'},
  {party:'equal-exchange',actor:'Equal Exchange',source:'Equal Exchange',
   summary:'Equal Exchange describes one vote per worker-owner.',
   url:'https://www.info.equalexchange.coop/articles/a-worker-owned-cooperative',
   locator:'Our Worker-Owned Cooperative, opening paragraph and first bullet',
   quote:'the right to vote (one vote per employee, not per share)',
   limit:'The cooperative describes its own voting rules. This says nothing about wages at a supplier.'},
  {party:'pachamama-coffee',actor:'Pachamama Coffee',source:'Pachamama Coffee',
   summary:'Pachamama identifies its coffee growers as its owners.',
   url:'https://pachamamacoffee.com/pages/ownership',locator:'Ownership, opening description of the cooperative',
   quote:'Pachamama Coffee is a global cooperative owned by thousands of smallholder farmers',
   limit:'This is the cooperative’s own description of ownership. It does not verify conditions at each farm.'}
].map(p=>({status:'ownership',topic:'Ownership',checked:'2026-12-28',...p}));
export function ownershipProof(maker) {
  const p=ownership.find(x=>x.party===maker?.entity_id);
  if(!p || maker.review_status!=='verified' || maker.name!==p.actor || maker.labor_url!==p.url ||
     !validPassage({...p,date:p.date||p.checked}))return null;
  return {...p,proof:excerpt(p)};
}

const complaint={
  actor:'PepsiCo, Inc.',date:'2025-01-17',status:'allegation',topic:'Retail competition',source:'Federal Trade Commission',
  url:'https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-sues-pepsico-rigging-soft-drink-competition',
  summary:'The FTC alleged that PepsiCo gave one retailer preferential pricing and promotional support.',
  checked:'2026-12-28',locator:'Opening paragraph of the complaint announcement',
  quote:'The Federal Trade Commission today sued PepsiCo, Inc. (Pepsi) alleging that the second-largest food company in the world has engaged in illegal price discrimination',
  limit:'The complaint records an allegation. The FTC later voted to dismiss the lawsuit.'
};
const dismissalId='ftc-221-0158-dismissal';
const closeout='https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/pepsico-inc-679972-09102024';
const warning=closeout.replace('09102024','06122024');
export function checkFoodHistory(rows){
  const verified=rows.flatMap(row=>{
    const p=foodPassages.find(p=>p.url===row?.url);
    if(!p || !supportsClaim(row,p) || JSON.stringify(row.terms)!==JSON.stringify(p.terms) ||
       rows.filter(r=>r?.url===p.url).length!==1)return [];
    return [{...row,proof:excerpt(p)}];
  });
  // These summaries explicitly describe one another. A partial record would
  // either lose the resolution or assert one without its supporting document.
  if(![warning,closeout].every(url=>verified.some(r=>r.url===url)))
    return verified.filter(r=>![warning,closeout].includes(r.url));
  return verified;
}
export const checkedFood=checkFoodHistory(foodHistory);

export function companyRecord(f) {
  return {actor:f.entity,url:f.url,source:f.source,date:f.date,topic:f.topic,
    status:f.disposition,summary:f.summary,proof:f.proof};
}
const toRecord=p=>({...p,proof:excerpt(p)});
const company=verifiedFindings.map(companyRecord);
const dismissal=verifiedFindings.find(f=>f.event_id===dismissalId);
const closures=new Map();
function connect(matter,claim,start,end){
  if(!start||!end)return;
  const result=resolveHistory([
    {...start,matter,claim,id:start.url},
    {...end,matter,claim,id:end.url,updates:start.url}
  ]);
  if(result)for(const row of result.history)closures.set(row.url,result);
}
if(dismissal&&validPassage(complaint))
  connect('FTC 221 0158','Promotional terms',toRecord(complaint),companyRecord(dismissal));
connect('FDA 679972','Danville facility controls',checkedFood.find(x=>x.url===warning),checkedFood.find(x=>x.url===closeout));
export function historyFor(record){
  const timeline=closures.get(record?.url);
  return timeline?.history.some(r=>supportsClaim(record,{...r,...r.proof}))?timeline:null;
}

const related=[...historicalPassages,...contextPassages,...reportingPassages,...expansionPassages].filter(validPassage).map(toRecord);
// A relationship is not a party match. Archive membership locates a document
// only. Render the original subject, never the folder name, as its actor.
const groups=new Map([
 ['PepsiCo, Inc.','pepsico'],['Frito-Lay','pepsico'],['The Quaker Oats Company','pepsico'],
 ['Nestlé USA','nestle'],['Tyson Foods, Inc.','tyson-foods']
]);
const index=new Map();
for(const row of [...related,...checkedFood,...company,...(closures.has(complaint.url)?[toRecord(complaint)]:[])]){
  const slug=row.slug||groups.get(row.actor)||verifiedFindings.find(f=>f.url===row.url)?.slug;
  if(slug)index.set(slug+' '+row.url,row);
}
// Background is curated by folder. Keep the party on the underlying record,
// even when the folder is named for a parent, brand or franchise system.
export function archiveContext(slug){
  return slug?currentRecords(related.filter(item=>item.slug===slug)):[];
}
export function archiveMatches(slug,items){
  const matches=new Map();
  for(const item of items){
    if(typeof item?.url!=='string')continue;
    const row=index.get(slug+' '+item.url);
    if(row)matches.set(item.url,row);
  }
  return matches;
}
// The US food business has its own identity. Its archive folder is shared
// with Nestlé but this lookup cannot add a grade or transfer a parent action.
export function backgroundKey(info){
  if(!info || info.distributor || info.retail)return '';
  return [info.name,info.owner].includes('Nestlé USA')?'nestle':info.slug;
}
export function currentRecords(rows){
  const current=new Map();
  for(const r of rows){
    const last=historyFor(r)?.current;
    const item=last&&last.url!==r.url?{...last,scope:r.scope}:r;
    current.set(item.url,item);
  }
  return [...current.values()].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
}
export function checkedBackground(slug,rows){
  if(!Array.isArray(rows))return [];
  const matches=archiveMatches(slug,rows.filter(Boolean));
  return currentRecords([...matches.values()]);
}

// Documents are counted once. Two versions of a matter remain independently
// searchable even when the interface groups them into one timeline.
export function reviewLibrary(makers){
  const cooperatives=makers.map(ownershipProof).filter(Boolean);
  return [
    ...company,
    ...(closures.has(complaint.url)?[toRecord(complaint)]:[]),
    ...checkedFood,
    ...related,
    ...cooperatives
  ];
}
