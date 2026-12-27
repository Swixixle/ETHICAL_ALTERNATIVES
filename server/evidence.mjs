import {readFileSync} from 'node:fs';
import {updateFilings} from './filings.mjs';
import {ownershipEvidence} from '../client/src/utils/ownershipEvidence.js';
import {verifiedFindings} from '../client/src/utils/verifiedFindings.js';

export const seed=JSON.parse(readFileSync(new URL('./filings-seed.json',import.meta.url),'utf8'));
export function evidenceService(app,{refresh=true}={}){
 let filings=seed, running=false;
 const halfDay=12*3600*1000;
 async function sync(){
  if(running)return;
  running=true;
  try{filings=await updateFilings(filings)}
  catch{console.warn('SEC refresh incomplete. Keeping saved filings.')}
  finally{running=false}
 }
 // One identical public response for everyone. No customer search or file endpoint.
 app.get('/api/v1/evidence',(_,res)=>{
  res.set('Cache-Control','no-cache');
  res.json({version:1,relationships:ownershipEvidence,findings:verifiedFindings,filings});
 });
 if(refresh){
  if(Object.values(seed).some(s=>Date.now()-Date.parse(s.checked)>halfDay))void sync();
  setInterval(sync,halfDay).unref();
 }
}
