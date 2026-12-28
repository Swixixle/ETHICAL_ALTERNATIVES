import {historyFor,companyRecord,ownershipProof} from './reviewLedger.js';
import {makerIdentity} from './makerLedger.js';
import proofCss from '../components/Evidence.css?inline';
import {companyScreen} from './productLedger.js';
import {productNotice} from './productNotice.js';
import {worklistCsv,questionsFor,productFor} from './worklist.js';
import css from '../components/CompanyCheck.css?inline';

// Serialize React's already escaped report. No input form, watch state, scripts,
// external styles or raw spreadsheet data are included in the portable file.
export function downloadCheck(element){
 const copy=element.cloneNode(true);
 copy.querySelectorAll('[data-local]').forEach(node=>node.remove());
 copy.querySelectorAll('details').forEach(d=>d.open=true);
 copy.querySelectorAll('a').forEach(a=>a.setAttribute('href',a.href));
 const doc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><meta name="referrer" content="no-referrer">'+
  '<title>EthicalAlt · Company check</title><style>'+css+proofCss+'</style></head><body class="portable"><main class="pro">'+copy.outerHTML+'</main></body></html>';
 download(doc,'html','text/html');
}
export function downloadCsv(report,query,policy){
 download('\uFEFF'+worklistCsv(report,query.time,policy),'csv','text/csv');
}
function download(content,extension,type){
 const url=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;link.download='EthicalAlt-check-'+new Date().toISOString().slice(0,10)+'.'+extension;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function printCheck(element){
 const closed=[...element.querySelectorAll('details:not([open])')];
 closed.forEach(d=>d.open=true);
 window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false),{once:true});
 window.print();
}

export async function copyBrief({rows,shared},query,policy){
 const lines=['EthicalAlt · Company check · '+query.time.slice(0,10),'Selected records only. Check later developments and verify the contracting entity.',...query.warnings];
 for(const g of shared)lines.push('Shared group · '+g.group+' — '+g.members.join(', '));
 for(const r of rows){
  lines.push('',r.input);
  if(r.group){
   lines.push('Group · '+r.group,r.family.note,...r.family.sources.map(s=>s.url));
  }else if(r.profile)lines.push('Archive only for ownership · '+(r.profile.parent||'unknown'));
  else lines.push('Identity or ownership unconfirmed. Ask for the registered name.');
  for(const f of r.findings){
   const item=companyRecord(f);
   lines.push(f.entity+' · '+f.actor_role.replaceAll('_',' '));
   for(const step of historyFor(item)?.history||[item])
    lines.push(step.date+' · '+step.status,step.summary,step.proof.limit,step.proof.locator,step.url);
  }
  const ownership=r.maker&&ownershipProof(makerIdentity(r.maker.name));
  if(ownership)lines.push(ownership.summary,ownership.limit,ownership.url);
  if(r.maker)lines.push('Maker sources · ownership and performance need separate verification',...r.maker.sources.map(s=>s.url));
  const checks=companyScreen(r,policy);
  if(checks.length)lines.push('US SDN names and aliases · '+policy.treasury.checked_at,
    ...checks.map(c=>c.name+' · '+c.result.replace('_',' ')),'https://ofac.treasury.gov/faqs/topic/1591');
  const notice=r.group&&productNotice(r.display);
  if(notice)lines.push(notice.detail,notice.url);
  lines.push(...questionsFor(r,shared));
  const p=productFor(r,policy)?.product;
  if(p)lines.push('Product example · '+p.maker+' · '+p.name,p.detail,p.offer_url||p.product,
   'Item claim · '+p.material_claims.join(' · ')+' · checked '+p.last_verified,
   p.check.stock?'Online stock reported · '+p.check.status.checked_at:'Stock unconfirmed',
   'Maker or supplier context only · '+p.labor_source,p.proof,...(p.source?[p.source[1]]:[]));
  if(r.issuer){
   const filing=r.issuer.docs[0];
   lines.push(r.issuer.name+' · '+filing.date+' · '+filing.form,filing.url);
  }
  if(r.profile)lines.push(location.origin+'/black-book/'+r.profile.slug);
 }
 await navigator.clipboard.writeText(lines.join('\n'));
}
