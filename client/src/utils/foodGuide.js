import {foodHistory} from './foodHistory.js';
import {foodIdentity} from './foodIdentity.js';
import {key,sourcedBrand,directFindings} from './entityEvidence.js';
import {verifiedFindings} from './verifiedFindings.js';
import {makerCheck,nameScreen,screeningIds} from './productLedger.js';
import {recallResults} from './recallLens.js';
import {suggestions} from './scanCatalog.js';
import {veganEvidence} from './veganProof.js';
import {compareFoodPrices} from './foodPrice.js';

const cooperatives={
 'deans-beans':'The Massachusetts SBDC documents the transition to a worker-owned cooperative.',
 'equal-exchange':'Equal Exchange describes one vote per worker-owner.',
 'pachamama-coffee':'Pachamama identifies the coffee growers as its owners.'
};
const label={
 handling:'Food handling',conduct:'Company practices',corruption:'Integrity controls',
 report:'Reporting',settlement:'Settlement',judgment:'Judgment',plea:'Guilty plea',recall:'Past recall',
 allegation:'Allegation',dismissed:'Dismissed',warning:'Warning',closed:'Closeout'
};
export const recordLabel=s=>label[s]||s;
const matches=(r,name)=>!!name&&r.terms.some(t=>key(t)===key(name));
function history(info){
 const {name,owner,slug}=info;
 const rows=[];
 for(const r of foodHistory){
  const direct=matches(r,name);
  if(direct||matches(r,owner))rows.push({...r,scope:direct?'Named company':'Group context'});
 }
 // Match only published actions tied to the reviewed party. A group link
 // never moves a parent's liability to a brand, factory or private label.
 const id=sourcedBrand(name)?.slug||(!owner?slug:null);
 for(const f of directFindings(slug,verifiedFindings)){
  if(!['starbucks','pepsico','kroger'].includes(f.entity_id))continue;
  rows.push({actor:f.entity,date:f.date,summary:f.summary,topic:'conduct',url:f.primary_source_url,
   brief:f.event_id==='nyc-dcwp-032-25-starbucks'?'New York City announced a settlement over scheduling and lost hours for hourly workers.':'',
   source:f.source,status:f.disposition,scope:id===slug?'Named company':'Group context'});
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date));
}
function score(info,records,policy,now){
 if(info.retail)return {tier:'?',title:'Maker unconfirmed',
  reason:'The store owns the brand. Look for “manufactured by” or “made by” to identify the producer.'};
 if(!info?.name||info.distributor)return {tier:'?',title:info?.distributor?'Distributor only':'Maker unclear',
  reason:'Add the front or a “made by” line. A store or distributor may use another producer.'};
 // The grade is a shopping prompt. Coverage, news, untested allegations,
 // concluded warnings, product notices and the price never change it.
 const since=new Date(now);
 since.setUTCFullYear(since.getUTCFullYear()-7);
 const event=records.find(r=>r.scope==='Named company'&&['judgment','plea','settlement'].includes(r.status)&&
  Date.parse(r.date)>=since.getTime()&&Date.parse(r.date)<=now);
 if(event)return {tier:'C',title:'Review the record',reason:event.brief||event.summary,event};
 const maker=info.maker;
 if(maker&&cooperatives[maker.entity_id]&&!makerCheck(maker,policy?.findings).hold&&
  nameScreen(policy?.treasury,maker.entity_id,now)==='no_match'){
  return {tier:'A',title:'Shared ownership',reason:cooperatives[maker.entity_id]};
 }
 if(!info.source&&!records.length)return {tier:'?',title:'More evidence needed',reason:'We could not verify this producer in the records checked.'};
 const past=records.find(r=>r.status==='recall'&&r.scope==='Named company');
 return {tier:'B',title:'Company traced',reason:past?
  'A '+past.date.slice(0,4)+' recall covered specific products. Add the barcode to check this package.':
  info.owner?'This identifies the brand group. The plant and working conditions are unconfirmed.':
  'The company is documented. Working conditions for this product are unconfirmed.'};
}
const terms=new Set(['milk chocolate','dark chocolate','chocolate','coffee','decaf coffee','cola','tortilla chips','nacho tortilla chips','tea']);
function alt(info,policy,prefs){
 if(!policy?.items||!info?.name||info.distributor||!terms.has(info.kind)||prefs.some(p=>p!=='strict'))return;
 if(/\b(?:latte|frappuccino|cappuccino|mocha|granola|hot chocolate|coffee cake|syrup|spread|morsels|herbal|chai|matcha|instant|pods?|capsules?|coffee bags|ground chicory|bottled|canned|iced|cold brew|white chocolate|chocolate chips|sugar free|unsweetened|creamers?|caffeine free)\b/i.test(info.header))return;
 if(info.kind==='tea'&&/\b(?:decaf|decaffeinated|white|oolong|mint|chamomile)\b/i.test(info.header))return;
 const modifier=info.kind==='tea'?info.header.match(/\b(?:green|black)\b/i)?.[0]:
  info.kind==='coffee'?info.header.match(/\b(?:dark|light|medium|french) roast\b/i)?.[0]:null;
 const query=modifier?modifier.toLowerCase()+' '+info.kind:info.kind;
 const choices=suggestions(query,info.name+' '+info.header,policy,info.name);
 for(const product of choices){
  if(product.category!=='food'||!product.check.nearby||product.check.status?.recall_source!=='openfda'||
   screeningIds(product).some(id=>nameScreen(policy.treasury,id)!=='no_match'))continue;
  if(prefs.includes('strict')&&!veganEvidence(product,policy,info.name))continue;
  if(info.kind==='coffee'&&/decaf/i.test(product.name))continue;
  if(modifier&&!new RegExp('\\b'+modifier.split(' ')[0]+'\\b','i').test([product.name,...product.tags,...product.material_claims].join(' ')))continue;
  if(query==='tortilla chips'&&/nacho/i.test(product.name))continue;
  if(query==='decaf coffee'&&!/decaf/i.test(product.name))continue;
  return {item:query,product};
 }
}
export function foodGuide(result,policy,{prefs=[],previous,now=Date.now(),includeSwap=true}={}){
 const info=foodIdentity(result);
 const {matches:notices}=recallResults(result,policy);
 const unsafe=info?.conflict||result.mixed||result.boundary||result.conflict||new Set(result.codes.map(c=>c.padStart(14,'0'))).size>1;
 const likely=!!info||notices.some(n=>n.agency==='USDA');
 if(!policy&&result.codes.length)return {likely,tier:'!',records:[]};
 if(notices.length)return {likely,tier:'!',title:'Check the notice first',reason:'A code matches a US notice. Compare the package, lot and dates with the original notice.',records:[],notices};
 if(unsafe)return {likely,tier:'?',title:'Check the sides',reason:'Scan one item at a time and include the complete warning line.',records:[]};
 if(!info&&result.mark)return {likely:false,tier:'?',title:'Possible logo',reason:'This could be '+result.mark+'. Add the printed name to check the company.',records:[]};
 if(!info)return {likely:false,tier:'?',title:'Show the food label',reason:'Try the brand, product name or producer line. A barcode alone may be enough to check a notice.',records:[]};
 const records=info.distributor||info.retail?[]:history(info),grade=score(info,records,policy,now);
 const price=info.kind&&info.price;
 const comparison=price&&previous?.kind===info.kind?compareFoodPrices(price,previous.price):'';
 return {...grade,likely,info,records,price,comparison,
  lead:includeSwap?alt(info,policy,prefs):null};
}
