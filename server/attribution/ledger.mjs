// Offline only. The cohort records an earlier audit decision, not permission to
// publish. Unknown or edited input must never inherit a checked source or a role.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {scopes,partyKey} from '../../client/src/utils/attribution.js';
import {resolveAlias,dateSpan} from './resolver.mjs';

const load = name => JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
export const cohort = load('cohort.json').map(([number,id,digest,rule])=>({number,id,digest,rule}));
const audit = new Map(cohort.map(item=>[item.id,item]));
// Receipts stay local. Absence never clears a hold or implies a verified role.
const receipt = name => existsSync(new URL('private/'+name,import.meta.url)) ? load('private/'+name) : {};
const amazon = receipt('amazon-review.json');
const reviews = receipt('role-review.json');
const aliasReviews = receipt('alias-review.json');
const aliasChecks = load('alias-checks.json');
const extraHolds = new Set([8,33,42,73,83,84,90,95,99,100,102,103,107,108,111,166,175,179,222]);
const fingerprint = row => createHash('sha256')
  .update(JSON.stringify(row,Object.keys(row).sort())).digest('hex');

export function readArchive(root) {
  const entries = [];
  for (const slug of readdirSync(root).sort()) {
    const file = join(root,slug,'regulatory_and_legal.json');
    if (!existsSync(file)) continue;
    const {rounds} = JSON.parse(readFileSync(file,'utf8'));
    rounds.forEach((round,r)=>round.incidents_raw.forEach((row,i)=>{
      entries.push({id:[slug,r+1,i+1].join(':'),row});
    }));
  }
  return entries;
}

// Only evaluated on exact, previously screened single-actor rows.
// A complaint, named defendant and administrative settlement are distinct.
export function draftRole(description) {
  const d = description || '';
  if (/\b(?:sentenced|victim|plaintiff[s]? filed|whistleblower|in restitution to|co-defendants|filed an amicus|subpoena|cooperating with)\b/i.test(d)) return null;
  if (/\b(?:settled|agreed to (?:pay|settle)|agreed to (?:a |an )?\$[\d.,]+ [\w -]{0,55}settlement|settlement (?:from|with)|entered into the .+ settlement agreement)\b/i.test(d)) return 'settling_party';
  if (/\b(?:initiated|announced) (?:a |an |limited |class I )*voluntary recall\b/i.test(d)) return 'recalling_firm';
  if (/\b(?:lawsuit (?:against|alleging)|action against|complaint against|suit against|class action (?:lawsuit )?(?:alleg(?:ed|ing)|was filed .{0,45}alleging)|pleaded guilty|summary judgment in favor of|liable for civil|judgment against|awarded .+ damages against|consumer protection lawsuit alleging|RICO liability findings against)\b/i.test(d)) return 'defendant';
  if (/\b(?:charged|order (?:against|requiring)|penalty (?:of .+? )?(?:against|to)|issued a warning letter to|assessed .{1,70} a penalty|assessed a .+? penalty against|fined|charge was filed .+? against|formal complaint was filed against)\b/i.test(d)) return 'respondent';
  return null;
}

// IDs here represent the named party, never the investigated folder. For an
// unnamed supplier, group of operators, or unconfirmed identity, withhold an ID.
const explicitActors = new Map([
  [2,'philip-morris-usa'],[6,'john-middleton'],[25,'pillpack'],[44,'bravo-health-pa'],
  [45,'express-scripts'],[56,'connecticut-general-life'],[80,'sutherland-management'],
  [81,'amtcr'],[199,'uhg-former-ceo-2007'],[200,'uhg-former-general-counsel-2007'],[210,'umr']
]);
// Hold an alias check if the receipt, archive record or resolved party changes.
// This pins the saved source separately from the supporting primary document.
function aliasReview(item,row,entityId,review) {
  const span=dateSpan(row.date);
  if(!review || fingerprint(review)!==aliasChecks[item.number] ||
    review.archive_id!==item.id || review.digest!==item.digest ||
    review.entity_id!==entityId || review.source_url!==row.source_url ||
    review.event_date!==row.date || !span ||
    !dateSpan(review.checked_at) || review.checked_at.length!==10 ||
    review.checked_at<span[0] || !review.note?.trim() || !review.pinpoint?.trim()) return null;
  if(review.confirmed===false && review.actor_role===null) return review;
  if(review.confirmed!==true ||
    !['defendant','respondent','settling_party','recalling_firm'].includes(review.actor_role)) return null;
  try {
    const u=new URL(review.primary_source_url);
    if(u.protocol==='https:' && u.pathname!=='/' && !u.username && !u.password) return review;
  } catch { /* Missing or invalid primary document. */ }
  return null;
}

