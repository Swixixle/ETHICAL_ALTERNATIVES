import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {reportForExport} from './companyCheck.js';
import {companyRecord} from './reviewLedger.js';
import {evidenceText} from './evidenceScope.js';
import proofCss from '../components/Evidence.css?inline';
import {companyScreen} from './productLedger.js';
import {productNotice} from './productNotice.js';
import {worklistCsv,questionsFor,productFor,listingOwnership,incompleteText} from './worklist.js';
import css from '../components/CompanyCheck.css?inline';

// Reuse the report component without reading the active page. Detach the
// rendered tree before opening its disclosures or converting relative links.
function renderCopy(view){
 const host=document.createElement('div');
 const root=createRoot(host);
 try{
  flushSync(()=>root.render(view));
  const copy=host.firstElementChild.cloneNode(true);
  copy.querySelectorAll('[data-local]').forEach(node=>node.remove());
  copy.querySelectorAll('details').forEach(d=>d.open=true);
  copy.querySelectorAll('a').forEach(a=>a.setAttribute('href',a.href));
  return copy;
 }finally{root.unmount()}
}

export function downloadCheck(view){
 const copy=renderCopy(view);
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
export function printCheck(view){
 const page=document.createElement('main');
 page.className='pro pr-print-copy';
 page.append(renderCopy(view));
 const cleanup=()=>{page.remove();document.body.classList.remove('pr-printing')};
 document.body.append(page);
 document.body.classList.add('pr-printing');
 window.addEventListener('afterprint',cleanup,{once:true});
 try{window.print()}catch(err){cleanup();throw err}
}

export async function copyBrief(report,query,policy){
 const {rows,shared,incomplete}=reportForExport(report);
 const lines=['EthicalAlt · Company check · '+query.time.slice(0,10),'Selected records only. Check later developments and verify the contracting entity.',...query.warnings];
 if(incomplete)lines.push(incompleteText);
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
   lines.push(evidenceText(item));
  }
  const {food,ownership,context}=r.evidence;
  if(food.length)lines.push('Food history · check the product and dates',...food.map(evidenceText));
  if(ownership)lines.push('Maker ownership only',evidenceText(ownership));
  if(context.length)lines.push('Archive context only · these records may concern other parties and do not count as direct actions',...context.map(evidenceText));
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
  const alternative=listingOwnership(p);
  if(alternative)lines.push('Alternative maker ownership only',evidenceText(alternative));
  if(r.issuer){
   const filing=r.issuer.docs[0];
   lines.push(r.issuer.name+' · '+filing.date+' · '+filing.form,filing.url);
  }
  if(r.profile)lines.push(location.origin+'/black-book/'+r.profile.slug);
 }
 await navigator.clipboard.writeText(lines.join('\n'));
}
