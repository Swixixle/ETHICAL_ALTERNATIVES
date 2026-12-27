import {readFileSync} from 'node:fs';
import {makers,supplierFor} from '../../client/src/utils/makerLedger.js';
import {ownershipEvidence} from '../../client/src/utils/ownershipEvidence.js';
import {verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {inventory} from './inventory.mjs';

// Only public, reviewed identities are screened locally. Never send uploaded
// company names or a customer query to a regulator or a shopping site.
const issuers=JSON.parse(readFileSync(new URL('../filings-seed.json',import.meta.url),'utf8'));
export const directory=[
 ...makers.map(m=>({entity_id:m.entity_id,names:[m.name,...m.aliases]})),
 ...ownershipEvidence.map(r=>({entity_id:'brand:'+r.brand,names:[r.brand,...r.aliases]})),
 ...Object.entries(issuers).map(([key,r])=>({entity_id:'issuer:'+key,names:[r.name]})),
 ...verifiedFindings.map(f=>({entity_id:'party:'+f.entity_id,names:[f.entity]}))
];
for(const p of inventory){
 const supplier=supplierFor(p);
 if(supplier&&!directory.some(e=>e.entity_id===supplier.entity_id))
  directory.push({entity_id:supplier.entity_id,names:[supplier.name]});
}
