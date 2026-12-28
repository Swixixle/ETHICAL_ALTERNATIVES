// Name resolution is conservative. Never assign a parent’s agency action to an
// alias or build a corporate group out of unrelated, unverified archive fields.
import {companyEvidence,canonicalRecord} from './evidenceScope.js';
import {companyRecord} from './reviewLedger.js';
import {ownershipEvidence} from './ownershipEvidence.js';
import {acceptFindings,verifiedFindings} from './verifiedFindings.js';
import {isPublished} from './attribution.js';
import {catalog} from './scanCatalog.js';
import {garments} from './garments.js';
import {key,groupIds,sourcedBrand,isAmbiguous,directFindings} from './entityEvidence.js';
import {makerIdentity} from './makerLedger.js';
export {sourcedBrand,isAmbiguous};

// A valid receipt cannot make a changed alias-to-company mapping safe.
export function checkedFeed(feed) {
 const findings=acceptFindings(feed?.findings);
 const incomplete=findings.length!==verifiedFindings.length || findings.length!==feed?.findings?.length ||
   JSON.stringify(feed?.relationships)!==JSON.stringify(ownershipEvidence);
 return {relationships:ownershipEvidence,filings:feed?.filings||{},findings,incomplete};
}
function optionsFor(name,profiles){
 const token=key(name);
 if(!token)return [];
 const direct=profiles.filter(p=>[p.slug,p.name].some(s=>key(s)===token));
 if(direct.length)return direct;
 return profiles.filter(p=>p.aliases.some(a=>key(a)===token));
}
// These are references for evaluating suggested makers. They do not
// establish a corporate group or satisfy the agency action checks.
const makers=[...catalog,...garments];
export function makerFor(name){
 const identity=makerIdentity(name);
 if(!identity)return;
 const matches=makers.filter(p=>p.maker_id===identity.entity_id);
 const sources=new Map([[identity.labor_url,identity.labor_scope]]);
 if(identity.ownership_url)sources.set(identity.ownership_url,'Ownership and company background');
 for(const m of matches){
  if(!sources.has(m.proof))sources.set(m.proof,'Maker disclosure');
  if(m.source)sources.set(m.source[1],m.source[0]);
 }
 return {name:identity.name,entity_id:identity.entity_id,sources:[...sources].map(([url,title])=>({url,title}))};
}
export function needsReview(row){
 return ['missing','ambiguous','possible','archive','maker','passage'].includes(row.state);
}
// The archive slug is a folder, not a legal identity. Apply the same rule to
// a profile heading, a company query and the name printed on an export.
function namesParty(name,f,brand=sourcedBrand(name)){
 if(!name||isAmbiguous(name))return false;
 if(f.entity_id==='google')return brand?.brand==='Google';
 if(brand)return brand.slug===f.entity_id;
 return [f.entity_id,f.entity].some(term=>key(term)===key(name));
}
export function profileEvidence(name,slug){
 const brand=sourcedBrand(name);
 const {food,context}=companyEvidence(brand?.brand||name,slug);
 const direct=[];
 for(const f of verifiedFindings){
  if(namesParty(name,f,brand))direct.push(companyRecord(f));
  else if(f.entity_id===slug)context.push(companyRecord(f));
 }
 return {direct,food,context};
}

