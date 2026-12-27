// This is a shared index of further reading, never evidence for a grade.
// Require both an exact archive identity and a reviewed publisher URL.
// Some TriSensor dates are approximate event dates. Use publication dates
// from the linked articles and agencies instead. Actor stays on every link.
const actors={
 pepsico:{
  'PepsiCo, Inc.':['PepsiCo'],
  'Frito-Lay, Inc.':['Frito-Lay'],
  'The Quaker Oats Company':[]
 },
 nestle:{'Nestlé USA, Inc.':['Nestlé USA']},
 'tyson-foods':{'Tyson Foods, Inc.':['Tyson Foods']},
 target:{'Target Corporation':[]},
 amazon:{'Amazon.com, Inc.':[]}
};
const reviewed=new Map([
 ['PepsiCo, Inc.','2026-01-21','Atlanta Civic Circle','Driver union vote',
  'https://atlantaciviccircle.org/2026/01/21/pepsi-drivers-in-atlanta-and-lithonia-unionize-with-teamsters/'],
 ['PepsiCo, Inc.','2025-12-22','Food Dive','Pricing lawsuit allegations',
  'https://www.fooddive.com/news/pepsico-walmart-price-fixing-class-action-lawsuit/808485/'],
 ['PepsiCo, Inc.','2025-05-22','FTC','Competition case dismissal',
  'https://www.ftc.gov/news-events/news/press-releases/2025/05/ftc-dismisses-lawsuit-against-pepsico'],
 ['Frito-Lay, Inc.','2025-03-27','FDA','Tostitos recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/frito-lay-issues-limited-recall-tostitos-cantina-traditional-yellow-corn-tortilla-chips-undeclared'],
 ['Frito-Lay, Inc.','2024-12-18','FDA','Lay’s recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/frito-lay-issues-limited-recall-undeclared-milk-lays-classic-potato-chips-distributed-oregon-and'],
 ['PepsiCo, Inc.','2024-06-12','FDA','Danville facility letter',
  'https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/pepsico-inc-679972-06122024'],
 ['The Quaker Oats Company','2024-01-11','FDA','Quaker recall update',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/update-quaker-issues-revised-recall-notice-additional-products-due-possible-health-risk'],
 ['Frito-Lay, Inc.','2021-02-17','EEOC','Workplace accommodation settlement',
  'https://www.eeoc.gov/newsroom/frito-lay-settles-eeoc-religious-discrimination-lawsuit'],
 ['Frito-Lay, Inc.','2020-11-24','FDA','Food label controls',
  'https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/frito-lay-inc-611243-11242020'],
 ['Nestlé USA, Inc.','2025-03-18','FDA','Frozen meal recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-limited-quantity-lean-cuisiner-and-stouffersr-frozen-meals-due'],
 ['Nestlé USA, Inc.','2022-11-03','FDA','Edible cookie dough recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-limited-quantity-edible-chocolate-chip-cookie-dough-tubs'],
 ['Nestlé USA, Inc.','2022-10-17','FDA','Stuffed cookie dough recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-nestler-toll-houser-stuffed-chocolate-chip-cookie-dough-fudge'],
 ['Nestlé USA, Inc.','2017-12-29','FDA','Pizza snack recall notice',
  'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-initiates-voluntary-recall-hot-pocketsr-four-cheese-pizza-snack-bites-due-undeclared'],
 ['Tyson Foods, Inc.','2026-04-09','Axios','Oklahoma poultry litigation',
  'https://www.axios.com/local/nw-arkansas/2026/04/09/judge-rejects-oklahoma-poultry-company-settlements'],
 ['Tyson Foods, Inc.','2026-01-28','DTN','Pork pricing settlement coverage',
  'https://www.dtnpf.com/agriculture/web/ag/news/business-inputs/article/2026/01/28/tyson-reaches-48m-pork-antitrust'],
 ['Tyson Foods, Inc.','2026-01-13','Investigate Midwest','Oklahoma watershed case',
  'https://investigatemidwest.org/2026/01/13/fact-checking-claims-made-about-oklahomas-lawsuit-against-tyson-foods/'],
 ['Tyson Foods, Inc.','2024-12-17','Investigate Midwest','Contract grower investigation',
  'https://investigatemidwest.org/2024/12/17/usdas-investigation-into-tyson-foods-has-collected-thousands-of-documents-would-donald-trump-end-it/'],
 ['Tyson Foods, Inc.','2024-10-28','Investigate Midwest','Child labor inquiry',
  'https://investigatemidwest.org/2024/10/28/graphic-tyson-foods-under-investigation-for-employing-minors-amid-surge-in-us-child-labor-violations/'],
 ['Tyson Foods, Inc.','2024-05-07','Investigate Midwest','Water pollution reporting',
  'https://investigatemidwest.org/2024/05/07/tyson-foods-released-371-million-pounds-of-pollution-into-u-s-waterways-report/'],
 ['Tyson Foods, Inc.','2011-02-10','US Department of Justice','Foreign bribery resolution',
  'https://www.justice.gov/archives/opa/pr/tyson-foods-inc-agrees-pay-4-million-criminal-penalty-resolve-foreign-bribery-allegations'],
 ['Target Corporation','2024-02-03','The Marshall Project','Prison labor in food supply chains',
  'https://www.themarshallproject.org/2024/02/03/food-prison-labor-walmart-target'],
 ['Target Corporation','2015-08-24','EEOC','Hiring practices settlement',
  'https://www.eeoc.gov/newsroom/target-corporation-pay-28-million-resolve-eeoc-discrimination-finding'],
 ['Amazon.com, Inc.','2021-06-10','FTC','Delivery driver tips order',
  'https://www.ftc.gov/news-events/news/press-releases/2021/06/ftc-approves-final-administrative-consent-order-against-amazon-withholding-customer-tips-amazon-flex'],
].map(([actor,date,source,topic,url])=>[url,{actor,date,source,topic,url}]));

const name=s=>typeof s==='string'?s.normalize('NFD').replace(/\p{M}/gu,'')
 .toLowerCase().replace(/[.,]/g,'').replace(/[-\s]+/g,' ').trim():'';
export function foodLibrary(recovered){
 const entries={};
 for(const [slug,subjects] of Object.entries(actors)){
  const items=recovered.get(slug)?.items;
  if(!Array.isArray(items))continue;
  const records=new Set();
  for(const item of items){
   const link=reviewed.get(item?.url);
   if(!link||!Object.hasOwn(subjects,link.actor))continue;
   const entity=name(item.entity);
   if([link.actor,...subjects[link.actor]].some(alias=>name(alias)===entity))records.add(link);
  }
  if(records.size)entries[slug]=[...records].sort((a,b)=>b.date.localeCompare(a.date));
 }
 return {version:1,entries};
}
