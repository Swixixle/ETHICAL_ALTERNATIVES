import React, { useEffect, useMemo, useRef, useState } from 'react';

let loading;
function ocrLibrary() {
  if (window.Tesseract?.createWorker) return Promise.resolve(window.Tesseract);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = '/ocr/tesseract.min.js';
      const fail = () => { tag.remove(); loading = null; reject(new Error('Reader unavailable')); };
      tag.onerror = fail;
      tag.onload = () => window.Tesseract?.createWorker ? resolve(window.Tesseract) : fail();
      document.head.appendChild(tag);
    });
  }
  return loading;
}

function normalize(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, misses = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++misses > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return misses + a.length - i + b.length - j <= 1;
}

function suggest(rows, raw) {
  const q = normalize(raw);
  if (!q) return [];
  const words = q.split(' ').slice(0, 150);
  const hits = [];
  for (const p of rows) {
    let best = 0, reason = '';
    for (const [i, value] of [p.name, p.slug, p.parent, ...(Array.isArray(p.aliases) ? p.aliases : [])].entries()) {
      if (typeof value !== 'string') continue;
      const k = normalize(value).replace(/\s+(?:inc|llc|corp|corporation|ltd|company|limited|plc)$/, '');
      if (!k) continue;
      let score = 0;
      if (k === q || k.replaceAll(' ', '') === q.replaceAll(' ', '')) score = 100;
      else if (k.length >= 2 && (' ' + q + ' ').includes(' ' + k + ' ')) score = 70 + Math.min(k.length, 20);
      else if (q.length >= 2 && k.includes(q)) score = k.startsWith(q) ? 60 : 42;
      else if (k.length >= 5 && words.some(w => w.length >= 4 && oneEdit(w, k))) score = 29;
      if (score && i >= 2) score -= 5;
      if (score > best) {
        best = score;
        reason = i > 1 && normalize(value) !== normalize(p.name) ? value : '';
      }
    }
    if (best) hits.push({ p, best, reason });
  }
  return hits.sort((a, b) => b.best - a.best || String(a.p.name).localeCompare(String(b.p.name))).slice(0, 7);
}

const styles = `
.ealr{color:#f4eddf;background:#0f0f0f;font:16px/1.48 system-ui,sans-serif;max-width:620px;margin:0 auto;padding:18px;border:1px solid #37342e;border-radius:14px;text-align:left}
.ealr *{box-sizing:border-box}.ealr h2{font:500 29px/1.2 Georgia,serif;margin:0;color:#fff5dd}
.ealr p{margin:10px 0;color:#c7c3bb;font-size:14px}.ealr .ealr-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.ealr button,.ealr textarea{font:inherit;letter-spacing:normal;background:#1d1c1a;border:1px solid #504a41;color:#f8f2e4;padding:11px 14px;border-radius:9px;min-height:44px;cursor:pointer}
.ealr button:hover{border-color:#f0a820}.ealr button:focus-visible,.ealr textarea:focus-visible{outline:2px solid #f0a820;outline-offset:2px}
.ealr .ealr-primary{font-weight:650;background:#f0a820;color:#100d06;border-color:#f0a820}
.ealr .ealr-pick button{flex:1 0 auto}.ealr label{font-size:14px;display:block;margin-top:16px}
.ealr textarea{width:100%;display:block;margin-top:5px;resize:vertical;cursor:text}
.ealr .ealr-hit{display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:left;margin-top:7px;width:100%;overflow-wrap:anywhere}
.ealr .ealr-hit small{display:block;color:#c7c3bb}.ealr .ealr-hit b,.ealr .ealr-status{color:#ffc965}
.ealr .ealr-preview{max-width:100%;max-height:165px;display:block;border-radius:8px;margin:12px auto}.ealr input[hidden]{display:none!important}
`;

