// Explicit operator task. Public records contain no API keys, customer data,
// agency text or private drafts. Review the diff before committing a new seed.
import {writeFile} from 'node:fs/promises';
import {screenTreasury} from './treasury.mjs';
import {directory} from './directory.mjs';
import {targets} from './inventory.mjs';
import {checkCatalog} from './monitor.mjs';
const [snapshots,screen]=await Promise.all([checkCatalog(targets),screenTreasury(directory)]);
if(screen.status!=='ok')throw Error('Treasury check unavailable. Keep prior snapshot.');
screen.checked_ids=directory.map(e=>e.entity_id);
await writeFile(new URL('./treasury-seed.json',import.meta.url),JSON.stringify(screen,null,2)+'\n');
console.log('Treasury name checks',screen.checked_ids.length,'review',screen.reviews.length);
const counts={};
for(const p of targets){
 const s=snapshots[p.sku_id];
 const key=[s.availability,s.link,s.recall_source,s.recall].join(' ');
 counts[key]=(counts[key]||0)+1;
 if(s.availability!=='available'||s.recall!=='no_match')console.log(p.sku_id,key);
}
console.log('Checked',targets.length,counts);
await writeFile(new URL('./seed.json',import.meta.url),JSON.stringify(snapshots,null,2)+'\n');
