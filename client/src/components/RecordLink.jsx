import React from 'react';
import {linkedRecord} from '../utils/evidenceScope.js';
import {CheckedNote} from './Evidence.jsx';
import {historyFor} from '../utils/reviewLedger.js';

// Reopening an old link always shows the resolution with the original.
export default function RecordLink({hash}){
 const item=linkedRecord(hash);
 const timeline=historyFor(item);
 const topic={conduct:'Company practices',handling:'Food handling',corruption:'Integrity controls'}[item?.topic]||item?.topic;
 return <main className="compare ea-record">
   <a href="/compare">← Evidence lab</a>
   {item?<section>
    <small>Checked passage{timeline?' · '+timeline.current.claim:''}</small>
    <h1>{timeline?.current.matter||topic}</h1>
    {item.slug&&<p>Archive context only. This document concerns the party named below. It cannot establish responsibility for a related brand or change a product grade.</p>}
    {item.status==='ownership'&&<p>{item.source===item.actor?'The maker describes its own ownership.':'An outside source describes the maker’s ownership.'} This evidence covers the business, not any individual product.</p>}
    <CheckedNote item={item} expanded/>
    <p>Check the source for later updates before relying on this statement.</p>
    {item.slug?<a href={'/research/'+encodeURIComponent(item.slug)+'#passages'}>See the original research folder →</a>:
     <a href={'/pro#q='+encodeURIComponent(item.terms?.[0]||item.actor)}>Open Company Check for {item.terms?.[0]||item.actor} →</a>}
   </section>:<section>
    <h1>Record unavailable</h1>
    <p>This link does not match a document in the reviewed collection. Search the collection for the source or the named party.</p>
   </section>}
   <a href="/compare#collection">Search all reviewed records →</a>
 </main>;
}
