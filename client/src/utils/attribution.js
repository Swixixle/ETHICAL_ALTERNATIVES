// Public findings are per party and per event. Never infer parties from a filing
// group, a research folder, a shared docket URL or an ownership relationship.
export const scopes = ['parent','subsidiary','franchisee','individual_executive','supplier','facility'];
const actionRoles = ['defendant','respondent','settling_party','recalling_firm'];
const otherRoles = ['victim','witness','beneficiary','regulator','plaintiff','claimant'];
const dispositions = ['allegation','settlement','judgment','dismissed','pending','recall'];
const text = v => typeof v === 'string' && !!v.trim();
const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const primary = url => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password &&
      u.hostname.endsWith('.gov') && u.pathname !== '/';
  } catch { return false; }
};

export function partyKey(eventId, party) {
  return JSON.stringify([eventId,party.entity_id,party.actor_scope,party.actor_role,
    party.effective_from,party.effective_to]);
}

// Validate at both boundaries. An old cached feed or an unreviewed import must
// fail closed. Roles such as victim and plaintiff can live in the private ledger.
export function isPublished(f) {
  return f?.review_status === 'verified' && f.slug === f.entity_id &&
    [f.event_id,f.entity_id,f.entity,f.reference,f.source,f.status,f.summary,f.topic].every(text) &&
    f.attribution_key === partyKey(f.event_id,f) &&
    scopes.includes(f.actor_scope) && actionRoles.includes(f.actor_role) &&
    dispositions.includes(f.disposition) &&
    (f.actor_role === 'recalling_firm') === (f.disposition === 'recall') &&
    f.primary_source_url === f.url && primary(f.url) &&
    [f.checked,f.date,f.effective_from,f.effective_to].every(day) &&
    f.effective_from <= f.date && f.date <= f.effective_to && f.date <= f.checked;
}

export function publicFindings(events) {
  const approved = [];
  const counts = new Map();
  for (const e of events) counts.set(e?.event_id,(counts.get(e?.event_id)||0)+1);
  for (const event of events) {
    if (event?.review_status !== 'verified' || !Array.isArray(event.parties)) continue;
    // An event with unsplit parties or any unresolved party stays private.
    if (counts.get(event.event_id)!==1 ||
        !event.parties.every(p => p?.review_status === 'verified' && text(p.entity_id) &&
          (actionRoles.includes(p.actor_role) || otherRoles.includes(p.actor_role)))) continue;
    const subjects = new Set(event.parties.map(p=>p.entity_id));
    if (subjects.size !== event.parties.length) continue;
    const projected = [];
    for (const p of event.parties) {
      if (otherRoles.includes(p.actor_role)) continue;
      const key = partyKey(event.event_id,p);
      const question=p.question || (event.parties.length===1 ? event.question : null);
      const f = {
        event_id:event.event_id, date:event.date, topic:event.topic,
        ...(text(question) && {question}),
        ...(p.disposition==='recall'&&Array.isArray(p.item_ids)&&p.item_ids.every(text)&&{item_ids:p.item_ids}),
        entity_id:p.entity_id, slug:p.entity_id, entity:p.entity,
        actor_scope:p.actor_scope, actor_role:p.actor_role, attribution_key:key,
        effective_from:p.effective_from, effective_to:p.effective_to,
        disposition:p.disposition, status:p.status, summary:p.summary,
        review_status:p.review_status, source:p.source, checked:p.checked,
        reference:p.reference, primary_source_url:p.primary_source_url, url:p.primary_source_url
      };
      // No docket total or event-level narrative can flow into this projection.
      projected.push(f);
    }
    if (projected.every(isPublished)) approved.push(...projected);
  }
  return approved;
}
