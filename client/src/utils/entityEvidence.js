import {isPublished} from './attribution.js';
import {ownershipEvidence} from './ownershipEvidence.js';
import {additionalIssuerIds} from './additionalGroups.js';
export const key=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
 .replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'');
export const groupIds={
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

// Both company reports and product screening require the exact verified party.
// A filing group, a mention or a shared URL cannot add a finding.
export function directFindings(entityId,findings){
 return entityId?findings.filter(f=>isPublished(f)&&f.entity_id===entityId):[];
}
