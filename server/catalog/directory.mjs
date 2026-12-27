import {readFileSync} from 'node:fs';
import {makers,supplierFor} from '../../client/src/utils/makerLedger.js';
import {ownershipEvidence} from '../../client/src/utils/ownershipEvidence.js';
import {verifiedFindings} from '../../client/src/utils/verifiedFindings.js';
import {inventory} from './inventory.mjs';

// Only public, reviewed identities are screened locally. Never send uploaded
// company names or a customer query to a regulator or a shopping site.
const issuers=JSON.parse(readFileSync(new URL('../filings-seed.json',import.meta.url),'utf8'));
// Additional merchant labels are screening inputs only. They do not
// establish legal names or aliases for the attribution ledger.
const storefrontNames=new Map([['deans-beans',["Dean's Beans Organic Coffee Company"]],['goex-apparel',['GOEXApparel']]]);
export const directory=[
 ...makers.map(m=>({entity_id:m.entity_id,names:[m.name,...m.aliases,...(storefrontNames.get(m.entity_id)||[])]})),
 ...ownershipEvidence.map(r=>({entity_id:'brand:'+r.brand,names:[r.brand,...r.aliases]})),
 ...Object.entries(issuers).map(([key,r])=>({entity_id:'issuer:'+key,names:[r.name]})),
 ...verifiedFindings.map(f=>({entity_id:'party:'+f.entity_id,names:[f.entity]}))
];
// Additional identity check only. The LA registry and merchant share a
// contact address, which by itself cannot establish a parent or DBA.
// https://data.lacity.org/resource/6rrh-rzua.json?location_account=0002899649-0001-9
directory.push({entity_id:'screen:vector-apparel-projects',names:['Vector Apparel Projects LLC']});
// Related organizations have their own IDs. A lead can trigger review,
// never an allegation against the storefront.
for(const maker of makers){
 for(const party of maker.related||[]){
  if(!directory.some(d=>d.entity_id===party.entity_id))
   directory.push({entity_id:party.entity_id,names:[party.name]});
 }
}
for(const p of inventory){
 const supplier=supplierFor(p);
 if(supplier&&!directory.some(e=>e.entity_id===supplier.entity_id))
  directory.push({entity_id:supplier.entity_id,names:[supplier.name]});
}
