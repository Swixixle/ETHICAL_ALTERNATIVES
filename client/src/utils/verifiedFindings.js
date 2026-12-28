import {additionalEvents} from './additionalEvents.js';
import {companyProof} from './reviewGate.js';
import {publicFindings} from './attribution.js';

// Manually checked party-specific receipts. The effective range is the day
// of this action, not a claim about control before or after it.
export const reviewedEvents = [
  {
    event_id: 'ftc-182-3012-refunds', review_status: 'verified',
    date: '2026-10-15', topic: 'Money transfers',
    question: 'How do staff identify possible wire transfer scams before sending funds?',
    parties: [{
      entity_id: 'walmart', entity: 'Walmart Inc.',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2026-10-15', effective_to: '2026-10-15',
      review_status: 'verified', disposition: 'settlement',
      status: 'Refunds announced after settlement',
      summary: 'The FTC announced more than $9.8 million in consumer refunds after Walmart settled allegations about fraud involving its money transfer services in 2025.',
      reference: 'FTC v. Walmart Inc. · 1:22-cv-03372 · refund announcement',
      primary_source_url: 'https://www.ftc.gov/news-events/news/press-releases/2026/10/ftc-sends-more-98-million-consumers-harmed-walmarts-failure-stop-scammers-used-its-wire-transfer',
      source: 'Federal Trade Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'eeoc-4-26-mc-00128-application', review_status: 'verified',
    date: '2026-02-04', topic: 'Employment practices',
    question: 'Can you provide the latest court update on the EEOC request and explain how you review hiring decisions?',
    parties: [{
      entity_id: 'nike', entity: 'NIKE, Inc.',
      actor_scope: 'parent', actor_role: 'respondent',
      effective_from: '2026-02-04', effective_to: '2026-02-04',
      review_status: 'verified', disposition: 'pending',
      status: 'Subpoena enforcement announced',
      summary: 'The EEOC announced that it had asked a court to compel records in a race discrimination investigation. That request did not establish discrimination.',
      reference: 'EEOC v. NIKE, Inc. · 4:26-mc-00128',
      primary_source_url: 'https://www.eeoc.gov/newsroom/eeoc-files-subpoena-enforcement-action-against-nike',
      source: 'U.S. Equal Employment Opportunity Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'dcd-1-20-cv-03010-1462', review_status: 'verified',
    date: '2025-12-05', topic: 'Search competition',
    question: 'Can we license individual apps without agreeing to preload a search service?',
    parties: [{
      entity_id: 'google', entity: 'Google LLC',
      actor_scope: 'subsidiary', actor_role: 'defendant',
      effective_from: '2025-12-05', effective_to: '2025-12-05',
      review_status: 'verified', disposition: 'judgment',
      status: 'District court judgment',
      summary: 'The court barred Google from making licenses for Google Play or other apps conditional on distributing or preloading Google Search on U.S. devices.',
      reference: '1:20-cv-03010-APM · document 1462 · section III.A, p. 2',
      primary_source_url: 'https://www.justice.gov/atr/media/1421546/dl#page=2',
      source: 'U.S. District Court for the District of Columbia', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'wdwa-2-23-cv-00932-535', review_status: 'verified',
    date: '2025-09-25', topic: 'Prime subscriptions',
    question: 'Where do customers agree to recurring charges, and how can they cancel?',
    parties: [{
      entity_id: 'amazon', entity: 'Amazon.com, Inc.',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2025-09-25', effective_to: '2025-09-25',
      review_status: 'verified', disposition: 'settlement',
      status: 'Stipulated court order',
      summary: 'The order resolving the FTC’s Prime subscription case set a $1 billion civil penalty and $1.5 billion in consumer relief. These figures describe the order, not amounts already distributed.',
      reference: '2:23-cv-00932-JHC · document 535 · p. 8',
      primary_source_url: 'https://www.ftc.gov/system/files/ftc_gov/pdf/Amazon-ROSCA-Order-Filed_0.pdf#page=8',
      source: 'U.S. District Court for the Western District of Washington', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'ftc-221-0158-dismissal', review_status: 'verified',
    date: '2025-05-22', topic: 'Retail competition',
    question: 'Which discounts and promotional terms are available to retailers of our size?',
    parties: [{
      entity_id: 'pepsico', entity: 'PepsiCo, Inc.',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2025-05-22', effective_to: '2025-05-22',
      review_status: 'verified', disposition: 'dismissed',
      status: 'FTC voted to dismiss',
      summary: 'The FTC voted to dismiss its price discrimination lawsuit without prejudice. The vote did not establish that PepsiCo violated the law.',
      reference: 'FTC Dismisses Lawsuit Against PepsiCo · FTC matter 221 0158',
      primary_source_url: 'https://www.ftc.gov/news-events/news/press-releases/2025/05/ftc-dismisses-lawsuit-against-pepsico',
      source: 'Federal Trade Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'doj-23-1261', review_status: 'verified',
    date: '2023-11-09', topic: 'Hiring practices',
    question: 'How do you document equal access to job openings and applications?',
    parties: [{
      entity_id: 'apple', entity: 'Apple Inc.',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2023-11-09', effective_to: '2023-11-09',
      review_status: 'verified', disposition: 'settlement',
      status: 'Settlement announced',
      summary: 'The Justice Department announced a settlement over alleged citizenship discrimination in recruitment. The agreement required $6.75 million in civil penalties and an $18.25 million back pay fund.',
      reference: 'Justice Department press release 23-1261',
      primary_source_url: 'https://www.justice.gov/archives/opa/pr/justice-department-secures-25-million-landmark-agreement-apple-resolve-employment',
      source: 'U.S. Department of Justice', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'cpsc-21-111', review_status: 'verified',
    date: '2021-04-14', topic: 'Product recall',
    question: 'Have you checked the item numbers of any remaining Cat & Jack rompers against recall 21-111?',
    parties: [{
      entity_id: 'target', entity: 'Target Corporation',
      actor_scope: 'parent', actor_role: 'recalling_firm',
      effective_from: '2021-04-14', effective_to: '2021-04-14',
      review_status: 'verified', disposition: 'recall',
      status: 'Recall announced',
      summary: 'Target recalled specific Cat & Jack Baby Heart Ears rompers because the knee decorations could detach and pose a choking hazard. The notice lists the affected item numbers.',
      reference: 'CPSC recall 21-111',
      primary_source_url: 'https://www.cpsc.gov/Recalls/2021/Target-Recalls-Cat-Jack-Baby-Rompers-Due-to-Choking-Hazard',
      source: 'U.S. Consumer Product Safety Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'epa-fremont-2019-03-31', review_status: 'verified',
    date: '2019-03-31', topic: 'Hazardous waste',
    question: 'Can you share the most recent hazardous waste inspection for the plant making our order?',
    parties: [{
      entity_id: 'tesla', entity: 'Tesla Motors Inc.',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2019-03-31', effective_to: '2019-03-31',
      review_status: 'verified', disposition: 'settlement',
      status: 'Settlement announced',
      summary: 'The EPA announced a settlement covering hazardous waste handling at the Fremont, California plant. It included a $31,000 penalty and equipment for the local fire department.',
      reference: 'U.S. EPA settles with Tesla over hazardous waste violations at Fremont, Calif., facility',
      primary_source_url: 'https://www.epa.gov/newsreleases/us-epa-settles-tesla-over-hazardous-waste-violations-fremont-calif-facility',
      source: 'U.S. Environmental Protection Agency', checked: '2026-12-27'
    }]
  },
  ...additionalEvents
];

// Role validation and source support are independent requirements.
export function evaluateFindings(events) {
  return publicFindings(events).flatMap(f=>{
    const proof=companyProof(f);
    return proof ? [Object.freeze({...f,checked:proof.checked,proof})] : [];
  });
}
export const verifiedFindings = Object.freeze(evaluateFindings(reviewedEvents));

// A stale or tampered API response cannot introduce new claims, edit a phrase,
// change a role or swap in a different document. Reject duplicate party keys.
export function acceptFindings(rows){
  if(!Array.isArray(rows))return [];
  return verifiedFindings.filter(local=>{
    const matches=rows.filter(row=>row?.attribution_key===local.attribution_key);
    const row=matches[0];
    return matches.length===1 && Object.keys(local).every(k=>k==='proof'
      ? Object.keys(local.proof).every(field=>row.proof?.[field]===local.proof[field])
      : row[k]===local[k]);
  });
}