export default function LabelReader({ profiles = [], onPick, onClose }) {
  const camera = useRef(null), gallery = useRef(null), task = useRef(null);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const matches = useMemo(() => suggest(profiles, query), [profiles, query]);

  function stop() {
    const old = task.current;
    task.current = null;
    if (!old) return;
    clearTimeout(old.timer);
    old.worker?.terminate().catch(() => {});
  }
  useEffect(() => () => stop(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    stop();
    setBusy(false); setPreview(''); setQuery('');
    if (file.size > 24 * 1024 * 1024 || (file.type && !/^image\/(?:jpeg|png|webp|heic|heif|avif|bmp)$/i.test(file.type))) {
      setNote('Try a JPEG or PNG under 24 MB, or type the brand below.'); return;
    }
    const current = {};
    task.current = current;
    const active = () => task.current === current;
    function fail() {
      if (!active()) return;
      stop(); setBusy(false);
      setNote('Couldn’t read the photo. Try a close-up JPEG or type the name below.');
    }
    current.timer = setTimeout(fail, 65000);
    setBusy(true); setNote('Preparing photo…');
    try {
      const url = URL.createObjectURL(file);
      setPreview(url);
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!active()) return;
      const scale = Math.min(1.6, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setNote('Loading the English reader on this device…');
      const library = await ocrLibrary();
      if (!active()) return;
      const base = window.location.origin + '/ocr';
      const worker = await library.createWorker('eng', 1, {
        workerPath: base + '/worker.min.js', corePath: base, langPath: base,
        workerBlobURL: false, cacheMethod: 'none', errorHandler: fail,
        logger: ({ status, progress }) => {
          if (active() && status === 'recognizing text') setNote('Reading the label… ' + Math.round(progress * 100) + '%');
        },
      });
      if (!active()) { await worker.terminate(); return; }
      current.worker = worker;
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      if (!active()) return;
      const { data } = await worker.recognize(canvas);
      if (!active()) return;
      const text = (data.text || '').trim().slice(0, 1200);
      setQuery(text);
      setNote(text ? 'Review the text and choose a company below.' : 'No text detected. Try a clearer photo or type the brand.');
      stop(); setBusy(false);
    } catch { fail(); }
  }

  return (
    <section className="ealr" aria-label="Read a product label">
      <style>{styles}</style>
      <div className="ealr-actions">
        <h2>Read a label</h2>
        <button type="button" onClick={() => { stop(); onClose(); }}>Close</button>
      </div>
      <p>Fill the frame with the brand name. The reader looks for printed English text. Photos and extracted text stay on this device.</p>
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={read}/>
      <input hidden ref={gallery} type="file" accept="image/*" onChange={read}/>
      <div className="ealr-actions ealr-pick">
        <button type="button" className="ealr-primary" onClick={() => camera.current.click()}>Take photo</button>
        <button type="button" onClick={() => gallery.current.click()}>Choose image</button>
      </div>
      {preview && <img className="ealr-preview" src={preview} alt="Selected product label"/>}
      <p role="status" className="ealr-status">{note}</p>
      {busy && <button type="button" onClick={() => { stop(); setBusy(false); setNote('Reading stopped.'); }}>Cancel scan</button>}
      <label>Brand or label text
        <textarea rows={3} value={query} maxLength={1200} autoComplete="off" spellCheck={false}
          placeholder="Type a brand or edit the detected text"
          onChange={e => { stop(); setBusy(false); setNote(''); setQuery(e.target.value); }}/>
      </label>
      {!!query.trim() && <p aria-live="polite">{matches.length ? 'Possible matches · Select one to check the record.' : 'No matching record found. Try a shorter brand name or the parent company.'}</p>}
      {matches.map(({ p, reason }) => (
        <button type="button" className="ealr-hit" key={p.slug} onClick={() => { stop(); onPick(p.slug); }}>
          <span>{p.name}{reason && <small>{reason}</small>}</span><b aria-hidden="true">→</b>
        </button>
      ))}
    </section>
  );
}
