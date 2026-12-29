import {scanRecognition} from './scan-recognition.mjs';
import {foodLibrary} from './food-library.mjs';
import {catalogService} from './catalog/service.mjs';
import {evidenceService} from './evidence.mjs';
import {scanReports} from './scan-reports.mjs';
// Public profile lookups are read-only. Test uploads require a paired browser.
import express from 'express';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readdirSync, readFileSync, existsSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {HAND_AUTHORED_PROFILE_BATCH_DIRS} from './db/profileBatchManifest.mjs';

const base = dirname(fileURLToPath(import.meta.url));
const dist = join(base, '../client/dist');
const strings = x => Array.isArray(x) ? x.filter(v => typeof v === 'string' && v.trim()) : [];
const str = (...xs) => xs.find(v => typeof v === 'string' && v.trim())?.trim() || '';
const links = x => [...new Set(strings(x).filter(v => {
  try {const u = new URL(v);return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password}
  catch {return false}
}))];
const groups = new Map();
const folders = [
  ...Array.from({length:13},(_,i)=>'server/db/profiles_v'+(i+1)),
  ...HAND_AUTHORED_PROFILE_BATCH_DIRS.map(x=>'server/db/'+x),
  ...Array.from({length:13},(_,i)=>'db/profiles_v'+(i+3))
];
const seen = new Map();
const sections = ['legal','labor','political','environmental','executives','connections','tax','health_record'];
let total = 0;
for (const folder of folders) {
  const dir = join(base,'..',folder);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).sort().filter(s=>s.endsWith('.json'))) {
    const raw = readFileSync(join(dir,file),'utf8');
    const row = JSON.parse(raw);
    const p = {...row, ...row.profile};
    const slug = str(row.brand_slug,p.brand_slug,file.slice(0,-5)).toLowerCase();
    const name = str(row.brand_name,p.brand_name,p.brand,p.name);
    if (!name || !slug || /[/?#]/.test(slug)) throw new Error('Missing brand metadata in '+folder+'/'+file);
    if (!seen.has(slug)) seen.set(slug,new Set());
    if (seen.get(slug).has(raw)) continue;
    seen.get(slug).add(raw);
    const profile = {
      brand_name:name, brand_slug:slug, parent_company:str(p.parent_company,p.parent,p.ultimate_parent),
      profile_type:str(row.profile_type,p.profile_type,'database'), overall_concern_level:str(p.overall_concern_level,'unknown').toLowerCase(),
      executive_summary:str(p.executive_summary,p.investigation_summary,row.investigation_summary),
      primary_sources:links(row.primary_sources || p.primary_sources),
      aliases:strings(p.subsidiaries).slice(0,60),
      alternatives:Object.fromEntries(['cheaper','healthier','diy'].map(k=>[k,strings(p.alternatives?.[k])])),
      timeline:(Array.isArray(p.timeline)?p.timeline:[]).filter(Boolean).map(t=>({year:Number(t.year),event:str(t.event,t.description),severity:str(t.severity)})).filter(t=>t.event && Number.isInteger(t.year) && t.year>0),
      archive_source:folder+'/'+file
    };
    for(const key of sections){
      const s=p[key]||{};
      profile[key]={summary:str(s.summary, p[key+'_summary'],typeof s==='string'?s:''),
        flags:strings(s.flags||p[key+'_flags']),sources:links(s.sources||p[key+'_sources'])};
    }
    if(!groups.has(slug)) groups.set(slug,[]);
    groups.get(slug).push(profile);
    total++;
  }
}
seen.clear();
if (!groups.size) throw new Error('Empty archive');
// Only curated source metadata enters the public API. Raw provider output stays offline.
function loadResearch() {
  const encoded = [1,2,3,4].map(n=>process.env['EA_SOURCES_202604_'+n] || '').join('');
  if (!encoded && process.argv.includes('--check')) return new Map();
  const bytes = gunzipSync(Buffer.from(encoded,'base64'),{maxOutputLength:2_000_000});
  if (createHash('sha256').update(bytes).digest('hex')!=='894ac8621791b9fa5069a99c810496f3b65373ffd472435f5c70b95163365f74')
    throw new Error('Unexpected research snapshot');
  const entries = new Map(Object.entries(JSON.parse(bytes.toString('utf8'))));
  if (groups.size!==entries.size || [...groups.keys()].some(k=>!entries.has(k))) throw new Error('Unmatched research subjects');
  for (const r of entries.values()) {
    if(r.items.some(i=>!links([i.url]).length)) throw new Error('Invalid research link');
    r.urls = new Set(r.items.map(i=>i.url)).size;
  }
  return entries;
}
const recovered = loadResearch();
const material = [...recovered.values()];
const researchStats = {
  listed:material.filter(r=>r.listed).length,
  recovered:material.filter(r=>r.urls).length,
  checked:material.filter(r=>r.checks.length).length,
  urls:new Set(material.flatMap(r=>r.items.map(i=>i.url))).size,
  receipts:material.filter(r=>r.receipt).length,
  rounds:material.reduce((n,r)=>n+r.rounds.length,0)
};
const profiles = Array.from(groups, ([slug, rows])=>({
  slug,sourceCount:recovered.get(slug)?.urls||0,listed:!!recovered.get(slug)?.listed,checked:!!recovered.get(slug)?.checks.length,name:rows[0].brand_name,parent:rows[0].parent_company,profile_type:rows[0].profile_type,
  versions:rows.length,aliases:[...new Set(rows.flatMap(r=>[r.brand_name,...r.aliases]))],
  concern_level:rows[0].overall_concern_level
})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
const index = {researchStats,profiles,total:profiles.length,version_count:total,mode:'archive'};
const status = {ok:true,researchStats,mode:'archive',organizations:groups.size,versions:total,multiple:profiles.filter(p=>p.versions>1).length};
console.log('EthicalAlt',status);
const app = express();
app.disable('x-powered-by');
app.use((_,res,next)=>{
  res.set('X-Robots-Tag','noindex, nofollow');
  res.set('Referrer-Policy','no-referrer');
  res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data: https://cdn.shopify.com; worker-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'");
  next();
});
catalogService(app,{refresh:!process.argv.includes('--check')});
evidenceService(app,{refresh:!process.argv.includes('--check')});
scanReports(app);
scanRecognition(app);
// The same small index goes to every scanner. No shopping query is sent.
const groceries=foodLibrary(recovered);
app.get('/api/v1/food-library',(_,res)=>res.set('Cache-Control','public, max-age=3600').json(groceries));
app.get('/health',(_,res)=>res.json(status));
app.get('/robots.txt',(_,res)=>res.type('text').send('User-agent: *\nDisallow: /\n'));
app.get(['/api/library','/api/profiles/index'],(_,res)=>res.json(index));
app.get('/api/library/:slug',(req,res)=>{
  const rows=groups.get(req.params.slug.toLowerCase());
  if(!rows) return res.status(404).json({error:'No archived record for that name.'});
  res.json({profile:rows[0], versions:rows,research:recovered.get(req.params.slug.toLowerCase())});
});
app.use('/api',(_,res)=>res.status(404).json({error:'This archive supports read-only profile lookups.'}));
app.use('/vision',express.static(join(dist,'vision'),{maxAge:'7d'}));
app.use('/ocr',express.static(join(dist,'ocr'),{maxAge:'7d'}));
app.use(express.static(dist,{index:false,redirect:false}));
app.get(['/','/scan','/pro','/library','/black-book','/black-book/:slug','/research','/research/:slug','/library/:slug','/compare'],(_,res)=>res.sendFile(join(dist,'index.html')));
app.use((_,res)=>res.status(404).type('text').send('Not found'));
if (process.argv.includes('--check')) {
  if (!groups.has('amazon') || !groups.has('walmart') || !existsSync(join(dist,'index.html'))) throw new Error('Missing required archives or client build');
} else {
  app.listen(Number(process.env.PORT || 3001),'0.0.0.0');
}
