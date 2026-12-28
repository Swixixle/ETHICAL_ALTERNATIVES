import {watchSignature} from './companyCheck.js';

// The v1 tuple lives in companyCheck.js. Saved fields are comparison data only.
// Only the current API response may supply clickable URLs and action details.
const string = v => typeof v === 'string';
const list = (v,valid) => v === null || (Array.isArray(v) && v.every(valid));
const label = v => string(v) && v.length <= 200 && !/[<>\u0000-\u001f]|:\/\//.test(v);
const count = v => v === null || (Number.isSafeInteger(v) && v >= 0);

function parse(raw) {
  if (!string(raw) || raw.length > 250000) return null;
  let tuple;
  try { tuple = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(tuple) || ![10,11].includes(tuple.length)) return null;
  const [state,group,note,events,sources,docs,actions,parent,versions,links,passages=[]] = tuple;
  if (!label(state) || !label(group) || !(note === null || string(note)) ||
      !list(events,e => e && string(e.date) && string(e.text) && string(e.url)) ||
      !list(sources,s => s && string(s.title) && string(s.url)) ||
      !list(docs,string) || !Array.isArray(actions) ||
      !actions.every(a => Array.isArray(a) && a.length === 5 && a.every(string)) ||
      !(parent === null || string(parent)) || !count(versions) || !count(links) || !Array.isArray(passages) || !passages.every(string)) return null;
  return {state,group,note,events:events||[],sources:sources||[],docs:docs||[],actions,parent,versions,links,passages};
}

function liveLink(url) {
  if (!string(url)) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch { return false; }
}

// An event keeps its identity when its role or effective dates are corrected.
// A different party in the same proceeding always has a separate identity.
function actionId(key) {
  try {
    const v = JSON.parse(key);
    if (Array.isArray(v) && v.length === 6 && v.every(string)) return JSON.stringify(v.slice(0,2));
  } catch { /* Older keys can be opaque. */ }
  return key;
}
const eventKey = e => JSON.stringify([e.date,e.text,e.url]);
const sourceKey = s => JSON.stringify([s.title,s.url]);
const added = (fresh,saved,key) => {
  const old = new Set(saved.map(key));
  return fresh.filter(item=>!old.has(key(item)));
};

export function watchDelta(row,savedSignature) {
  const now = watchSignature(row);
  if (now === savedSignature) return [];
  const old = parse(savedSignature), current = parse(now);
  if (!old || !current) return [{text:'The saved comparison is out of date. Check the current record before marking it reviewed.'}];
  const changes = [];
  const add = (text,url) => changes.push(liveLink(url) ? {text,url} : {text});
  const source = current.sources[0]?.url;

  if (old.group !== current.group) {
    if (!old.group) add('New group evidence · ' + current.group,source);
    else if (!current.group) add('The previous group match for ' + old.group + ' needs verification.');
    else add('Documented group changed from ' + old.group + ' to ' + current.group,source);
  } else if (old.note !== current.note) {
    add('Ownership explanation updated' + (current.group ? ' · ' + current.group : ''),source);
  }
  for (const event of added(current.events,old.events,eventKey))
    add('Ownership event · ' + event.date + ' · ' + event.text,event.url);
  if (added(old.events,current.events,eventKey).length && !added(current.events,old.events,eventKey).length)
    add('An earlier ownership event is no longer listed.',source);
  if (old.group === current.group) {
    const fresh = added(current.sources,old.sources,sourceKey);
    if (fresh.length) add('Updated ownership source · ' + fresh[0].title,fresh[0].url);
    else if (added(old.sources,current.sources,sourceKey).length)
      add('An earlier ownership source is no longer listed.',source);
  }

  const savedActions = new Map(old.actions.map(a=>[actionId(a[0]),a]));
  for (const f of row.findings) {
    const id = actionId(f.attribution_key);
    const before = savedActions.get(id);
    savedActions.delete(id);
    const detail = f.date + ' · ' + f.entity + ' · ' + f.topic + ' · ' + f.status;
    if (!before) add('Added agency or court record · ' + detail,f.url);
    else if (before[0] !== f.attribution_key || before[1] !== f.url || before[2] !== f.disposition ||
             before[3] !== f.status || before[4] !== f.summary)
      add('Updated agency or court record · ' + detail,f.url);
  }
  if (savedActions.size) add(savedActions.size === 1
    ? 'One agency or court record is no longer listed. Its outcome may still need checking.'
    : savedActions.size + ' agency or court records are no longer listed. Check their outcomes separately.');

  // The SEC feed is a rolling window. Falling off its back is not a withdrawal.
  const previous = new Set(old.docs);
  for (const doc of row.issuer?.docs || []) {
    if (!previous.has(doc.accession))
      add('SEC filing added · ' + row.issuer.name + ' · Form ' + doc.form + ' · ' + doc.date,doc.url);
  }
  if (old.docs.length && !current.docs.length) add('SEC filings are no longer available for this match.');

  if (old.parent !== current.parent || old.versions !== current.versions || old.links !== current.links)
    add('Archived profile or research coverage changed. Check the underlying sources.');
  if (JSON.stringify(current.passages) !== JSON.stringify(old.passages))
    add('Reviewed passages or their scope changed. Check the named parties and any later decisions.');
  if (!changes.length && old.state !== current.state)
    add('Company match changed. Confirm the current identity.');
  return changes;
}
