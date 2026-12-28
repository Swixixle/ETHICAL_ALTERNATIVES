import {CheckedNote} from './Evidence.jsx';
import {archiveMatches} from '../utils/reviewLedger.js';
import React, {useState} from 'react';
import './Research.css';

const kinds={round:'Search rounds',report:'Saved report',category:'Category pass',context:'Background',receipt:'Receipt'};
const title=s=>(s||'').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const calendar=d=>d && new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const reports='https://github.com/Swixixle/ETHICAL_ALTERNATIVES/blob/4675ab291c5d1bc273cdbce18c0d3fe4804e78e2/';
const newTab={target:'_blank',rel:'noreferrer noopener'};
function CheckHistory({r}){
  const [open,setOpen]=useState(!r.items.length);
  return <details className="ea-log" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Perplexity Sonar checks · {r.checks.length} saved {r.checks.length===1?'result':'results'}</summary>
    <p>These comparisons ran separately from deep research. A discrepancy flags a difference for review. It does not establish which account is correct.</p>
    {r.checks.map((c,i)=><a key={i} href={reports+c.report} {...newTab}>{calendar(c.date)} · {title(c.status.toLowerCase())} · {c.report.split('/').pop()} ↗</a>)}
    {!r.checks.length&&<p>No successful Sonar comparison was recovered for this ID.</p>}
  </details>;
}

function ResearchNotes({r,slug}){
  const count=k=>r.items.filter(x=>x.kind===k).length;
  return <div className="ea-notes">
    {r.rounds.length>0 && <details className="ea-log"><summary>{r.rounds.length} saved rounds · {count('round')} entries · {calendar(r.rounds[0][2])}</summary>
      <p>Each pass could return multiple entries for one event. Zero means the saved pass contained no entries.</p>
      {r.rounds.map(([topic,n,stamp,size])=><div key={topic+n}>{title(topic)} · Round {n} · {stamp.slice(11,16)} UTC · {size} {size===1?'entry':'entries'}</div>)}
    </details>}
    {slug==='target' && <p>April 11, 2026 · The saved output contains {count('report')} report entries, {count('category')} category entries and {count('context')} background references. The dry run skipped the database write. The report and category lists overlap.</p>}
    {r.receipt && <p>The {calendar(r.receipt.date)} receipt lists {r.receipt.links} URLs and reports {r.receipt.reported} incidents. {slug==='target'?'Its incident fingerprint differs from the saved report. The two remain separate.':slug==='chevron'?'Only its source list and counts were recovered. The underlying report is missing.':'Its source list overlaps the search rounds. A common link does not establish a match between incidents.'}</p>}
    {!r.items.length && <p>{r.listed?'The original project lists a deep investigation for this organization. Its detailed results could not be recovered.':'No deep research file was recovered for this profile.'}</p>}
    <CheckHistory r={r}/>
  </div>;
}

export function Overview({stats}){
  return <section className="intro rs-home">
    <small>April 2026 &nbsp; / &nbsp; Research archive</small>
    <h1>Follow the sources.</h1>
    <p>Choose an organization to browse its saved sources. Select “Checked passages” to read the excerpts behind reviewed statements and see how a case changed over time.</p>
    <div className="rs-stats">{[[stats.recovered,'Organizations with sources'],[stats.urls,'Distinct URLs'],[stats.rounds,'Search rounds']].map(([value,name])=><div key={name}><strong>{value}</strong>{name}</div>)}</div>
    <p>Of {stats.listed} organizations listed for deep research, {stats.recovered} have saved material. This includes {stats.receipts} historical receipts. The other {stats.listed-stats.recovered} are listed under “Missing reports.”</p>
    <p>Separate Sonar comparisons survive for {stats.checked} profile IDs. The original profile versions remain available in the Black Book.</p>
    <p><a href="/research/pepsico#passages">Follow an allegation through its dismissal →</a></p>
    <a href="/research/target">See why Target’s report and receipt differ ↗</a>
  </section>;
}

export function bySource(items){
  const groups=new Map();
  for(const row of items){
    if(!groups.has(row.url))groups.set(row.url,[]);
    groups.get(row.url).push(row);
  }
  return Array.from(groups.entries()).sort((a,b)=>{
    const last=x=>x[1].reduce((val,r)=>r.date>val?r.date:val,'');
    return last(b).localeCompare(last(a))||a[0].localeCompare(b[0]);
  });
}

