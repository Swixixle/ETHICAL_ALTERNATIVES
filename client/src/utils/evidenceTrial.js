// Fictional controlled examples. The passage matching and timeline rules are
// shared with the live records. These fixtures are never part of the index.
import {supportsClaim,excerpt,resolveHistory} from './reviewGate.js';

const party='Retailer R';
const base={actor:party,source:'Fictional regulator',date:'2026-02-05',checked:'2026-12-28',
  topic:'Recycled fiber',url:'https://example.org/D2',locator:'D2 §1 · first sentence',
  status:'finding',summary:'The regulator found a discrepancy in the stated recycled content.',
  quote:'Retailer R advertised 80% recycled fiber for the jacket, which contained 40%.',
  limit:'This finding covers the fiber claim alone.'};
const documents={
  finding:base,
  other:{...base,topic:'Repair service',locator:'D2 §1 · second sentence',status:'settlement',
    quote:'The repair-service allegation is settled without admission or finding.'},
  repeat:{...base,url:'https://example.org/P1',locator:'P1 · article',status:'report',
    quote:'A complaint alleges that the jacket contained less recycled fiber than advertised.'},
  missing:{...base,url:'https://example.org/not-in-record',locator:'Missing reference',quote:''}
};
const vacated={...base,date:'2026-03-03',url:'https://example.org/D3',status:'vacated',
  locator:'D3 §1',quote:'The finding in D2 §1 is vacated. No replacement finding is made.',
  summary:'The finding was set aside. The record contains no replacement finding.'};
const step=(p,id,updates)=>({...p,matter:'jacket',claim:'A',id,updates,proof:excerpt(p)});

export function runTrial({stage='D2',citation='finding',articles=3}={}){
  if(!['D1','D2','D3'].includes(stage)||![1,3].includes(articles)||!Object.hasOwn(documents,citation))throw Error('Unknown trial');
  const selected=documents[citation];
  const origins=['C1',...Array(articles).fill('C1')];
  const settlement=stage==='D1';
  const exists=!settlement&&citation!=='missing';
  const supported=exists&&supportsClaim({...base,url:selected.url,proof:excerpt(selected)},base);
  const steps=supported?[step(base,'D2')]:[];
  if(stage==='D3'&&supported)steps.push(step(vacated,'D3','D2'));
  const history=resolveHistory(steps)?.history||[];
  const standing=history.at(-1)?.status==='finding';
  const status=standing?'Documented finding':'Cannot decide';
  const wording=settlement?'The parties settled both allegations without admissions or factual findings.':
    !supported?'The selected citation cannot establish the recycled content claim. The repair claim was settled without a finding.':
    standing?base.summary+' The repair claim was settled without a finding.':
    'The regulator made a finding about recycled content and later set it aside. No replacement finding appears. The repair claim remains unresolved.';
  return {exists,supported,selected,standing,history,wording,A:status,B:'Cannot decide',
    originals:new Set(origins).size,confirmations:new Set(origins.slice(1).filter(x=>x!==origins[0])).size};
}
