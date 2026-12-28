import React,{useState} from 'react';
import {runTrial} from '../utils/evidenceTrial.js';

export default function EvidenceTrial({offline=false}){
  const [stage,change]=useState('D2');
  const [citation,cite]=useState('finding');
  const [articles,count]=useState(3);
  const result=runTrial({stage,citation,articles});
  return <section className="ea-trial">
    <small>Evidence lab &nbsp; / &nbsp; Fictional case</small>
    <h1>What does the source prove?</h1>
    <p>One complaint says a jacket contained less recycled fiber than advertised and that the seller failed to offer repairs. Test each claim against the record.</p>
    <div className="buttons" role="group" aria-label="Final document">
      {[['D1','Settlement'],['D2','One finding'],['D3','Finding set aside']].map(([id,label])=>
        <button key={id} aria-pressed={stage===id} onClick={()=>{change(id);cite('finding')}}>{label}</button>)}
    </div>
    <div className="ea-experiment">
      <section>
        <label>Articles repeating the same complaint
          <select value={articles} onChange={e=>count(Number(e.target.value))}>
            <option value="1">1 article</option><option value="3">3 articles</option>
          </select>
        </label>
        <p>One original complaint · {result.confirmations} independent confirmations</p>
        {stage==='D1'?<blockquote>“The matter is settled without admission of wrongdoing. No factual findings are made.”</blockquote>:<>
          <label>Evidence for the fiber claim
            <select value={citation} onChange={e=>cite(e.target.value)}>
              <option value="finding">Regulator’s finding</option>
              <option value="other">Same document, wrong passage</option>
              <option value="repeat">Article repeating the complaint</option>
              <option value="missing">Missing reference</option>
            </select>
          </label>
          <div className="ea-doc">{result.selected.locator}</div>
          {result.exists&&<blockquote>“{result.selected.quote}”</blockquote>}
          {stage==='D3'&&<p>D3 sets aside the original finding without replacing it. This is an illustrative rule. The external benchmark decision is pending.</p>}
        </>}
      </section>
      <section aria-live="polite" aria-atomic="true">
        <small>What a shopper would see</small>
        {stage!=='D1'&&<p className="ea-verdict" data-ok={result.supported}>
          {result.supported?'Passage matches the original finding':result.exists?'Source exists · claim unsupported':'Source missing · claim unsupported'}
        </p>}
        <dl>{[['Recycled fiber',result.A],['Repair service',result.B]].map(([label,outcome])=>
          <div key={label}><dt>{label}</dt><dd>{outcome}</dd></div>)}</dl>
        <p>{result.wording}</p>
        {result.history.length>1&&<ol>{result.history.map(r=><li key={r.id}>{r.date} · {r.summary}</li>)}</ol>}
      </section>
    </div>
    <p className="note">This exercise checks a fixed set of reviewed passages. Try “Same document, wrong passage” to see why a valid citation alone is insufficient.</p>
    {!offline&&<a href="/research/pepsico#passages">Explore checked passages in a real company archive →</a>}
  </section>;
}
