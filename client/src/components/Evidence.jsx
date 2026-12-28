import React from 'react';
import {canonicalRecord,companyEvidence,evidenceLink,evidenceCounts} from '../utils/evidenceScope.js';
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

export function Proof({item,expanded=false}){
  const chain=historyFor(item);
  if(!canonicalRecord(item))return null;
  const link=!expanded&&typeof location!=='undefined'&&location.protocol!=='file:'&&evidenceLink(item);
  return <details className="ea-proof" open={expanded||undefined}>
    <summary>{chain?'Show evidence and timeline':'Show evidence'}</summary>
    {chain ? chain.history.map((r,i)=><Passage key={r.id} item={r} step={i?'Follow-up':'Original'}/>) :
      <Passage item={item}/>}
    {link&&<a className="ea-permalink" href={link} {...newTab}>Open this record in Evidence Lab ↗</a>}
  </details>;
}

export function CheckedNote({item,expanded=false}){
  const chain=historyFor(item);
  if(!canonicalRecord(item))return <p>Record unavailable. Recheck the source.</p>;
  const changed=chain && chain.current.url!==item.url;
  return <section className="ea-note">
    <div className="ea-doc">{[item.actor,item.date,names[item.status]].filter(Boolean).join(' · ')}</div>
    {changed&&<p><b>Later update · {chain.current.date}</b> {chain.current.summary}</p>}
    <p>{item.summary}</p>
    {item.slug&&!expanded&&<small className="ea-caveat">{item.proof.limit}</small>}
    <Proof item={item} expanded={expanded}/>
  </section>;
}

export function RelatedEvidence({items}){
  if(!items.length)return null;
  return <details className="ea-related">
    <summary>Archive context · {items.length} {items.length===1?'record':'records'}</summary>
    <p>Check the party named on each document. These records can concern another company, franchise or product. They do not affect grades or direct action counts.</p>
    {items.map(item=><CheckedNote key={item.url} item={item}/>)}
  </details>;
}

export function EvidenceSummary({direct=[],food=[],context=[],ownership,group=[]}){
  const named=[...direct,...food,...(ownership?[ownership]:[])];
  const all=evidenceCounts([...named,...context,...group]);
  if(!all.records)return null;
  const parts=[[named.length,'For this name'],[group.length,'Group only'],[context.length,'Archive context']];
  return <section className="ea-scope" aria-label="Evidence coverage">
    <div>{parts.filter(([n],i)=>n||!i).map(([n,title])=><span key={title}>{title} <b>{n}</b></span>)}</div>
    <small>{all.documents} source {all.documents===1?'document':'documents'}{all.timelines?' · '+all.timelines+(all.timelines===1?' case with a follow-up':' cases with follow-ups'):''}. Counts show how much we reviewed.</small>
  </section>;
}

export function ProfileEvidence({slug,items,name}){
  const rows=verifiedFindings.filter(f=>f.entity_id===slug).map(companyRecord);
  const count=archiveMatches(slug,items).size;
  const {food,context}=companyEvidence(name,slug);
  return <div className="ea-profile-proof">
    <EvidenceSummary direct={rows} food={food} context={context}/>
    {rows.map(item=><CheckedNote item={item} key={item.url}/>)}
    {food.map(item=><CheckedNote key={item.url} item={item}/>)}
    <RelatedEvidence items={context}/>
    {count>0&&<a href={'/research/'+encodeURIComponent(slug)+'#passages'}>Explore {count} archive {count===1?'link':'links'} with checked passages →</a>}
    {!rows.length&&!food.length&&!context.length&&!count&&<p>No passage review is available for this profile. Coverage is incomplete.</p>}
  </div>;
}
