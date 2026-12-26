// Single-service, read-only deployment. No database, provider SDK or research jobs.
import express from 'express';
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
const profiles = Array.from(groups, ([slug, rows])=>({
  slug,name:rows[0].brand_name,parent:rows[0].parent_company,profile_type:rows[0].profile_type,
  versions:rows.length,aliases:[...new Set(rows.flatMap(r=>[r.brand_name,...r.aliases]))],
  concern_level:rows[0].overall_concern_level
})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
const index = {profiles,total:profiles.length,version_count:total,mode:'archive'};
const status = {ok:true,mode:'archive',organizations:groups.size,versions:total,multiple:profiles.filter(p=>p.versions>1).length};
console.log('EthicalAlt',status);
const app = express();
app.disable('x-powered-by');
app.use((_,res,next)=>{
  res.set('X-Robots-Tag','noindex, nofollow');
  res.set('Referrer-Policy','no-referrer');
  res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; worker-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'");
  next();
});
app.get('/health',(_,res)=>res.json(status));
app.get('/robots.txt',(_,res)=>res.type('text').send('User-agent: *\nDisallow: /\n'));
app.get(['/api/library','/api/profiles/index'],(_,res)=>res.json(index));
app.get('/api/library/:slug',(req,res)=>{
  const rows=groups.get(req.params.slug.toLowerCase());
  if(!rows) return res.status(404).json({error:'No archived record for that name.'});
  res.json({profile:rows[0], versions:rows});
});
app.use('/api',(_,res)=>res.status(404).json({error:'This archive supports read-only profile lookups.'}));
app.use('/ocr',express.static(join(dist,'ocr'),{maxAge:'7d'}));
app.use(express.static(dist,{index:false,redirect:false}));
app.get(['/','/library','/black-book','/black-book/:slug','/library/:slug','/compare'],(_,res)=>res.sendFile(join(dist,'index.html')));
app.use((_,res)=>res.status(404).type('text').send('Not found'));
if (process.argv.includes('--check')) {
  if (!groups.has('amazon') || !groups.has('walmart') || !existsSync(join(dist,'index.html'))) throw new Error('Missing required archives or client build');
} else {
  app.listen(Number(process.env.PORT || 3001),'0.0.0.0');
}