function Citation({url,items,review}){
  const link=new URL(url);
  const topics=[...new Set(items.map(x=>x.category).filter(c=>c!=='receipt'))];
  const statuses=[...new Set(items.map(x=>x.outcome).filter(Boolean))];
  const host=link.hostname.replace(/^www\./,'');
  let name=link.pathname.split('/').filter(Boolean).at(-1)||'';
  try{name=decodeURIComponent(name)}catch{}
  const readable=name.replace(/\.(pdf|s?html?|aspx?)$/i,'').replace(/[-_]+/g,' ').trim();
  return <article className="rs-link">
    <div className="rs-top"><span>{host}</span><a {...newTab} href={url} aria-label={'Open source at '+host}>Open source ↗</a></div>
    <h3>{readable.length>14 && /[a-z]{3}/i.test(readable)?title(readable):title(topics.join(' · ')||'Receipt source')}</h3>
    {review?<CheckedNote item={review}/>:<p className="rs-unchecked">Archive only · No passage checked here</p>}
    <p className="rs-tags">{[...new Set(items.map(x=>kinds[x.kind]))].join(' · ')}{statuses.length>1&&' · Multiple outcome labels'}</p>
    <details>
      <summary>{items.length===1?'View saved entry':'View '+items.length+' saved entries'}</summary>
      {items.map((x,i)=><div className="rs-line" key={i}>
        <span>{kinds[x.kind]}{x.round?' '+x.round:''} · Saved {calendar(x.saved)}</span>
        {x.kind!=='receipt'&&<>
          <b>{[x.date,title(x.category),title(x.outcome)].filter(Boolean).join(' · ')}</b>
          <div>{[x.entity,x.agency_or_court,title(x.source_type)].filter(Boolean).join(' · ')}</div>
        </>}
      </div>)}
      <a href={url} {...newTab}>{url}</a>
    </details>
  </article>
}
export default function Research({name,slug,r}){
  const [query,setQuery]=useState('');
  const [kind,setKind]=useState('');
  const [topic,setTopic]=useState('');
  const [status,setStatus]=useState('');
  const [limit,setLimit]=useState(10);
  const matches=archiveMatches(slug,r.items);
  const [scope,show]=useState(()=>location.hash==='#passages'&&matches.size?'checked':'all');
  const normalized=query.trim().toLowerCase();
  const items=r.items.filter(x=>(scope==='all'||matches.has(x.url)===(scope==='checked'))&&(!kind||kind===x.kind)&&(!topic||topic===x.category)&&(!status||x.outcome===status)&&
    (!normalized||[...Object.values(x),matches.get(x.url)?.summary,matches.get(x.url)?.actor,matches.get(x.url)?.limit].join(' ').replaceAll('_',' ').toLowerCase().includes(normalized)));
  const groups=bySource(items);
  function reset(){show('all');setQuery('');setKind('');setTopic('');setStatus('');setLimit(10)}
  function select(field,value,set,label){
    const values=[...new Set(r.items.map(x=>x[field]).filter(Boolean))].sort();
    if(values.length<2)return null;
    return <select aria-label={label} value={value} onChange={e=>{set(e.target.value);setLimit(10)}}>
      <option value="">{label}</option>
      {values.map(k=><option key={k} value={k}>{field==='kind'?kinds[k]:title(k)}</option>)}
    </select>
  }
  return <section className="rs">
    <small>Research archive · April 2026</small>
    <h1>{name}</h1>
    <p>Research is grouped by organization. It cannot be tied to a particular saved profile version.</p>
    <ResearchNotes r={r} slug={slug}/>
    {r.urls>0 && <>
      <h2>Source links</h2>
      <p>We checked specific passages in {matches.size} of {r.urls} linked documents. Only the statements beside those passages have been reviewed. Repeated links do not count as additional confirmation.</p>
      <div className="buttons rs-proof-filter" role="group" aria-label="Passage review">
        {[['all','All links'],['checked','Checked passages · '+matches.size],['other','Archive only · '+(r.urls-matches.size)]].map(([value,label])=>
          <button key={value} aria-pressed={value===scope} onClick={()=>{show(value);setLimit(10)}}>{label}</button>)}
      </div>
      <p>Saved entries are historical AI extractions. They may refer to another party or have an outdated outcome.</p>
      <div className="buttons rs-tools">
        <input aria-label="Search research" type="search" placeholder="Source, agency, entity or year" value={query} onChange={e=>{setQuery(e.target.value);setLimit(10)}}/>
        {select('kind',kind,setKind,'All materials')}
        {select('category',topic,setTopic,'All topics')}
        {select('outcome',status,setStatus,'All outcomes')}
        {(scope!=='all'||kind||topic||status||query)&&<button onClick={reset}>Clear filters</button>}
      </div>
      <div role="status" className="rs-count">{groups.length} of {r.urls} URLs · {items.length} saved {items.length===1?'entry':'entries'}</div>
      {!groups.length&&<p>Try a different term or clear the filters.</p>}
      {groups.slice(0,limit).map(([url,records])=><Citation key={url} url={url} items={records} review={matches.get(url)}/>)}
      {limit<groups.length&&<div className="buttons"><button onClick={()=>setLimit(limit+10)}>Show {Math.min(10,groups.length-limit)} more links</button></div>}
    </>}
  </section>
}
