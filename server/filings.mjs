// Fixed EDGAR issuers only. No customer-supplied query, URL or vendor list leaves the browser.
import {setTimeout as pause} from 'node:timers/promises';
export function snapshot(issuer,data,now=new Date()){
 const {cik,ticker}=issuer;
 if(String(data.cik).padStart(10,'0')!==cik||!data.tickers?.includes(ticker))throw Error('Check issuer');
 const r=data.filings.recent;
 const docs=[];
 for(const [i,form] of r.form.entries()){
  if(!/^(?:10-K|10-Q|8-K|20-F|6-K|40-F)(?:\/A)?$/.test(form))continue;
  const date=r.filingDate[i],accession=r.accessionNumber[i],file=r.primaryDocument[i];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>now.toISOString().slice(0,10)||!/^\d{10}-\d{2}-\d{6}$/.test(accession)||!/^[-a-z0-9_.]+\.html?$/i.test(file))continue;
  docs.push({form,date,accession,url:'https://www.sec.gov/Archives/edgar/data/'+Number(cik)+'/'+accession.replaceAll('-','')+'/'+file});
  if(docs.length>=5)break;
 }
 if(!docs.length)throw Error('No matching documents');
 return {cik,ticker,name:data.name,checked:now.toISOString(),docs};
}
export async function updateFilings(seed,request=fetch){
 const revised={...seed};
 let failures=0;
 for(const [key,item] of Object.entries(seed)){
  try{
   const r=await request('https://data.sec.gov/submissions/CIK'+item.cik+'.json',{
    headers:{'User-Agent':'EthicalAlt Research Bot contact@ethicalalt.org','Accept':'application/json'},signal:AbortSignal.timeout(10000)
   });
   if(r.status===429||r.status===403)break;
   if(!r.ok)throw Error('Unavailable');
   const next=snapshot(item,await r.json());
   // Keep the last successful snapshot if an older feed is returned.
   if(!item.docs||item.docs[0].date<=next.docs[0].date)revised[key]=next;
   failures=0;
  }catch{if(++failures>=4)break}
  await pause(360);
 }
 return revised;
}
