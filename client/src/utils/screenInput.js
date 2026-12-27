// Keep pasted material local. Never include input values in warnings.
const LIMIT = 50;
const header = /^(?:(?:legal|registered|trading|potential|proposed|primary) )?(?:company|brand|vendor|supplier|sponsor|business|organisation|organization|manufacturer|partner|entity|corporate|advertiser)(?: legal| display| trading)?(?: name| names)?$/;
const webHeader = /^(?:(?:company|brand|vendor|supplier|sponsor) )?(?:website|domain|url|website url|domain name)$/;
const otherHeader = /\b(?:email|e mail|phone|address|contact|notes?|id|amount|price|invoice|payment|zip|date|account|employee|contact person|contact name|number)\b/;
const suffix = /^(?:inc|incorporated|ltd|limited|llc|llp|lp|corp|corporation|plc|pllc|co|company|gmbh|ag|sa|nv|bv|oy|pty ltd|sarl|pvt ltd)$/i;
const key = s => s.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const isSuffix = s => suffix.test(s.replaceAll('.','').trim());

function delimiter(text) {
  const counts = {'\t':0, ',':0, ';':0};
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (!quoted && c === '\n') break;
    if (!quoted && Object.hasOwn(counts,c)) counts[c]++;
  }
  if (counts['\t']) return '\t';
  return counts[';'] > counts[','] ? ';' : ',';
}

// Parse records before selecting a column so quoted commas and newlines cannot
// accidentally shift a private cell into the name column.
function records(text,sep) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === sep || c === '\n') {
      row.push(field.trim());
      field = ''; closed = false;
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (closed) {
      if (!/\s/.test(c)) return null;
    } else if (c === '"' && !field.trim()) quoted = true;
    else field += c;
  }
  return quoted ? null : rows;
}

function websiteName(value) {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://'+value);
    if (url.username || url.password) return '';
    const labels = url.hostname.replace(/\.$/,'').split('.');
    const tld = labels.pop();
    if (!/^[a-z]{2,}$/i.test(tld)) return '';
    if (tld.length === 2 && /^(co|com|net|org|ac|gov)$/.test(labels.at(-1))) labels.pop();
    return labels.pop() || '';
  } catch { return ''; }
}

export function screenInput(raw) {
  const names = [], warnings = new Set(), seen = new Set();
  if (typeof raw !== 'string' || !raw.trim()) return {names,warnings:[]};
  if (raw.length > 1_048_576 || raw.includes('\0')) {
    return {names,warnings:['Use a smaller plain-text list or CSV with up to 50 companies.']};
  }
  let text = raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+/,'');
  const directive = /^sep=([,;\t])\n/i.exec(text);
  if (directive) text = text.slice(directive[0].length);
  const sep = directive?.[1] || delimiter(text);
  const rows = records(text,sep);
  if (!rows) return {names,warnings:['Check the quotation marks in the list or paste one company per line.']};
  if (!rows.length) return {names,warnings:[]};

  const headings = rows[0].map(key);
  const columns = headings.map((s,i)=>header.test(s)?i:-1).filter(i=>i>=0);
  const index = columns[0] ?? headings.findIndex(s=>webHeader.test(s));
  const hasHeader = index >= 0 && (rows.length > 1 || headings.length > 1);
  const table = hasHeader || (rows.some(row=>row.length>1) && (sep==='\t' || !!directive ||
    (rows.length>1 && rows.some(row=>row.slice(1).some(s=>s && !isSuffix(s))))));
  if (table && !hasHeader && headings.some((s,i)=>!rows[0][i].includes('@') && otherHeader.test(s))) {
    return {names,warnings:['No company column found. Paste the names alone or label one column Company.']};
  }
  if (table && !hasHeader) warnings.add('Using the first column only. Check that it contains company names.');
  if (hasHeader && headings.length>1) warnings.add('Using column '+(index+1)+' only. Other columns were ignored.');

  function add(value) {
    let name = value.replace(/^[-•*]\s+/,'').replace(/\s+/g,' ').trim();
    if (!name) return true;
    if (/^(?:https?:\/\/|www\.)/i.test(name) || /^[\w.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(name)) {
      name = websiteName(name);
      warnings.add('Check names inferred from websites. A domain alone cannot confirm ownership.');
    }
    if (name.length>160 || !/[\p{L}]/u.test(name) || /^[=+@-]/.test(name) ||
        /[<>@\u0000-\u001F\u202A-\u202E\u2066-\u2069]|:\/\//.test(name)) {
      warnings.add('Skipped entries that were too long or did not look like company names.');
      return true;
    }
    const id = name.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'");
    if (!seen.has(id)) {
      if (names.length === LIMIT) {
        warnings.add('Showing the first 50 distinct names. Run the remaining names separately.');
        return false;
      }
      names.push(name); seen.add(id);
    }
    return true;
  }
  outer: for (let i=hasHeader?1:0;i<rows.length;i++) {
    const row = rows[i];
    if (table) {
      if (hasHeader && headings.length===1 && sep===',' && row.length===2 && isSuffix(row[1])) {
        if (!add(row.join(', '))) break;
        continue;
      }
      if (hasHeader && row.length !== headings.length) {
        warnings.add('Skipped rows with a different number of columns. Quote company names containing commas.');
        continue;
      }
      if (!add(row[hasHeader?index:0] || '')) break;
    } else {
      for (let j=0;j<row.length;j++) {
        let name = row[j];
        if (sep===',' && name && row[j+1] && isSuffix(row[j+1])) name += ', '+row[++j];
        if (!add(name)) break outer;
      }
    }
  }
  if (!names.length && !warnings.size) warnings.add('No company names found.');
  return {names,warnings:[...warnings]};
}
