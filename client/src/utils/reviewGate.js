// Authority comes from the locally reviewed passage, never from an incoming URL,
// a model's confidence or a status string. These are exact editorial approvals,
// not a language model or a general-purpose fact checker.
import {corePassages} from './reviewCore.js';
import {additionalPassages} from './reviewAdditional.js';

const text = s => typeof s === 'string' && !!s.trim();
const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const fields = ['url','actor','date','status','summary','source','topic'];
const receipt = ['url','checked','locator','quote','limit'];
export function validPassage(p) {
  if (!p || ![...fields,...receipt].every(k=>text(p[k])) || !day(p.date) || !day(p.checked) || p.date>p.checked) return false;
  try {
    const u = new URL(p.url);
    if(p.publisherUrl){
      const alt=new URL(p.publisherUrl);
      if(alt.protocol!=='https:'||alt.username||alt.password||alt.pathname==='/'||
         alt.hostname.replace(/^www\./,'')!==u.hostname.replace(/^www\./,''))return false;
    }
    return u.protocol==='https:' && !u.username && !u.password && u.pathname!=='/';
  } catch { return false }
}

// Bind the claim, its exact public wording and its source to one approval.
// Returning the canonical passage prevents client-supplied excerpts from leaking.
export function supportsClaim(candidate, reviewed) {
  return !!candidate && validPassage(reviewed) && fields.every(k=>candidate[k]===reviewed[k]) &&
    (!Object.hasOwn(candidate,'proof') || receipt.every(k=>candidate.proof?.[k]===reviewed[k]));
}
export function excerpt(p) {
  return Object.freeze(Object.fromEntries(receipt.map(k=>[k,p[k]])));
}

const approved = new Map([...Object.entries(corePassages), ...Object.entries(additionalPassages)]
  .map(([id,record])=>[id,Object.freeze({...record})]));
export function companyProof(f) {
  const p=approved.get(f?.event_id);
  if (!p || f.entity_id!==p.party || f.slug!==p.party || f.actor_scope!==p.scope || f.actor_role!==p.role ||
      f.primary_source_url!==p.url || f.reference!==p.reference || f.status!==p.title ||
      f.effective_from!==p.date || f.effective_to!==p.date || f.question!==p.question || f.item_ids!==undefined ||
      !supportsClaim({...f,actor:f.entity,status:f.disposition},p)) return null;
  return excerpt(p);
}

// A subsequent document can only change the exact claim and named party
// it addresses. Sort by effective date; never let input order decide a tie.
export function resolveHistory(steps) {
  if(!Array.isArray(steps)||steps.some(s=>!s || !day(s.date)||!validPassage({...s,...s.proof})||
     s.proof?.url!==s.url || !text(s.id) || !text(s.matter) || !text(s.claim)))return null;
  const history=[...steps].sort((a,b)=>a.date.localeCompare(b.date));
  const first=history[0];
  if(!first)return null;
  for(const [i,s] of history.entries()){
    const previous=history[i-1];
    if(s.matter!==first.matter || s.actor!==first.actor || s.claim!==first.claim ||
       (previous ? s.date===previous.date || s.updates!==previous.id : s.updates!=null))return null;
  }
  if(new Set(history.map(s=>s.id)).size!==history.length)return null;
  return {current:history.at(-1),history};
}
