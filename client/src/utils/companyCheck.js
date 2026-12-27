// Name resolution is conservative. Never assign a parent’s agency action to an
// alias or build a corporate group out of unrelated, unverified archive fields.
import {isPublished} from './attribution.js';
import {ownershipEvidence} from './ownershipEvidence.js';
import {catalog} from './scanCatalog.js';
import {garments} from './garments.js';
import {additionalIssuerIds} from './additionalGroups.js';
const key=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
 .replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'');
const groupIds={
 ...additionalIssuerIds,
 'The Magnum Ice Cream Company N.V.':'magnum-ice-cream','Unilever PLC':'unilever',
 'NIKE, Inc.':'nike','PepsiCo, Inc.':'pepsico','Alphabet Inc.':'google',
 'Restaurant Brands International Inc.':'restaurant-brands-international'
};
const namesFor=record=>[record.brand,...record.aliases].map(key);
export function sourcedBrand(name,records=ownershipEvidence){
 const token=key(name);
 if(!token)return;
 return records.find(r=>namesFor(r).includes(token));
}
export function isAmbiguous(name){
 return ['dove','magnum','jordan','axe','walls','chrome'].includes(key(name));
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
 const token=key(name);
 const matches=makers.filter(p=>key(p.maker)===token);
 if(!matches.length)return;
 const sources=new Map();
 for(const m of matches){
  sources.set(m.proof,'Maker disclosure');
  if(m.source)sources.set(m.source[1],m.source[0]);
 }
 return {name:matches[0].maker,sources:[...sources].map(([url,title])=>({url,title}))};
}
export function needsReview(row){
 return ['missing','ambiguous','possible','archive','maker'].includes(row.state);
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
  if(exact){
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
 const issuer=data.filings[filingId];
 const findings=data.findings.filter(f=>directId&&isPublished(f)&&f.entity_id===directId&&
  (directId!=='google'||family?.brand==='Google'));
 const maker=makerFor(input);
 const state=ambiguous?'ambiguous':family?'sourced':issuer||findings.length?'records':profile?'archive':maker?'maker':suggestions.length?'possible':'missing';
 const display=family?.brand||profile?.name||issuer?.name||maker?.name||input;
 const identity=family?.brand||profile?.slug||filingId||input;
 const group=family&&!ambiguous?family.group:'';
 const peers=group?records.filter(r=>r.group===group&&r.brand!==family.brand).map(r=>r.brand):[];
 // A documented link to the parent opens a separate report. Google LLC
 // shares an SEC mapping with Alphabet but is not the group parent.
 const parent=group && filingId && filingId!==directId && filingId!=='google'
  && records.find(r=>r.group===group && r.slug===filingId);
 const topics=parent && data.findings.filter(f=>isPublished(f)&&f.entity_id===filingId&&f.actor_scope==='parent').map(f=>f.topic);
 const groupReview=topics?.length?{brand:parent.brand,topics}:null;
 return {input,display,identity,profile,group,family,issuer,findings,peers,suggestions,state,groupReview,maker};
}
export function checkCompanies(names,profiles,data){
 const rows=names.map(name=>screenOne(name,profiles,data));
 const groups=new Map();
 for(const r of rows)if(r.group){
  if(!groups.has(r.group))groups.set(r.group,new Set());
  groups.get(r.group).add(r.display);
 }
 const shared=[...groups].filter(([,members])=>members.size>1).map(([group,members])=>({group,members:[...members]}));
 const gaps=rows.filter(needsReview).length;
 return {rows,shared,gaps};
}
export function watchSignature(row){
 // Ignore a refresh that retrieved the same documents. Track substantive changes.
 return JSON.stringify([row.state,row.group,row.family?.note,row.family?.events,row.family?.sources,
  row.issuer?.docs.map(d=>d.accession),row.findings.map(f=>[f.attribution_key,f.url,f.disposition,f.status,f.summary]),
  row.profile?.parent,row.profile?.versions,row.profile?.sourceCount]);
}