// A saved parent can only contradict an independently dated relationship.
// It cannot fill an ownership gap or assign the parent's role.
const parentHints=new Map([
  ['Amazon.com, Inc.','amazon'],['PepsiCo','pepsico'],['PepsiCo, Inc.','pepsico'],
  ['Philip Morris International','philip-morris-international'],['UnitedHealth Group Inc.','unitedhealth']
]);
function sourceReview(item,row) {
  if(item.rule==='amazon-victim') return amazon[row.source_url] ?? null;
  const review=reviews[item.number];
  if(review && review.source_url!==row.source_url) throw Error('Mismatched review '+item.id);
  return review || null;
}

function heldParties(item,review) {
  if(!review?.confirmed || !review.primary_source_url) return [];
  if(item.rule==='amazon-victim') return [
    ['amazon','parent','victim'],['individual-'+item.id,null,'defendant']
  ];
  switch(item.number) {
    case 8: return [['altria','parent','plaintiff'],['njoy','subsidiary','plaintiff']];
    case 33: return [['ring-llc','subsidiary','respondent']];
    case 42: return [['cigna-qui-tam-relator',null,'beneficiary']];
    case 73: return [['peacock-tv','subsidiary','settling_party']];
    case 83: case 102: return [['mcdonalds-fairhurst','individual_executive','defendant']];
    case 84: return [['mcdonalds','parent','respondent'],['mcdonalds-easterbrook','individual_executive','respondent']];
    case 100: return [['mcdonalds-easterbrook','individual_executive','respondent']];
    case 107: return [['mcdonalds','parent','plaintiff']];
    case 108: return [['taylor-farms','supplier','recalling_firm']];
    case 175: return ['philip-morris-brands','philip-morris-products','abal-hermanos'].map(id=>[id,null,'claimant']);
    case 179: return [['philip-morris-usa','subsidiary','plaintiff']];
    case 222: return [['amedisys',null,'defendant']];
    default: return [];
  }
}