function screenOne(input,profiles,data){
 const records=data.relationships;
 const family=sourcedBrand(input,records);
 const candidate=key(input);
 // Bare homonyms cannot create a conflict in the overlap summary.
 const ambiguous=family&&isAmbiguous(input);
 let profile=family?profiles.find(p=>p.slug===family.slug):null;
 let suggestions=[],filingId='',directId='';
 if(family&&!ambiguous){
  directId=family.brand==='Google'?'google':family.slug||'';
  filingId=groupIds[family.group];
 }else if(!family){
  const options=optionsFor(input,profiles);
  const exact=options.length===1&&[options[0].slug,options[0].name].some(s=>key(s)===candidate);
  // Only the pinned legal identities can create a new match. Never resolve a
  // company from an officer, supplier or look-alike in an incoming record.
  const named=[...new Set(verifiedFindings.filter(f=>['parent','subsidiary'].includes(f.actor_scope)&&key(f.entity)===candidate).map(f=>f.entity_id))];
  if(named.length===1&&!exact){
   directId=filingId=named[0];
   profile=profiles.find(p=>p.slug===directId);
  }else if(exact){
   profile=options[0];directId=filingId=profile.slug;
  }else{
   const issuer=Object.keys(data.filings).find(id=>key(data.filings[id].name)===candidate);
   if(issuer){
    directId=filingId=issuer;profile=profiles.find(p=>p.slug===issuer);
   }else{
    const leads=options.length?options:candidate.length>=3?profiles.filter(p=>key(p.name).startsWith(candidate)):[];
    suggestions=leads.slice(0,3).map(p=>({name:p.name,slug:p.slug}));
   }
  }
 }
 const maker=makerFor(input);
 if(maker&&!ambiguous&&!directId)directId=maker.entity_id;
 const issuer=data.filings[filingId];
 const findings=directFindings(directId,data.findings).filter(f=>namesParty(input,f));
 // Food terms are exact editorial matches. Never promote a suggested archive
 // alias, a peer brand or an issuer ID into evidence for the queried party.
 const evidence=companyEvidence(ambiguous?'':family?.brand||input,ambiguous?'':family?.slug||profile?.slug,maker);
 if(evidence.food.length)suggestions=[];
 const state=ambiguous?'ambiguous':family?'sourced':issuer||findings.length?'records':evidence.food.length?'passage':profile?'archive':maker?'maker':suggestions.length?'possible':'missing';
 const heading=family?.brand||profile?.name||issuer?.name||maker?.name||input;
 const display=findings.length&&!namesParty(heading,findings[0])?findings[0].entity:heading;
 const identity=family?.brand||profile?.slug||filingId||maker?.entity_id||input;
 const group=family&&!ambiguous?family.group:'';
 const peers=group?records.filter(r=>r.group===group&&r.brand!==family.brand).map(r=>r.brand):[];
 // A documented link to the parent opens a separate report. Google LLC
 // shares an SEC mapping with Alphabet but is not the group parent.
 const parent=group && filingId && filingId!==directId && filingId!=='google'
  && records.find(r=>r.group===group && r.slug===filingId);
 const topics=parent && data.findings.filter(f=>isPublished(f)&&f.entity_id===filingId&&f.actor_scope==='parent').map(f=>f.topic);
 const groupReview=topics?.length?{brand:parent.brand,topics}:null;
 return {input,display,identity,profile,group,family,filingId,issuer,findings,peers,suggestions,state,groupReview,maker,evidence};
}
export function checkCompanies(names,profiles,data){
 return summarize(names.map(name=>screenOne(name,profiles,data)),!!data.incomplete);
}
function summarize(rows,incomplete){
 const groups=new Map();
 for(const r of rows)if(r.group){
  if(!groups.has(r.group))groups.set(r.group,new Set());
  groups.get(r.group).add(r.display);
 }
 const shared=[...groups].filter(([,members])=>members.size>1).map(([group,members])=>({group,members:[...members]}));
 const gaps=rows.filter(needsReview).length;
 return {rows,shared,gaps,incomplete};
}
// Recheck at the export boundary. A valid passage alone cannot authorize a
// different company, a new role or a move from context to a direct finding.
export function reportForExport({rows,incomplete=false}){
 const checked=rows.map(row=>{
  const {input,display,evidence}=row;
  const brand=sourcedBrand(input);
  const direct=verifiedFindings.filter(f=>namesParty(input,f,brand));
  const findings=acceptFindings(row.findings).filter(f=>direct.includes(f)&&namesParty(display,f));
  const expected=companyEvidence(isAmbiguous(input)?'':brand?.brand||input,
   isAmbiguous(input)?'':brand?.slug||row.profile?.slug,makerFor(input));
  function approved(items,allowed){
   const matches=Array.isArray(items)?items.map(canonicalRecord).filter(Boolean):[];
   const kept=allowed.filter(item=>matches.filter(m=>m.url===item.url).length===1);
   if(kept.length!==items?.length||kept.length!==allowed.length)incomplete=true;
   return kept;
  }
  const food=approved(evidence?.food,expected.food);
  const context=approved(evidence?.context,expected.context);
  const [ownership]=approved(evidence?.ownership?[evidence.ownership]:[],expected.ownership?[expected.ownership]:[]);
  if(findings.length!==row.findings?.length||findings.length!==direct.length)incomplete=true;
  return {...row,findings,evidence:{food,context,ownership:ownership||null}};
 });
 return summarize(checked,incomplete);
}

export function watchSignature(row){
 // Ignore a refresh that retrieved the same documents. Track substantive changes.
 return JSON.stringify([row.state,row.group,row.family?.note,row.family?.events,row.family?.sources,
  row.issuer?.docs.map(d=>d.accession),row.findings.map(f=>[f.attribution_key,f.url,f.disposition,f.status,f.summary]),
  row.profile?.parent,row.profile?.versions,row.profile?.sourceCount,
  [...(row.evidence?.food||[]),...(row.evidence?.context||[]),row.evidence?.ownership].filter(Boolean)
    .map(r=>JSON.stringify([r.url,r.actor,r.status,r.summary,r.proof.quote,r.proof.limit])).sort()]);
}
