import {reportForExport} from './companyCheck.js';
import {evidenceText} from './evidenceScope.js';
import {makerIdentity} from './makerLedger.js';
import {ownershipProof,companyRecord,historyFor} from './reviewLedger.js';
import {companyScreen,validListing} from './productLedger.js';
import {productNotice} from './productNotice.js';
import {shoppingLead} from './shopping.js';

export const coverageLabels={
 ambiguous:'Confirm the brand',sourced:'Group documented',records:'Public records',
 archive:'Archive only',possible:'Check the name',missing:'No match',maker:'Maker sources only',passage:'Food records · confirm ownership'
};
export function questionsFor(r,shared=[]){
 const questions=[];
 if(r.group&&shared.some(g=>g.group===r.group)){
  questions.push('Which entity will sign and pay, and does exclusivity extend to other brands in this group?');
 }
 if(r.group&&r.display==='Tide')questions.push('If this order includes U.S. Tide Pods bags, have the lot codes been checked against recall 24-189?');
 if(r.group&&r.display==='Cat & Jack')questions.push('Have you checked any Baby Heart Ears romper item numbers against recall 21-111?');
 if(r.maker)questions.push('Who owns the business, and which facilities and products do these sourcing claims cover?');
 for(const f of r.findings)if(f.question)questions.push(f.question);
 if(questions.length)return questions;
 if(r.group)return ['Which legal entity in the group will fulfill this order and take responsibility for the product or service?'];
 if(r.state==='ambiguous')return ['Which product and country does this name refer to, and who is the registered supplier?'];
 return ['What is the registered company name, where is it incorporated, and who controls it today?'];
}
export function productFor(r,policy){
 if(!r.group&&!r.profile&&!r.issuer)return;
 return shoppingLead(r.display,r.family?.brand||r.display,undefined,policy);
}
export function listingOwnership(p){
 const maker=p&&makerIdentity(p.maker);
 return maker&&maker.name===p.maker&&p.product===p.availability_url&&validListing(p,maker)?ownershipProof(maker):null;
}
export const incompleteText='Coverage incomplete. Some received data did not match the reviewed evidence.';
export function questionList(report){
 const {rows,shared,incomplete}=reportForExport(report);
 return (incomplete?incompleteText+'\n\n':'')+rows.map(r=>[r.input,...questionsFor(r,shared).map(q=>'• '+q)].join('\n')).join('\n\n');
}
// Only the already parsed company column enters an export. Every cell is
// escaped independently, including cells derived from third-party data.
function cell(value){
 let s=String(value??'').replace(/[\r\n\t]/g,' ');
 if(/^[\s\p{Cf}]*[=+@-]/u.test(s.normalize('NFKC')))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function worklistCsv(report,time,policy){
 const {rows,shared,incomplete}=reportForExport(report);
 const data=[['Checked UTC','Input','Match','Coverage','Documented group','Related names in list',
  'Question to ask','Group sources','Named party','Role','Action date','Disposition','Status','Reference','Agency or court source',
  'SEC filer','Recent filing','Product example','Product link','Example maker disclosure','Maker sources','Product notice to check','Notice source','Example product ID','Maker ID','Item claim','Item source date','Maker labor source','Online stock','Last stock check','US recall screen','US SDN names and aliases','Name check date','Review notes','Reviewed wording','Document location','Source excerpt','Scope limit','Passage checked',
  'Earlier documents in this matter','Food records for this name','Maker ownership only','Archive context only – check named parties','Alternative maker ownership only','Coverage warning']];
 for(const r of rows){
  const checks=companyScreen(r,policy);
  const notice=r.group?productNotice(r.display):null;
  const members=shared.find(g=>g.group===r.group)?.members.filter(m=>m!==r.display);
  const lead=productFor(r,policy)?.product;
  const alternative=listingOwnership(lead);
  const {food=[],context=[],ownership}=r.evidence||{};
  const urls=sources=>sources?.map(s=>s.url).join(' | ');
  // One row per direct party record. A separate issuer has no action here.
  for(const f of r.findings.length?r.findings:[null]){
   data.push([time,r.input,['ambiguous','possible','missing'].includes(r.state)?'':r.display,coverageLabels[r.state],r.group,
    members?.join(' | '),questionsFor(r,shared).join(' '),r.group?urls(r.family.sources):'',f?.entity,
    f?.actor_role,f?.date,f?.disposition,f?.status,f?.reference,f?.url,r.issuer?.name,r.issuer?.docs[0]?.url,
    lead&&lead.maker+' · '+lead.name,lead?.offer_url||lead?.product,lead?.proof,urls(r.maker?.sources),notice?.detail,notice?.url,
    lead?.sku_id,lead?.maker_id,lead?.material_claims.join(' | '),lead?.last_verified,lead?.labor_source,
    lead?(lead.check.stock?'Online stock reported':'Unconfirmed'):'',lead?.check.status?.checked_at,
    lead?(lead.check.screened?'No match in selected US reports since '+lead.check.status.recall_since:'Unknown'):'',
    checks.map(c=>c.name+' · '+c.result).join(' | '),checks.length?policy.treasury.checked_at:'','',f?.summary,f?.proof?.locator,f?.proof?.quote,f?.proof?.limit,f?.proof?.checked,
    f?.proof&&historyFor(companyRecord(f))?.history.slice(0,-1).map(r=>r.url).join(' | '),
    food.map(evidenceText).join(' | '),ownership&&evidenceText(ownership),context.map(evidenceText).join(' | '),
    alternative&&evidenceText(alternative),incomplete?incompleteText:'']);
  }
 }
 return data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
