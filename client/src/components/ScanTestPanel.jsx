import React,{useState,useSyncExternalStore} from 'react';
import {outcomes,rowLimit,testSummary,timingCsv} from '../utils/scanTest.js';
import {scanInsights} from '../utils/scanInsights.js';
import './ScanTestPanel.css';

function duration(ms){
 if(ms===null)return '—';
 if(ms<100)return ms+' ms';
 if(ms>=60000)return Math.floor(ms/60000)+'m '+Math.floor(ms/1000)%60+'s';
 return (ms/1000).toFixed(1)+' s';
}
const time=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',month:'short',day:'numeric'});
function download(rows){
 const url=URL.createObjectURL(new Blob([timingCsv(rows)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');
 a.href=url;a.download='ethical-alt-scans-'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function Report({rows,trimmed,clear,paired,pending,inFlight,disconnect,recent}){
 const findings=scanInsights(recent?rows.slice(-recent):rows);
 const [confirm,ask]=useState(false);
 const {count,saved,median,retries,retakes,snaps}=testSummary(rows);
 const items=new Map();
 for(const row of rows){
  if(!items.has(row.item))items.set(row.item,[]);
  items.get(row.item).push(row);
 }
 return <section className="st-report" aria-label="Scan report">
  <h2>Scan report</h2>
  {count?<><p>{saved} of {count} attempts saved across {items.size} {items.size===1?'item':'items'}.</p>
   <dl>{[['Median time',duration(median)],['Auto retries',retries],['Retakes',retakes],['Snap still',snaps]].map(([name,value])=>
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
   <p>Median time runs from opening the camera to a saved reading. Item totals include turns and retakes.</p>
   {!!findings.length&&<div className="st-findings">
    <b>{recent&&recent<rows.length?'Latest test':'What stood out'}</b>
    <ul>{findings.map(text=><li key={text}>{text}</li>)}</ul>
   </div>}
   <div className="st-line">
    <button className="lens-btn" onClick={()=>download(rows)}>Download CSV</button>
    {confirm?<><button className="lens-link" onClick={()=>ask(false)}>Keep</button>
     <button className="lens-link" disabled={inFlight} onClick={clear}>{pending?'Delete & cancel send':'Delete locally'}</button></>:
     <button className="lens-link" disabled={inFlight} onClick={()=>ask(true)}>Clear report</button>}
   </div>
   {confirm&&paired&&<p>Clearing removes local results and unsent reports. Reports already received stay in the private inbox.</p>}
   {trimmed&&<p>Showing only the last {rowLimit} attempts. The first item may be incomplete.</p>}
   <div className="st-list">{Array.from(items).reverse().map(([id,attempts])=>
    <article key={id}>
     <div className="st-line"><b>Item {id} · {duration(attempts.at(-1).itemMs)}</b><small>{time.format(attempts[0].at)}</small></div>
     {attempts.map((row,i)=><div className="st-side" key={i}>
      <div className="st-line"><span>Side {row.side} · {row.firstMode!==row.mode&&row.firstMode+' → '}{row.mode}{row.retake?' · retake':''}</span><b>{duration(row.elapsedMs)}</b></div>
      <div>{outcomes[row.outcome]} · {row.retries} auto {row.retries===1?'retry':'retries'}
       {row.readyMs!==null&&' · Camera ready in '+duration(row.readyMs)}</div>
      {row.mode==='food'&&<div>{row.priceTag==='read'?'Unit price read':row.priceTag==='unclear'?'Unit price unclear':'No price cue recorded'}</div>}
      {row.snapMs!==null&&<strong>Snap still at {duration(row.snapMs)} · {duration(row.elapsedMs-row.snapMs)} processing</strong>}
     </div>)}
    </article>)}</div>
   <p>Auto retries count missed or repeated views that need another pass. Normal confirmation frames are excluded. Retakes include Retry and restarting a failed side in the same mode within two minutes.</p>
   <p>A saved reading can still contain mistakes. The report excludes prices, images, label text, barcodes and location.</p>
  </>:<p>No scans recorded. Start a test and use a live camera mode.</p>}
  {paired&&!pending&&<button className="lens-link" onClick={disconnect}>Unpair this browser</button>}
 </section>;
}

export default function ScanTestPanel({test}){
 const {active,rows,busy,temporary,trimmed,paired,delivery,pending,delivered,batch,inFlight}=useSyncExternalStore(test.subscribe,test.getSnapshot);
 const [open,show]=useState(false);
 const last=rows.at(-1);
 const finish=send=>{
  if(send)void test.submit();
  else test.stop();
  show(true);
 };
 const receipt={
  sending:'Sending to the private inbox…',
  sent:'Sent for review · '+delivered+(delivered===1?' attempt':' attempts'),
  pending:'Waiting to send. The scanner will retry when it’s open and online.',
  pair:'Couldn’t send. Scan your private QR code again to reconnect.',
  invalid:'This report couldn’t be sent. Your readings are still here.'
 };
 return <div className={'st-panel'+(active?' st-on':'')}>
  <div className="st-line">
   {active?<><span className="st-state" role="status">Test on{busy?' · Timing…':last&&(!paired||batch)?' · '+duration(last.elapsedMs)+(last.snapMs!==null?' · Still':''):paired?' · Paired':' · On device'}</span>
    <button className="lens-link" disabled={busy} onClick={()=>finish(paired&&batch>0)}>{paired&&batch?'Finish & send':'Finish & review'}</button></>:
    <><button className="lens-link st-start" onClick={()=>{show(false);test.start()}}>
      <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
       <circle cx="10" cy="11.5" r="7"/><path d="M8 1.5h4M10 1.5v3M10 8v4l2 1M15.5 6l1.5-1.5"/>
      </svg>{last?'Resume scan test':'Start scan test'}</button>
     {last||open||paired?<button className="lens-link" aria-expanded={open} onClick={()=>show(!open)}>{open?'Close report':'Scan report'}</button>:<small>Private · On device</small>}</>}
  </div>
  {active&&!busy&&(paired?<div className="st-share">
   <span>Finish &amp; send shares this test’s timings and scan events with Ethical Alt, including whether Food could read a unit price. No amounts, photos or label text.</span>
   {batch>0&&<button className="lens-link" onClick={()=>finish(false)}>Keep private</button>}
  </div>:!last&&<p>Times, retries, Snap still and unit price read status stay here. No amounts recorded. Stops after 2 hours idle.</p>)}
  {delivery&&(!active||pending>0)&&<div className="st-receipt" role="status">
   <span>{receipt[delivery]}</span>
   {delivery==='pending'&&<button className="lens-link" onClick={test.flush}>Retry send</button>}
  </div>}
  {(active||open||pending>0)&&temporary&&<p role="alert">Storage unavailable. Keep this tab open until you finish and any sends are confirmed.</p>}
  {!active&&open&&<Report rows={rows} trimmed={trimmed} clear={()=>{test.clear();show(false)}}
   paired={paired} inFlight={inFlight} pending={pending} disconnect={test.disconnect} recent={delivery==='sent'?delivered:0}/>}
 </div>;
}
