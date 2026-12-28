import RecordLink from './components/RecordLink.jsx';
import PassageBrowser from './components/PassageBrowser.jsx';
import EvidenceTrial from './components/EvidenceTrial.jsx';
import {ProfileEvidence} from './components/Evidence.jsx';
import {checkedFeed} from './utils/companyCheck.js';
import {CatalogProvider} from './components/Catalog.jsx';
import Ownership from './components/Ownership.jsx';
import CompanyCheck from './components/CompanyCheck.jsx';
import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import DossierCard from './components/DossierCard.jsx';
import LabelReader from './components/LabelReader.jsx';
import {resolveIncidentActionType} from './utils/enforcementActionType.js';
import './styles/globals.css';
import './pages/Library.css';
import './railway.css';
import Research,{Overview} from './components/Research.jsx';

const examples=[
  ['Settlement','The case ended in a settlement without an admission of wrongdoing.','The class action ended in a settlement without an admission of wrongdoing.','“Class action” matches the allegation rule first. How should a record preserve the original allegation and the later outcome?'],
  ['Agency notice','The agency issued a notice of violation.','The agency issued a notice of violation and later announced a final judgment.','The notice rule runs before the judgment rule. Try removing “issued a notice of violation and later” from B.'],
  ['Recall','The company announced a product recall.','The company denied announcing a product recall.','“Recall” appears in both descriptions. The keyword rule misses the denial.']
];
function Compare(){
  const [hash,setHash]=useState(location.hash);
  useEffect(()=>{
    function navigate(){setHash(location.hash)}
    window.addEventListener('hashchange',navigate);
    return ()=>window.removeEventListener('hashchange',navigate);
  },[]);
  useEffect(()=>{
    if(hash==='#collection')document.getElementById('collection')?.scrollIntoView();
    else if(hash.startsWith('#source='))window.scrollTo(0,0);
  },[hash]);
  const [i,setI]=useState(0);
  const [items,setItems]=useState(examples[0].slice(1,3));
  function choose(n){setI(n);setItems(examples[n].slice(1,3))}
  if(hash.startsWith('#source='))return <RecordLink hash={hash}/>;
  return <main className="compare">
    <EvidenceTrial/>
    <PassageBrowser key={hash} all={hash==='#collection'}/>
    <details><summary>Try the original keyword classifier</summary>
    <h2>What changes the label?</h2>
    <p>Try the original incident classifier. Edit either description to see which rule wins. This test uses text only and cannot establish whether a claim is true.</p>
    <div className="buttons">{examples.map(([name],n)=><button key={name} aria-pressed={n===i} onClick={()=>choose(n)}>{name}</button>)}<button onClick={()=>choose(i)}>Reset</button></div>
    <div className="pair">{items.map((v,n)=><label key={n}><small>Description {n?'B':'A'}</small>
      <textarea maxLength={1200} value={v} onChange={e=>setItems(items.map((s,k)=>n===k?e.target.value:s))}/>
      <output>{v.trim()?resolveIncidentActionType({description:v}).action_type.replaceAll('_',' '):'Add text'}</output>
    </label>)}</div>
    <p className="note">{items.every((v,n)=>v===examples[i][n+1])?examples[i][3]:'Compare each label with the event a reader would need to know about. Reset to restore the original example.'}</p>
    </details>
  </main>;
}

