// Standalone internal review artifact. No external assets or automatic requests.
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function link(url,label) {
  if(!url) return '';
  try {
    const u=new URL(url);
    if(u.protocol==='https:' && !u.username && !u.password)
      return `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ↗</a>`;
  } catch { /* Invalid references stay unlinked. */ }
  return '';
}
const words=s=>esc(s).replace(/[_-]/g,' ');
const notes={
  'multi':'Separate all parties and obligations.',
  'amazon-victim':'Amazon was the affected party. Block adverse attribution.',
  'role-unresolved':'Check the legal role.',
  'outside_coverage':'Outside the dated ownership evidence.',
  'missing_date':'Find the event date.',
  'ownership_unverified':'Verify the ownership link.',
  'scope-unresolved':'Confirm the actor scope.',
  'conflicting-parent-hint':'Saved parent conflicts with the dated evidence.',
  'missing-or-edited-check':'Restore the original source check or review it again.',
  'unknown-or-modified':'New or edited archive record. Recheck its source.'
};
function tableRow(r) {
  const evidence=r.role_review;
  const id=r.identity;
  const tags=[r.review_status,r.rule,...r.reasons,evidence?'checked':''].join(' ');
  return `<tr data-tags="${esc(tags)}"><td><b>#${r.number||'?'} · ${esc(r.entity)}</b>
    <small>${esc(r.archive_id)} · ${esc(r.date||'Date missing')}</small>
    ${link(r.source_url,'Saved source')}</td><td>
    ${r.parties.map(p=>`<div><b>${esc(p.entity_id||'Identity open')}</b><small>${words(p.actor_scope||'Scope open')} · ${words(p.actor_role||'Role open')}</small></div>`).join('')||'Awaiting review'}
    ${id?.parent_id?`<small>Possible parent · ${esc(id.parent_id)}</small>`:''}
    ${id?.effective_from?`<small>SEC observations · ${link(id.supporting_source_url,id.effective_from)} to ${link(id.primary_source_url,id.effective_to)}</small>`:''}</td>
    <td><b class="${r.review_status}">${words(r.review_status)}</b>
    <div>${r.reasons.map(x=>notes[x]||words(x)).join(' ')||'Verify against a primary record before any public use.'}</div>
    ${evidence?`<details><summary>${evidence.confirmed?'Role evidence':'Unresolved source check'} · ${esc(evidence.checked_at)}</summary>${esc(evidence.note)}<small>${link(evidence.primary_source_url,evidence.pinpoint)}</small></details>`:''}</td></tr>`;
}
export function reviewPage({rows,summary:s}) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Ethical Alt | Attribution review</title><style>
  *{box-sizing:border-box}body{background:#f5f6f0;color:#14302b;font:16px/1.55 system-ui,sans-serif;margin:auto;padding:4vw;max-width:1240px}
  header{letter-spacing:.15em;font-size:12px;text-transform:uppercase;color:#236758;font-weight:700}h1{font:normal clamp(34px,5vw,54px) Georgia;margin:.3em 0}p{max-width:82ch}section,nav{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:20px 0}article{border-radius:7px;background:white;padding:15px 20px;border-top:4px solid #247160}article b{display:block;font:normal 28px Georgia}article:nth-child(2){border-color:#36628a}article:last-child{border-color:#974c17}input,select{font:inherit;background:white;color:inherit;border:1px solid #a4b7b2;border-radius:6px;width:100%;padding:9px}table{font-size:14px;table-layout:fixed;width:100%;border-collapse:collapse;text-align:left}td,th{overflow-wrap:anywhere;vertical-align:top;padding:12px;border-bottom:1px solid #ccd7ca}th{color:white;background:#173c36}th:last-child{width:40%}small{display:block;color:#4c645e;font-size:13px;margin:4px 0}a,.draft{color:#096958}.quarantined{color:#8e3a11}td:last-child b{text-transform:capitalize}summary{cursor:pointer;color:#19588a}details{margin-top:6px}tr[hidden]{display:none}
  @media(max-width:740px){nav,section{grid-template-columns:1fr}thead{display:none}td{display:block;padding:4px;border:0}tr{display:block;border-top:1px solid #a8bdb3;padding:12px 0}}</style>
  <header>Ethical Alt · Internal review</header><h1>Who was involved?</h1>
  <p>Dry run across ${s.records} archived entries, including repeated accounts. No findings were published. A draft needs a primary document, a confirmed party and a verified outcome before publication.</p>
  <section><article><b>${s.drafts} drafts</b>Identity, date range, scope and role suggested</article><article><b>${s.manual_review} for review</b>Missing evidence or a split between parties</article><article><b>${s.quarantined} quarantined</b>Attribution blocked, even with a role check</article></section>
  <p><b>Alias check</b> · ${s.mapped_names} of ${s.alias_rows} mapped to ${s.distinct_ids} candidate IDs. ${s.alias_drafts} became drafts. ${s.role_unresolved} roles remain unresolved. Primary documents supported ${s.alias_roles_confirmed} roles across ${s.alias_checks} source checks. Conflicting parent information still blocks a draft. Ownership between two SEC filings is a draft inference. The first column shows the original label, which may name the wrong party.</p>
  <nav><label>Search<input id="query" type="search" placeholder="Name, number or ID"></label><label>Queue<select id="queue"><option value="">All entries</option><option value="review">Manual review</option><option value="quarantined">Quarantined</option><option value="draft">Drafts</option></select></label>
  <label>Check<select id="check"><option value="">All checks</option><option value="alias">Alias pass</option><option value="alias checked">Alias source checks</option><option value="alias role-unresolved">Alias with unclear role</option><option value="multi">Multiple parties</option><option value="amazon-victim">Amazon victim</option><option value="conflicting-parent-hint">Parent conflicts</option></select></label></nav>
  <small id="count" role="status"></small><table><thead><tr><th>Archive label and date</th><th>Candidate parties</th><th>Decision and sources</th></tr></thead><tbody>${rows.map(tableRow).join('')}</tbody></table>
  <script>
  const query=document.querySelector('#query'),queue=document.querySelector('#queue'),check=document.querySelector('#check'),rows=[...document.querySelectorAll('tbody tr')];
  function filter(){
    let n=0;
    for(const row of rows) {
      const tags=row.dataset.tags.split(' ');
      row.hidden=![queue.value,...check.value.split(' ')].every(x=>!x||tags.includes(x))||!row.textContent.toLowerCase().includes(query.value.toLowerCase().trim());
      if(!row.hidden)n++;
    }
    document.querySelector('#count').textContent=n+' of '+rows.length+' entries';
  }
  for(const field of [query,queue,check])field.addEventListener('input',filter);
  filter();
  </script></html>`;
}
