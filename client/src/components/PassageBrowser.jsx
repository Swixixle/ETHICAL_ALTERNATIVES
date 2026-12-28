import React,{useState} from 'react';
import {reviewLibrary,currentRecords,historyFor} from '../utils/reviewLedger.js';
import {makers} from '../utils/makerLedger.js';
import {CheckedNote} from './Evidence.jsx';

const documents=reviewLibrary(makers);
const groups=currentRecords(documents);
const term=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const examples=[['timelines','Case updates'],['ownership','Ownership'],['reports','Reporting'],['all','All records']];
const matches=(item,filter)=>filter==='all'||(filter==='timelines'&&historyFor(item))||
 (filter==='ownership'&&item.status==='ownership')||(filter==='reports'&&['report','allegation'].includes(item.status));
export default function PassageBrowser({all=false}){
 const [filter,set]=useState(all?'all':'timelines'),[query,search]=useState(''),[limit,expand]=useState(8);
 const normalized=term(query);
 const records=groups.filter(row=>matches(row,filter) && (historyFor(row)?.history||[row]).some(part=>
  [part.actor,part.topic,part.status,part.summary,part.source,part.proof.quote,part.proof.limit].some(t=>term(t).includes(normalized))));
 return <section id="collection" className="ea-browser" aria-label="Reviewed records">
   <small>Source collection &nbsp; / &nbsp; {documents.length} documents</small>
   <h2>Read the passage in context</h2>
   <p>Check the party, date and source behind a statement. One case can have several documents. News coverage may repeat an earlier account.</p>
   <div className="buttons">
     <input type="search" aria-label="Search checked passages" value={query} placeholder="Search any company, topic or passage" onChange={e=>{search(e.target.value);set('all');expand(8)}}/>
     {examples.map(([k,title])=><button key={k} aria-pressed={filter===k} onClick={()=>{set(k);search('');expand(8)}}>{title}</button>)}
   </div>
   <div className="ea-count" role="status">{records.length} of {groups.length} records · {documents.length} source documents</div>
   {records.slice(0,limit).map(row=><CheckedNote key={row.url} item={row}/>)}
   {!records.length&&<p>No checked passages match. Try another name or a shorter phrase.</p>}
   {records.length>limit&&<div className="buttons"><button onClick={()=>expand(limit+8)}>Show {Math.min(8,records.length-limit)} more</button></div>}
 </section>;
}
