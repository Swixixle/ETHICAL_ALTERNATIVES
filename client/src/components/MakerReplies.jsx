import React,{useEffect,useRef,useState} from 'react';
import {clearReplies,exportReplies,readReplies,removeReply,replyContext,replyEvent,
 replyKey,replyLimit,saveReply,setReplyReviewed} from '../utils/makerReplies.js';
import './MakerReplies.css';

const subject=row=>[row.brand,row.item].filter(Boolean).join(' ')||'Product question';
const terms=row=>row.terms.length?' · '+row.terms.join(', '):'';

export function LogReply({result}){
 const panel=useRef(null);
 const [error,setError]=useState('');
 const [saved,setSaved]=useState(false);
 const info=replyContext(result);
 function submit(event){
  event.preventDefault();
  const form=event.currentTarget;
  const data=new FormData(form);
  try{
   saveReply(result,data.get('reply'),data.get('source'));
   form.reset();
   panel.current.open=false;
   panel.current.querySelector('summary').focus();
   setError('');
   setSaved(true);
  }catch(e){setError(e.message);}
 }
 return <div className="mr-log">
  <details ref={panel} onToggle={e=>{if(e.currentTarget.open)setSaved(false);}}>
   <summary>Log a maker reply</summary>
   <form autoComplete="off" onSubmit={submit}>
    <strong>{subject(info)}{terms(info)}</strong>
    <p>Summarize the reply without names, contact details or order numbers.</p>
    <label>Maker’s reply
     <textarea name="reply" required maxLength={replyLimit} spellCheck={false} rows={3}/>
    </label>
    <label>Public maker link (optional)
     <input name="source" type="url" maxLength={2048} spellCheck={false} placeholder="https://"/>
    </label>
    <p>Only the website and page path are kept. Anyone using this browser profile can read your notes. They never affect scan results.</p>
    <button type="submit" className="lens-btn">Save on this device</button>
    {error&&<p role="alert">{error}</p>}
   </form>
  </details>
  <div role="status">{saved&&'Saved to Maker replies below.'}</div>
 </div>;
}

function download(rows){
 const file=new Blob([exportReplies(rows)],{type:'application/json'});
 const url=URL.createObjectURL(file);
 const a=document.createElement('a');
 try{
  a.href=url;
  a.download='ethicalalt-maker-replies-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);
  a.click();
 }finally{
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
}

export function ReplyNotebook(){
 const [rows,setRows]=useState(()=>readReplies());
 const [error,setError]=useState('');
 useEffect(()=>{
  const refresh=()=>setRows(readReplies());
  const updated=e=>{if(!e.key||e.key===replyKey)refresh();};
  window.addEventListener(replyEvent,refresh);
  window.addEventListener('storage',updated);
  refresh();
  return ()=>{
   window.removeEventListener(replyEvent,refresh);
   window.removeEventListener('storage',updated);
  };
 },[]);
 if(!rows.length)return null;
 const pending=rows.filter(r=>!r.reviewed).length;
 function run(action){
  setError('');
  try{action();}catch(e){setError(e.message);}
 }
 return <details className="mr-book">
  <summary>Maker replies ({rows.length}) · {pending?pending+' to review':'All reviewed'}</summary>
  <p>Saved in this browser. Reviewing a note only updates your list. Keep any downloaded copy private.</p>
  <div className="mr-actions">
   <button type="button" onClick={()=>run(()=>download(rows))}>Download JSON</button>
   <button type="button" className="mr-remove" onClick={()=>{
    if(window.confirm('Permanently delete all maker replies from this browser?'))run(()=>clearReplies());
   }}>Clear all</button>
  </div>
  {error&&<p role="alert">{error}</p>}
  {rows.map(row=><article key={row.id}>
   <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString()}</time>
   <strong>{subject(row)}{terms(row)}</strong>
   <p className="mr-note">{row.reply}</p>
   {row.source&&<a href={row.source} rel="noreferrer noopener" target="_blank">{row.source}</a>}
   <details><summary>Question summary</summary><p>{row.question}</p></details>
   <div className="mr-actions">
    <label><input type="checkbox" checked={row.reviewed}
     onChange={e=>run(()=>setReplyReviewed(row.id,e.target.checked))}/>Reviewed by me</label>
    <button type="button" className="mr-remove" aria-label={'Remove reply about '+subject(row)}
     onClick={()=>{if(window.confirm('Delete this reply from this browser?'))run(()=>removeReply(row.id));}}>Remove</button>
   </div>
  </article>)}
 </details>;
}