function recordPath(){
  try{return decodeURIComponent(location.pathname.match(/^\/(?:black-book|library|research)\/([^/]+)/)?.[1]||'')}catch{return ''}
}
function useResource(path){
  const [data,setData]=useState(null);
  useEffect(()=>{
    if(!path)return;
    const ac=new AbortController();
    fetch(path,{signal:ac.signal}).then(async r=>{
      if(!r.ok)throw new Error(r.status===404?'Record unavailable. Choose another name.':'Unable to open this record.');
      return r.json();
    }).then(value=>{if(!ac.signal.aborted)setData({path,value})})
      .catch(e=>{if(!ac.signal.aborted)setData({path,value:{error:e.message}})});
    return ()=>ac.abort();
  },[path]);
  return data?.path===path?data.value:null;
}
function Record({slug,rows,pick,research,embedded=false}){
  const data=useResource('/api/library/'+encodeURIComponent(slug));
  const [version,setVersion]=useState(0);
  const idx=rows.findIndex(row=>row.slug===slug);
  if(!data)return <p role="status">Opening record…</p>;
  if(data.error)return <p role="alert">{data.error}</p>;
  const p=data.versions[version];
  const r=data.research;
  return <>
    {!embedded&&<nav className="rs-nav" aria-label="Record views">
      <a href={'/black-book/'+encodeURIComponent(slug)} aria-current={!research?'page':undefined}>Profile</a>
      <a href={'/research/'+encodeURIComponent(slug)} aria-current={research?'page':undefined}>{r.urls?'Research · '+r.urls+' links':'Research history'}</a>
    </nav>}
    {research?<Research slug={slug} name={data.profile.brand_name} r={r}/>:<>
    <h1 className="ea-profile-title">{p.brand_name}</h1>
    <Ownership name={p.brand_name} archive/>
    <ProfileEvidence slug={slug} items={r.items} name={p.brand_name}/>
    <details className="ea-legacy"><summary>Open historical profile · unverified summaries</summary>
    <p>These saved ratings and descriptions can be outdated or incorrect. A linked source may cover a different party. Only the separately checked passages above have been reviewed for the statements shown there.</p>
    <div className="source">
      {data.versions.length>1?<><label>Saved version <select value={version} onChange={e=>setVersion(Number(e.target.value))}>
        {data.versions.map((v,i)=><option key={v.archive_source} value={i}>{i+1} of {data.versions.length} · {(v.archive_source.startsWith('server/')?'Server ':'Root ')+v.archive_source.split('/').at(-2).replace('profiles_','')}</option>)}
      </select></label><p>{new Set(data.versions.map(v=>v.overall_concern_level)).size>1&&<strong>These versions disagree on the concern level. </strong>}The source folders determine the order. Check each version against its sources.</p></>:null}
      <a target="_blank" rel="noopener noreferrer" href={'https://github.com/Swixixle/ETHICAL_ALTERNATIVES/blob/4675ab291c5d1bc273cdbce18c0d3fe4804e78e2/'+p.archive_source.split('/').map(encodeURIComponent).join('/')}>View original record ↗</a>
    </div>
    {p.primary_sources?.length>0 && <details><summary>Sources listed in this record ({p.primary_sources.length})</summary>{p.primary_sources.map(u=><a key={u} href={u} rel="noopener noreferrer" target="_blank">{u}</a>)}</details>}
    <DossierCard key={p.archive_source} profile={p} prev={idx>0?rows[idx-1]:null} next={idx>=0?rows[idx+1]:null} onNavigate={pick}/>
    </details>
    </>}
  </>;
}
function normalize(s){return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')}
function Book({research}){
  const [slug,setSlug]=useState(recordPath);
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState(research?'sources':'');
  const index=useResource('/api/library');
  useEffect(()=>{
    const back=()=>{setSlug(recordPath())};
    window.addEventListener('popstate',back);return ()=>window.removeEventListener('popstate',back);
  },[]);
  useEffect(()=>{document.querySelector('.bb-detail-col')?.scrollTo(0,0);window.scrollTo(0,0)},[slug]);
  function pick(id){
    const path=research?'/research':'/black-book';
    if(id!==slug)history.pushState(null,'',id?path+'/'+encodeURIComponent(id):path);
    setSlug(id);
  }
  if(!index)return <p role="status">Loading archive…</p>;
  if(index.error)return <p role="alert">Archive unavailable. <a href="/">Try again</a></p>;
  const q=normalize(search);
  const rows=index.profiles.filter(p=>(filter==='versions'?p.versions>1:filter==='sources'?p.sourceCount>0:filter==='listed'?p.listed:filter==='missing'?p.listed&&!p.sourceCount:filter==='checks'?p.checked:!filter||p.profile_type===filter)&&
    (!q||[p.name,p.slug,p.parent,...p.aliases].some(s=>normalize(s).includes(q))));
  return <main className={'archive'+(slug?' showing':'')}>
    <div className="controls">
      <label htmlFor="search">{research?'Research':'Black Book'} <span>{research?index.researchStats.urls+' distinct URLs · '+index.researchStats.recovered+' organizations':index.total+' organizations · '+index.version_count+' saved versions'}</span></label>
      <div className="buttons"><input id="search" type="search" placeholder="Search a brand, parent or subsidiary" value={search} onChange={e=>{setSearch(e.target.value);if(slug)pick('')}} onKeyDown={e=>{if(e.key==='Enter'&&rows.length)pick(rows[0].slug)}}/>
        <select aria-label="Filter records" value={filter} onChange={e=>{setFilter(e.target.value);if(slug)pick('')}}>
          <option value="">All records</option>
          <option value="sources">Recovered sources</option><option value="listed">Deep research list</option>
          <option value="missing">Missing reports</option><option value="checks">Sonar comparisons</option><option value="versions">Multiple versions</option><option value="database">Companies</option><option value="nonprofit">Nonprofits</option><option value="religious_institution">Institutions</option>
        </select>
        <a className="lens-btn gold" href="/scan" style={{textDecoration:"none",color:"#17130b",background:"#f8bb50"}}>Scan a photo</a>
      </div>
    </div>
    <p className="notice">Read-only archive · Some summaries were generated by AI. Check the linked sources before relying on a claim. Records may be incomplete or outdated.</p>
    <div className="columns">
      <aside className="bb-index" aria-label="Organizations">
        <div className="bb-index__letter">{rows.length} {rows.length===1?'result':'results'}</div>
        {!rows.length&&<p>No records match. <button onClick={()=>{setSearch('');setFilter('')}}>Clear filters</button></p>}
        {rows.map(p=><button key={p.slug} className={'bb-index-item'+(p.slug===slug?' bb-index-item--active':'')} onClick={()=>pick(p.slug)}><span>{p.name}</span>{p.sourceCount>0?<small>{p.sourceCount} links{!research&&p.versions>1?' · '+p.versions+' versions':''}</small>:research&&p.listed?<small>Report missing</small>:!research&&p.versions>1?<small>{p.versions} versions</small>:null}</button>)}
      </aside>
      <div className="bb-detail-col">
        {slug?<><button className="return" onClick={()=>pick('')}>← All results</button><Record key={slug} slug={slug} rows={rows} pick={pick} research={research}/></>:research?<Overview stats={index.researchStats}/>:<section className="intro">
          <small>Corporate accountability &nbsp; / &nbsp; Archive</small>
          <h1>Who’s behind the label?</h1>
          <p>Find an organization to see its saved profiles and any reviewed company records. Open “Show evidence” to check the source and see where its conclusions stop.</p>
          <div className="buttons">{['amazon','walmart','nestle'].map(s=>rows.find(r=>r.slug===s)).filter(Boolean).map(p=><button key={p.slug} onClick={()=>pick(p.slug)}>{p.name} ↗</button>)}</div>
          <p><a href="/research">Browse {index.researchStats.urls} recovered source links →</a></p>
          <p><a href="/compare">Test the evidence behind a claim →</a></p>
        </section>}
      </div>
    </div>
  </main>;
}
function ScanPage(){
  const data=useResource('/api/library');
  if(!data)return <main className="lens" role="status">Loading scanner…</main>;
  if(data.error)return <main className="lens" role="alert">Archive unavailable. <a href="/scan">Try again</a></main>;
  return <CatalogProvider><LabelReader profiles={data.profiles} Report={Record}/></CatalogProvider>;
}
function Professional(){
  const index=useResource('/api/library');
  const evidence=useResource('/api/v1/evidence');
  if(!index||!evidence)return <main className="pro" role="status">Loading public records…</main>;
  if(index.error||evidence.error)return <main className="pro" role="alert">Couldn’t load the evidence. <a href="/pro">Try again</a></main>;
  return <CatalogProvider><CompanyCheck profiles={index.profiles} evidence={checkedFeed(evidence)}/></CatalogProvider>;
}
function Site(){
  const pro=location.pathname.replace(/\/$/,'')==='/pro';
  const scan=['','/scan'].includes(location.pathname.replace(/\/$/,''));
  const compare=location.pathname.replace(/\/$/,'')==='/compare';
  const research=/^\/research(?:\/|$)/.test(location.pathname);
  return <div className="bb-page">
    <header className="mast"><a href="/" className="wordmark">Ethical<b>Alt</b></a>
    <nav><a href="/pro" aria-current={pro?'page':undefined}>Company check</a><a href="/scan" aria-current={scan?'page':undefined}>Scan</a><a href="/black-book" aria-current={!pro&&!scan&&!compare&&!research?'page':undefined}>Black Book</a><a href="/research" aria-current={research?'page':undefined}>Research</a><a href="/compare" aria-current={compare?'page':undefined}>Evidence lab</a></nav></header>
    {pro?<Professional/>:scan?<ScanPage/>:compare?<Compare/>:<Book research={research}/>}
  </div>
}
createRoot(document.getElementById('root')).render(<Site/>);

