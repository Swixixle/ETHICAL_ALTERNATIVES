// Explicit operator task. Public records contain no API keys, customer data,
// agency text or private drafts. Review the diff before committing a new seed.
import {mergeSnapshot,mergeTreasury} from './service.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {screenTreasury} from './treasury.mjs';
import {directory} from './directory.mjs';
import {targets} from './inventory.mjs';
import {checkCatalog} from './monitor.mjs';
const [snapshots,latest]=await Promise.all([checkCatalog(targets),screenTreasury(directory)]);
if(latest.status!=='ok')throw Error('Treasury check unavailable. Keep prior snapshot.');
const prior=JSON.parse(await readFile(new URL('./seed.json',import.meta.url)));
for(const id of Object.keys(snapshots))snapshots[id]=mergeSnapshot(prior[id],snapshots[id]);
const screen=mergeTreasury(JSON.parse(await readFile(new URL('./treasury-seed.json',import.meta.url))),latest);
await writeFile(new URL('./treasury-seed.json',import.meta.url),JSON.stringify(screen,null,2)+'\n');
console.log('Treasury name checks',screen.checked_ids.length,'review',screen.reviews.length,'possible',screen.possible.length);
const counts={};
for(const p of targets){
 const s=snapshots[p.sku_id];
 const key=[s.availability,s.link,s.recall_source,s.recall].join(' ');
 counts[key]=(counts[key]||0)+1;
 if(s.availability!=='available'||s.recall!=='no_match')console.log(p.sku_id,key);
}
console.log('Checked',targets.length,counts);
await writeFile(new URL('./seed.json',import.meta.url),JSON.stringify(snapshots,null,2)+'\n');
