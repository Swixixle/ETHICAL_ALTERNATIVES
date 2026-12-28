import React from 'react';
import {historyFor,companyRecord,archiveMatches} from '../utils/reviewLedger.js';
import {verifiedFindings} from '../utils/verifiedFindings.js';
import './Evidence.css';

const newTab={target:'_blank',rel:'noopener noreferrer'};
const names={pending:'Request',allegation:'Allegation',report:'Reporting',dismissed:'Dismissal',
  closed:'Closeout',warning:'Warning',settlement:'Settlement',judgment:'Judgment',order:'Order',
  plea:'Plea',recall:'Recall',ownership:'Ownership'};

function Passage({item,step}){
  const {proof,source,date,status,summary}=item;
  return <div className="ea-passage">
    <div className="ea-doc">{step && <strong>{step} · </strong>}{names[status]} {date && '· '+date}</div>
    {step&&<p>{summary}</p>}
    <blockquote cite={proof.url}>“{proof.quote}”</blockquote>
    <a href={item.publisherUrl||proof.url} {...newTab}>{source} ↗</a>
    {item.publisherUrl&&<small>Current publisher link · <a href={proof.url} {...newTab}>Original archive link ↗</a></small>}
    <small>{proof.locator}</small>
    <p>{proof.limit}</p>
    <small>Passage checked {proof.checked}</small>
  </div>;
}

export function Proof({item}){
  const chain=historyFor(item);
  if(!item.proof)return null;
  return <details className="ea-proof">
    <summary>{chain?'Show evidence and timeline':'Show evidence'}</summary>
    {chain ? chain.history.map((r,i)=><Passage key={r.id} item={r} step={i?'Follow-up':'Original'}/>) :
      <Passage item={item}/>}
  </details>;
}

export function CheckedNote({item}){
  const chain=historyFor(item);
  const changed=chain && chain.current.url!==item.url;
  return <section className="ea-note">
    <div className="ea-doc">{[item.actor,item.date,names[item.status]].filter(Boolean).join(' · ')}</div>
    {changed&&<p><b>Later update · {chain.current.date}</b> {chain.current.summary}</p>}
    <p>{item.summary}</p>
    <Proof item={item}/>
  </section>;
}

export function ProfileEvidence({slug,items}){
  const rows=verifiedFindings.filter(f=>f.entity_id===slug).map(companyRecord);
  const count=archiveMatches(slug,items).size;
  return <div className="ea-profile-proof">
    {rows.map(item=><CheckedNote item={item} key={item.url}/>)}
    {count>0&&<a href={'/research/'+encodeURIComponent(slug)+'#passages'}>Explore {count} archive {count===1?'link':'links'} with checked passages →</a>}
    {!rows.length&&!count&&<p>No passage review is available for this profile. Coverage is incomplete.</p>}
  </div>;
}
