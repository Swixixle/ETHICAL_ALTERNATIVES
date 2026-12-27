// No database, network, model calls or publishing. Outputs are private and
// must stay outside the site and client bundle.
import {mkdirSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dryRun,readArchive} from './ledger.mjs';
import {reviewPage} from './review-page.mjs';
import {publicFindings} from '../../client/src/utils/attribution.js';

const [input,destination]=process.argv.slice(2);
if(!input) throw new Error('Usage: npm run attribution:dry -- <archive> [private-output-folder]');
const result=dryRun(readArchive(resolve(input)));
const {rows,summary,queue}=result;
if(publicFindings(rows).length) throw Error('Archive isolation failure');
console.table(summary);

if(destination) {
  const root=fileURLToPath(new URL('../../',import.meta.url));
  mkdirSync(destination,{recursive:true,mode:0o700});
  const dir=realpathSync(destination);
  if((dir+sep).startsWith(root)) throw Error('Choose a private folder outside the checkout');
  const save=(name,data)=>writeFileSync(join(dir,name),data,{mode:0o600});
  save('ledger.json',JSON.stringify({summary,rows},null,2)+'\n');
  save('review-queue.json',JSON.stringify(queue,null,2)+'\n');
  save('review.html',reviewPage(result));
}
if(summary.unknown_or_modified || summary.missing_from_archive) {
  console.error('Archive has changed. Unrecognized rows have no inherited decisions. Reconcile the audit manifest.');
  process.exitCode=1;
}
