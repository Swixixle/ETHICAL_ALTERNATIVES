import {verifiedFindings} from './verifiedFindings.js';

// Product-specific leads are separate from the legal party. A brand match can
// prompt a manual lot check. Never treat an absent code as clearance.
export function productNotice(brand,text=''){
 const tag=String(text).slice(0,1500);
 const number=tag.match(/\b206[- ]?09[- ]?(647[6-9]|648[0-2])\b/);
 let id,detail;
 if(brand==='Cat & Jack'||number){
  id='cpsc-21-111';
  detail=number?'Possible item number match · 206-09-'+number[1]+'. Verify the white tag and photo against Target’s Baby Heart Ears romper notice.':
   'For Baby Heart Ears rompers, check the white tag for item numbers 206-09-6476 through 206-09-6482.';
 }else if(brand==='Tide'){
  id='cpsc-24-189';
  detail='For U.S. Tide Pods bags, check the lot code against the 2024 packaging recall. Only specific bags are covered.';
 }
 const record=id&&verifiedFindings.find(f=>f.event_id===id&&f.disposition==='recall');
 if(record)return {detail,reference:record.reference,url:record.url,entity:record.entity};
}
