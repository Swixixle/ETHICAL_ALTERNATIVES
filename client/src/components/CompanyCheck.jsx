import {Proof,CheckedNote,RelatedEvidence,EvidenceSummary} from './Evidence.jsx';
import {companyRecord} from '../utils/reviewLedger.js';
import {useCatalog,CatalogMessage,CompanyScreen} from './Catalog.jsx';
import ProductNotice from './ProductNotice.jsx';
import React,{useState,useRef,useEffect,useMemo} from 'react';
import {screenInput} from '../utils/screenInput.js';
import {checkCompanies,watchSignature,needsReview,reportForExport} from '../utils/companyCheck.js';
import {downloadCheck,downloadCsv,printCheck,copyBrief} from '../utils/checkReport.js';
import {watchDelta} from '../utils/watchDelta.js';
import {coverageLabels as labels,questionList,questionsFor,productFor} from '../utils/worklist.js';
import {checkLink} from './Ownership.jsx';
import ProductLead from './ProductLead.jsx';
import './CompanyCheck.css';

const outside={target:'_blank',rel:'noreferrer noopener'};
const watchKey='ethicalalt.follow.v1';
const demo="Ben & Jerry’s\nTalenti\nDove (personal care)\nAmazon";
const day=s=>new Date(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
function readWatch(){
 try{
  const saved=JSON.parse(localStorage.getItem(watchKey)||'[]');
  return Array.isArray(saved)?saved.filter(x=>typeof x?.name==='string'&&typeof x.signature==='string').slice(0,50):[];
 }catch{return []}
}
function initialQuery(){
 try{return location.hash==='#example'?demo:new URLSearchParams(location.hash.slice(1)).get('q')?.slice(0,500)||''}catch{return ''}
}
function citations(sources){
 return sources.map(s=><a className="pr-link" key={s.url} href={s.url} {...outside}>{s.title} ↗</a>);
}
function Case({row,select,shared,single,index,policy}){
 const {input,display,profile,family,group,issuer,findings,peers,suggestions,state}=row;
 const unclear=state==='ambiguous';
 const {food,context,ownership}=row.evidence;
 return <article id={'pr-case-'+index} className="pr-case">
  <div className="pr-case-name">
   <h3>{display}</h3><span className={'pr-tag '+state}>{labels[state]}</span>
  </div>
  {display.toLowerCase()!==input.toLowerCase()&&<small>Entered as {input}</small>}
  {unclear&&<p>Is this the right product? This possible match is excluded from shared groups until confirmed. <button data-local className="pr-quiet" onClick={()=>select(display)}>Use {display}</button></p>}
  {family&&<>
   <p className="pr-group">{unclear?'Possible group':'Corporate group'} <b>{family.group}</b></p>
   <p>{family.note}</p>
   {family.events?.map(e=><p key={e.url} className="pr-history"><a href={e.url} {...outside}>{day(e.date)} ↗</a> · {e.text}</p>)}
   <div className="pr-receipt"><small>Group sources · checked {day(family.asOf)}</small>{citations(family.sources)}</div>
   {peers.length>0&&<details><summary>Other names in this group ({peers.length})</summary><p>{peers.join(' · ')}</p></details>}
  </>}
  {!family&&profile&&<>
   <p><b>Archive lists</b> {profile.parent||'no parent information'}.</p>
   <small>Ownership unconfirmed. This field may name the company itself.</small>
  </>}
  <EvidenceSummary direct={findings.map(companyRecord)} food={food} context={context} ownership={ownership}/>
  {row.maker&&<div className="pr-receipt">
   <b>What the maker documents</b>
   <small>These sources cover specific claims. Ownership, working conditions and enforcement history may still need verification.</small>
   {ownership&&<CheckedNote item={ownership}/>}
   {citations(row.maker.sources)}
  </div>}
  {state==='missing'&&<p>We don’t have a reliable match for this name.</p>}
  {state==='possible'&&<p>These archive entries may be related. Verify the identity before using their records.</p>}
  {suggestions.map(s=><a className="pr-link" key={s.slug} {...outside} href={'/black-book/'+s.slug}>{s.name} · archive ↗</a>)}
  {findings.map(f=><section className="pr-action" key={f.attribution_key}>
   <small>{day(f.date)} · {f.entity} · {f.actor_role.replaceAll('_',' ')} · {f.topic}</small>
   <h4>{f.status}</h4>
   <p>{f.summary}</p>
   <a className="pr-link" href={f.url} {...outside}>{f.reference} ↗</a>
   <small>{f.source} · checked {day(f.checked)}</small>
   <Proof item={companyRecord(f)}/>
  </section>)}
  {food.length>0&&<div className="ea-food">
    <b>Food and company history</b>
    <small>Check the named party, product and dates. A past recall cannot identify a package on its own.</small>
    {food.map(r=><CheckedNote key={r.url} item={r}/>)}
  </div>}
  <RelatedEvidence items={context}/>
  {group&&<ProductNotice brand={display}/>}
  {row.groupReview&&<p className="pr-parent">
   Separate record for <a href={checkLink(row.groupReview.brand)} {...outside}>{row.groupReview.brand} · {row.groupReview.topics.join(', ')} ↗</a>
   <small>This record names the parent company. It is excluded from {display}’s count.</small>
  </p>}
  <div className="pr-ask">
   <small>Ask before you sign</small>
   {questionsFor(row,shared).map(q=><p key={q}>{q}</p>)}
  </div>
  {single&&<ProductLead lead={productFor(row,policy)} brand={display}/>}
  <CompanyScreen row={row} policy={policy}/>
  {issuer&&<details className="pr-filings">
   <summary>SEC filings · {issuer.ticker} · {day(issuer.docs[0].date)}</summary>
   <small>{issuer.name} · CIK {issuer.cik} · retrieved {day(issuer.checked)}</small>
   <p>Selected company filings. A filing by itself is not a finding of misconduct.</p>
   {issuer.docs.map(d=><a className="pr-link" href={d.url} key={d.accession} {...outside}>{day(d.date)} · Form {d.form} · {d.accession} ↗</a>)}
  </details>}
  {profile&&<div className="pr-inline">
   <a href={'/black-book/'+profile.slug} {...outside}>Archived profile ↗</a>
   <a href={'/research/'+profile.slug} {...outside}>{profile.sourceCount?profile.sourceCount+' research links':'Research history'} ↗</a>
  </div>}
 </article>;
}
function CheckSummary({report}){
 const {shared,rows,gaps}=report;
 const actions=new Set(rows.flatMap(r=>r.findings.map(f=>f.attribution_key))).size;
 const foods=new Set(rows.flatMap(r=>r.evidence.food.map(f=>f.url))).size;
 const jump=i=>document.getElementById('pr-case-'+i)?.scrollIntoView({block:'start'});
 const group=rows[0].group;
 return <section className="pr-summary">
  {shared.length?<>
   <h2>{shared.length===1?'One shared group':shared.length+' shared groups'}</h2>
   {shared.map(s=><p key={s.group}><strong>{s.members.join(' + ')}</strong> share a corporate group, {s.group.replace(/\.$/,'')}.</p>)}
   <p>Before signing, ask which entity will pay and whether exclusivity covers other brands in the same group.</p>
  </>:rows.length===1?<>
   <h2>{group||rows[0].display}</h2>
   <p>{group?'The group is documented. Confirm which entity will sign and pay.':gaps?'Confirm the company’s identity and ownership before relying on this result.':'Public records are available. Verify the signing entity and check for later developments.'}</p>
  </>:<>
   <h2>No shared group documented</h2>
   <p>We could compare {rows.filter(r=>r.group).length} of {rows.length} names using sourced relationships. Other connections may exist.</p>
  </>}
  {rows.length>1&&gaps>0&&<p>Verify separately · {rows.filter(needsReview).map(r=>r.input).join(', ')}</p>}
  <div className="pr-metrics">
   <span>{rows.length} {rows.length===1?'name':'names'}</span>{actions>0&&<span>{actions} direct {actions===1?'agency or court record':'agency or court records'}</span>}
   {foods>0&&<span>{foods} food {foods===1?'record':'records'}</span>}
   {gaps>0&&<span>{gaps} to verify</span>}
  </div>
  {rows.length>1&&actions>0&&<div className="pr-inline" data-local>
   {rows.map((r,i)=>r.findings.length>0&&<button className="pr-quiet" key={i} onClick={()=>jump(i)}>{r.display} · {r.findings.map(f=>f.disposition).join(', ')} ↓</button>)}
  </div>}
 </section>;
}
function Report({report,query,policy,select,children,output}){
 return (
   <div className="pr-report" ref={output} aria-label="Company check report" role="region">
    <header className="pr-dateline"><b>EthicalAlt · Company check</b><time dateTime={query.time}>{day(query.time)} · {query.time.slice(11,16)} UTC</time></header>
    <CheckSummary report={report}/>
    {report.incomplete&&<p className="pr-warning" role="status">Some records could not be matched to their reviewed passages. Coverage is incomplete. Refresh before relying on this report.</p>}
    {children}
    {query.warnings.length>0&&<small>{query.warnings.join(' ')}</small>}
    <p className="pr-scope">Selected public records only. Missing evidence doesn’t mean a company is clear. Check later developments and the actual contract.</p>
    {report.rows.map((r,i)=><Case key={r.input} row={r} policy={policy} index={i} shared={report.shared} single={report.rows.length===1} select={s=>select?.(i,s)}/>)}
   </div>
 );
}

export default function CompanyCheck({profiles,evidence}){
 const snapshot=useCatalog();
 const policy=useMemo(()=>snapshot&&({...snapshot,relationships:evidence.relationships,findings:evidence.findings}),[snapshot,evidence]);
 const [raw,write]=useState(initialQuery);
 const [query,setQuery]=useState(()=>({ ...screenInput(raw),time:new Date().toISOString()}));
 const [watch,setWatch]=useState(readWatch);
 const [notice,notify]=useState('');
 const [error,fail]=useState('');
 const file=useRef(),output=useRef(),field=useRef(),pending=useRef(0);
 const run=(text,displayOnly=false)=>{
  if(location.hash)history.replaceState(null,'',location.pathname);
  pending.current++;
  const parsed=screenInput(text);
  write(displayOnly?parsed.names.join('\n'):text);
  setQuery({...parsed,time:new Date().toISOString()});
  fail('');notify('');
  field.current?.blur();
 };
 function edit(value){
  pending.current++;write(value);fail('');notify('');
  setQuery({names:[],warnings:[]});
 }
 async function importFile(f){
  if(!f)return;
  edit('');
  if(f.size>1048576||!/[.](csv|tsv|txt)$/i.test(f.name)){fail('Choose a CSV, TSV or plain text file under 1 MB.');return}
  const ticket=pending.current;
  try{
   const text=await f.text();
   if(ticket===pending.current)run(text,true);
  }catch{if(ticket===pending.current)fail('Could not read the file. Paste the company names instead.')}
 }
 useEffect(()=>{
  document.title='Company check · EthicalAlt';
  if(location.hash.startsWith('#q='))history.replaceState(null,'',location.pathname);
  const onHash=()=>run(initialQuery());
  window.addEventListener('hashchange',onHash);
  return ()=>window.removeEventListener('hashchange',onHash);
 },[]);
 const report=useMemo(()=>checkCompanies(query.names,profiles,evidence),[query,profiles,evidence]);
 // Render a new copy from rechecked data for downloads and print. Changes to
 // the page by browser extensions or manual edits never enter the export.
 const portable=()=> <Report report={reportForExport(report)} query={query} policy={policy}/>;
 const watched=useMemo(()=>checkCompanies(watch.map(x=>x.name),profiles,evidence).rows,[watch,profiles,evidence]);
 const changes=useMemo(()=>watched.map((r,i)=>({
  ...r,index:i,items:watchDelta(r,watch[i].signature),savedAt:watch[i].savedAt
 })).filter(c=>c.items.length),[watched,watch]);
 const eligible=report.rows.filter(r=>['sourced','records','archive','passage','maker'].includes(r.state));
 function persist(list){
  try{
   if(list.length)localStorage.setItem(watchKey,JSON.stringify(list));
   else localStorage.removeItem(watchKey);
   setWatch(list);notify(list.length?'Following '+list.length+' on this device. We’ll flag changes when you return.':'Followed names cleared.');
  }catch{notify('This browser blocked local storage. Download a report instead.')}
 }
 function follow(){
  const map=new Map(watch.map((x,i)=>[watched[i].identity,x]));
  for(const row of eligible){
   // Save only public names, never the uploaded file, pasted fields or unmatched names.
   const name=row.family?.brand||row.evidence.food[0]?.terms[0]||row.profile?.slug||row.findings[0]?.entity||row.issuer?.name||row.maker?.name;
   if(!name)continue;
   if(!map.has(row.identity))map.set(row.identity,{name,signature:watchSignature(row),savedAt:new Date().toISOString()});
  }
  if(map.size>50){notify('This device already follows other names. Clear the list before saving more than 50.');return}
  persist([...map.values()]);
 }
 function acknowledge(index){
  persist(watch.map((saved,i)=>i===index?
   {...saved,signature:watchSignature(watched[i]),savedAt:new Date().toISOString()}:saved));
 }
 function clear(){
  if(location.hash)history.replaceState(null,'',location.pathname);
  edit('');field.current.focus();
 }
 const results=report.rows.length>0;
 useEffect(()=>{
  if(!results)return;
  const frame=requestAnimationFrame(()=>{
   if(output.current?.getBoundingClientRect().top>innerHeight*.40)
    output.current.scrollIntoView({block:'start'});
  });
  return ()=>cancelAnimationFrame(frame);
 },[query]);
 return <main className="pro">
  <section className="pr-intro" data-local>
   <span className="pr-eyebrow">EthicalAlt Professional</span>
   <h1>Who’s behind the deal?</h1>
   <p>Check sponsors or vendors for shared ownership, public filings and agency actions. Read the source passages behind reviewed claims.</p>
   <form onSubmit={e=>{e.preventDefault();run(raw,true)}} onDrop={e=>{e.preventDefault();importFile(e.dataTransfer.files[0])}} onDragOver={e=>e.preventDefault()}>
    <textarea aria-label="Company names or websites" ref={field} rows={Math.min(5,Math.max(2,raw.split('\n').length))} value={raw} spellCheck={false} autoComplete="off"
     onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(raw.trim())run(raw,true)}}}
     onChange={e=>edit(e.target.value)}
     onPaste={e=>{const t=e.clipboardData.getData('text');if(/[\n\t]/.test(t)&&(!raw||e.target.selectionEnd-e.target.selectionStart===raw.length)){e.preventDefault();run(t,true)}}}
     placeholder="Enter a company, website or list of names"/>
    <div className="pr-tools">
     <input hidden type="file" ref={file} accept=".csv,.txt,.tsv" onChange={e=>{importFile(e.target.files?.[0]);e.target.value=''}}/>
     <button type="button" className="pr-quiet" onClick={()=>file.current.click()}>Import CSV</button>
     {raw&&<button type="button" className="pr-quiet" onClick={clear}>Clear</button>}
     <button type="submit" className="pr-primary" disabled={!raw.trim()}>Check now →</button>
    </div>
   </form>
   <small>Up to 50 names. Your list stays in this browser. Shift + Enter adds a line.</small>
   {!results&&!raw&&<div className="pr-examples">
    <button className="pr-quiet" onClick={()=>run(demo)}>Try a sample list →</button>
    <button onClick={()=>run('Whole Foods Market\nAmazon\nTide\nDawn dish soap')}>Compare store brands</button>
    <button onClick={()=>run('Nike')}>Nike</button><button onClick={()=>run('Amazon')}>Amazon</button>
   </div>}
   {watch.length>0&&<aside className="pr-watch">
    <strong>{changes.length?'Updated records for '+changes.map(r=>r.display).join(', '):'Following '+watch.length+' on this device'}</strong>
    {changes.map(c=><div className="pr-delta" key={c.index}>
     <small>{c.display} · {typeof c.savedAt==='string'&&Number.isFinite(Date.parse(c.savedAt))?'Since '+day(c.savedAt):'Since last save'}</small>
     {c.items.map((item,i)=><p key={i}>{item.url?<a href={item.url} {...outside}>{item.text} ↗</a>:item.text}</p>)}
     <div className="pr-inline">
      <button className="pr-quiet" onClick={()=>run(c.input)}>Review {c.display} ↓</button>
      <button onClick={()=>acknowledge(c.index)}>Mark reviewed</button>
     </div>
    </div>)}
    <div className="pr-inline">
     <button className="pr-quiet" onClick={()=>run(watch.map(x=>x.name).join('\n'))}>Review followed names</button>
     <button className="pr-quiet" onClick={()=>persist([])}>Clear followed names</button>
    </div>
   </aside>}
   {error&&<p role="alert">{error}</p>}
  </section>
  {query.warnings.length>0&&<p className="pr-warning" role="status">{query.warnings.join(' ')}</p>}
  {results&&<>
   <Report report={report} query={query} policy={policy} output={output}
    select={(i,s)=>run(query.names.map((n,j)=>i===j?s:n).join('\n'))}>
    <div data-local><CatalogMessage/></div>
   <div className="pr-tools pr-exports" data-local>
    <button className="pr-primary" onClick={()=>downloadCheck(portable())}>Download report</button>
    <button onClick={async()=>{
      try{await copyBrief(report,query,policy);notify('Brief and source links copied.')}
      catch{notify('Clipboard access is off. Use Download report instead.')}
    }}>Copy brief</button>
    <button onClick={()=>printCheck(portable())}>Print / PDF</button>
    <button onClick={()=>downloadCsv(report,query,policy)}>Download CSV</button>
    <button onClick={async()=>{
     try{await navigator.clipboard.writeText(questionList(report));notify('Questions copied.')}
     catch{notify('Clipboard access is off. Download the CSV for a list of questions.')}
    }}>Copy questions</button>
    {eligible.length>0&&<button onClick={follow}>Follow changes</button>}
   </div>
   <p role="status" data-local>{notice}</p>
   </Report>
   <button className="pr-quiet" data-local onClick={clear}>Check another company ↑</button>
  </>}
  {!results&&<p role="status">{notice}</p>}
  <details className="pr-info" data-local>
   <summary>Coverage and tools</summary>
   <p>{profiles.length} archived profiles · {evidence.relationships.length} sourced group entries · {Object.keys(evidence.filings).length} SEC filers · {evidence.findings.length} selected agency and court records.</p>
   <p>We try to refresh filings twice daily while the service runs. Each issuer shows its last successful retrieval. Ownership and agency records are reviewed separately. Follow changes compares saved records when you return to this page on this browser. No email alerts.</p>
   <a href="/api/v1/catalog" {...outside}>Reviewed product listings and checks · JSON ↗</a>
   <a href="/api/v1/evidence" {...outside}>Downloadable evidence feed · JSON ↗</a>
   <a href="/ethicalalt-check.zip" download>Chrome extension · download ZIP</a>
   <small>Unzip, open chrome://extensions, enable Developer mode and load the unpacked folder. Select a company name on a page and right-click to check it.</small>
  </details>
 </main>;
}
