import {catalog} from '../../client/src/utils/scanCatalog.js';
import {garments} from '../../client/src/utils/garments.js';
import {makers} from '../../client/src/utils/makerLedger.js';
import {validListing} from '../../client/src/utils/productLedger.js';

// The same listing can appear in the label reader and visual matcher. Check
// it once. A reused ID cannot assign one product's status to another.
const products=new Map();
for(const p of [...catalog,...garments]){
 if(!validListing(p))throw Error('Unreviewed product in public inventory');
 const seen=products.get(p.sku_id);
 if(seen&&(seen.availability_url!==p.availability_url||seen.maker_id!==p.maker_id))
  throw Error('Conflicting product identity '+p.sku_id);
 if(!seen)products.set(p.sku_id,p);
}
export const inventory=[...products.values()];
export const targets=inventory.map(p=>({
 sku_id:p.sku_id,maker_id:p.maker_id,maker:p.maker,name:p.name,category:p.category,
 aliases:makers.find(m=>m.entity_id===p.maker_id).aliases,
 origins:makers.find(m=>m.entity_id===p.maker_id).origins,availability_url:p.availability_url,
 ...(p.specification&&{specification:p.specification}),
 ...(p.merchant_product_id&&{product_id:p.merchant_product_id})
}));
