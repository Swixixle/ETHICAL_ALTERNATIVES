// Offline replay. Re-read a bounded set of official pages, never arbitrary
// URLs from a receipt. Retain a hash for the fresh observation as well.
import {createHash} from 'node:crypto';
import {getPage,storefront} from './import.mjs';
export async function recheck(queue,fetcher=fetch){
 const feeds={},sources={},failed=[];
 if(queue.summary.source!=='merchant_feed')throw Error('Only live merchant batches may be reconciled');
 const jobs=new Map();
 for(const r of queue.receipts){
  const {maker:m,origin}=storefront(r.storefront_id);
  const u=new URL(r.source_url);
  if(origin!==u.origin||u.username||u.password||u.hash||r.id!==m.entity_id+'#'+u.searchParams.get('page')||
    !/^\/products\.json\?limit=(?:100|[1-9]\d?)&page=(?:[1-9]|1\d|20)$/.test(u.pathname+u.search))throw Error('Unknown storefront receipt');
  if(!jobs.has(m.entity_id))jobs.set(m.entity_id,new Map());
  jobs.get(m.entity_id).set(r.id,u.href);
 }
 const pending=[...jobs];
 async function work(){
  while(pending.length){
   const [id,pages]=pending.shift();feeds[id]=[];
   for(const [key,url] of pages){
    try{
     const bytes=await getPage(url,fetcher);
     const {products}=JSON.parse(bytes);
     if(!Array.isArray(products)||products.length>100)throw Error('Invalid response');
     sources[key]={url,sha256:createHash('sha256').update(bytes).digest('hex'),checked_at:new Date().toISOString(),product_ids:products.map(p=>String(p.id))};
     feeds[id].push(...products);
     await new Promise(r=>setTimeout(r,350));
    }catch{failed.push(key);break}
   }
  }
 }
 await Promise.all([work(),work(),work()]);
 return {feeds,sources,failed};
}