export function classify({id,row},{aliasReceipts=aliasReviews}={}) {
  const digest = fingerprint(row);
  const item = audit.get(id);
  const base = {
    archive_id:id, event_id:id, digest, number:item?.number??null, date:row.date||null,
    entity:row.entity, source_url:row.source_url, review_status:'review',
    parties:[],reasons:[], rule:'unrecognized'
  };
  if(!item || item.digest!==digest) return {...base,reasons:['unknown-or-modified']};
  base.rule=item.rule;
  const review=item.rule==='alias' ? null : sourceReview(item,row);
  if(review) base.role_review=review;
  // The Wisconsin row records a plea date, not the sentencing date.
  const days=item.number===16 ? null : dateSpan(row.date);
  if([84,99,100].includes(item.number)) base.event_id='sec-2023-4';
  const party=(entity_id,actor_scope,actor_role)=> {
    const p={entity_id,actor_scope,actor_role,effective_from:days?.[0]??null,effective_to:days?.[1]??null};
    if(entity_id && actor_scope && actor_role && days) p.attribution_key=partyKey(base.event_id,p);
    return p;
  };
  if(item.rule!=='alias' && !scopes.includes(item.rule)) {
    base.reasons.push(item.rule);
    if(extraHolds.has(item.number) || review || ['award','executive','plaintiff','vendor','directors','entity-conflict','name-conflict','merger','investigation','amazon-victim'].includes(item.rule))
      base.review_status='quarantined';
    base.parties=heldParties(item,review).map(args=>party(...args));
    return base;
  }

  let entity_id,actor_scope,role=draftRole(row.description);
  if(item.rule==='alias') {
    const link=resolveAlias(row.entity,row.date);
    base.identity=link;
    entity_id=link.entity_id;
    actor_scope=link.actor_scope;
    if(link.reason) base.reasons.push(link.reason);
    if(actor_scope && row.parent_attribution &&
      parentHints.get(row.parent_attribution)!==(link.parent_id??entity_id))
      base.reasons.push('conflicting-parent-hint');
    if(Object.hasOwn(aliasChecks,item.number)) {
      const checked=aliasReview(item,row,entity_id,aliasReceipts[item.number]);
      if(checked) base.role_review=checked;
      else base.reasons.push('missing-or-edited-check');
      // Never let a later wording heuristic override an explicit source hold.
      role=checked?.confirmed ? checked.actor_role : null;
    }
  } else {
    actor_scope=item.rule;
    // The parent label is locked to the exact reviewed name and description
    // by the cohort digest. The two Philip Morris businesses never share an ID.
    const slug=id.split(':')[0];
    entity_id=actor_scope==='parent' ? (slug==='philip-morris'?'philip-morris-international':slug) :
      explicitActors.get(item.number)??null;
  }
  const p=party(entity_id,actor_scope,role);
  base.parties.push(p);
  if(!role) base.reasons.push('role-unresolved');
  if(!days && !base.reasons.includes('missing_date')) base.reasons.push('event-date-needed');
  if(!entity_id) base.reasons.push('identity-unresolved');
  if(!actor_scope) base.reasons.push('scope-unresolved');
  if(base.event_id==='sec-2023-4') {
    base.review_status='quarantined';
    base.reasons.push('split-event');
  }
  if(!base.reasons.length && p.attribution_key) base.review_status='draft';
  return base;
}

export function dryRun(entries) {
  const rows=entries.map(classify);
  const matches=rows.filter(r=>r.rule==='alias');
  const queue=rows.filter(r=>r.review_status!=='draft');
  const summary={
    records:rows.length, unknown_or_modified:rows.filter(r=>r.rule==='unrecognized').length,
    missing_from_archive:cohort.length-new Set(rows.map(r=>r.number).filter(Boolean)).size,
    role_checks:rows.filter(r=>r.role_review).length,
    primary_role_support:rows.filter(r=>r.role_review?.confirmed).length,
    alias_rows:matches.length, distinct_names:new Set(matches.map(r=>r.entity)).size,
    alias_checks:matches.filter(r=>r.role_review).length,
    alias_roles_confirmed:matches.filter(r=>r.role_review?.confirmed).length,
    mapped_names:matches.filter(r=>r.identity.entity_id).length,
    distinct_ids:new Set(matches.map(r=>r.identity.entity_id).filter(Boolean)).size,
    role_candidates:matches.filter(r=>r.parties[0].actor_role).length,
    role_unresolved:matches.filter(r=>!r.parties[0].actor_role).length,
    ownership_or_scope_supported:matches.filter(r=>r.identity.actor_scope).length,
    alias_drafts:matches.filter(r=>r.review_status==='draft').length,
    prior_scope_drafts:rows.filter(r=>scopes.includes(r.rule)).length,
    multi_party_holds:queue.filter(r=>r.rule==='multi').length,
    amazon_holds:queue.filter(r=>r.rule==='amazon-victim').length,
    drafts:rows.length-queue.length, manual_review:rows.filter(r=>r.review_status==='review').length,
    quarantined:rows.filter(r=>r.review_status==='quarantined').length
  };
  return {summary,rows,queue};
}
