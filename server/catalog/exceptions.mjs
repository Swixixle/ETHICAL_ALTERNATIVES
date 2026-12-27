// Offline review only. No feed values are interpolated into executable code.
import {createHash} from 'node:crypto';

const states=new Map([
 ['review',['Human review','Check the product and the exact variants against the original evidence. Keep the listing on hold until the discrepancy is resolved.']],
 ['retry',['Retry checks','Refresh the source and repeat the failed check. Keep the last successful observation separate.']],
 ['waiting',['Waiting for seller','Look for a dated specification from the seller. A similar listing cannot supply this item’s missing details.']],
 ['excluded',['Excluded','Check why the item was left out before considering a new submission.']],
 ['existing',['Already listed','Compare the current listing and variant IDs with the previous receipt before changing coverage.']],
 ['publish',['Eligible','These listings passed the recorded checks. Confirm that the release includes them before reporting them as live.']]
]);
function nextStep(reason,verdict){
 if(verdict==='waiting'||verdict==='retry')return states.get(verdict)[1];
 if(/changed_listing_id|duplicate_merchant_id|identity_or_variant_changed|unrecognized_variant/.test(reason))return 'Compare merchant and variant IDs in the receipt with the current feed. Check whether a URL was reused or an option was replaced.';
 if(reason==='specification_changed')return 'Compare the item description and options against the saved specification. Collect fresh evidence before replacing a material claim.';
 if(reason==='broken_link')return 'Locate the current listing on the maker’s storefront. Check the product ID before linking a replacement page.';
 if(/recall|safety/.test(reason))return 'Open the notice and compare the exact product, model, dates and lot numbers. A possible match requires review.';
 if(/sanction|treasury|sdn|organization_identity/.test(reason))return 'Compare the named party, address and identifiers in the official record. A similar name alone cannot establish identity.';
 if(reason==='maker_review')return 'Review the linked company record once for this maker. Confirm the party and disposition before releasing any products. A settlement does not establish fault.';
 if(reason==='confirm_partner_identity')return 'Check the named partner’s role. The storefront alone cannot establish who makes, licenses or owns this product.';
 if(/vendor|supplier|maker|identity/.test(reason))return 'Confirm the seller and manufacturer separately. Check the legal name and storefront against the maker record.';
 if(/stock|sold_out|unavailable/.test(reason))return 'Recheck the selected variants on the product page. Only include variants with a current stock signal.';
 if(/variant|layer|component/.test(reason))return 'Separate variants and garment layers. Record each supported composition with the exact option or component it describes.';
 if(/material|composition|ingredient|fiber/.test(reason))return 'Compare the title, description and label. Resolve differences in ingredients or fiber percentages before approval.';
 if(/type|category/.test(reason))return 'Confirm the product category. Check for mixed packs, accessories and items sold together.';
 return states.get(verdict)[1];
}
const safeText=value=>['string','number'].includes(typeof value)?String(value).replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' '):'';
const esc=value=>safeText(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=s=>s.replaceAll('_',' ').replace(/^\w/,c=>c.toUpperCase());
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString().slice(0,16).replace('T',' ')+' UTC':'Date unavailable';
function link(url,title){
 if(typeof url!=='string'||!/^(https:\/\/)[^\/\\\s]/i.test(url)||/[\x00-\x20\\]/.test(url))return '';
 try{
  const u=new URL(url);
  if(u.protocol!=='https:'||u.username||u.password)return '';
  return '<a href="'+esc(u.href)+'" target="_blank" rel="noreferrer noopener">'+esc(title)+' ↗</a>';
 }catch{return ''}
}
function rowHtml({row,maker,verdict}){
 const status=row.status||{},source=row.source||{};
 const total=count(row.variant_count),available=count(row.available_count);
 const stock=total===null?'Variant count unavailable':
  available!==null&&available<=total?available+' of '+total+' variants reported available':
  total+(total===1?' variant':' variants')+' · stock unconfirmed';
 const claims=Array.isArray(row.material_claims)?row.material_claims.map(safeText).filter(Boolean).join(' · '):'';
 const dated=(title,day)=>title+(/^\d{4}-\d\d-\d\d$/.test(day)?' · '+day:'');
 const notice=link(status.recall_url,dated('Recall notice',status.recall_date));
 const history=link(status.history_url,dated('Earlier notice',status.history_date));
 return '<article data-maker="'+esc(maker)+'" data-status="'+verdict+'">'+
  '<div class="line"><span class="badge">'+states.get(verdict)[0]+'</span><strong>'+esc(row.maker||maker)+'</strong><small>'+stock+'</small></div>'+
  '<h3>'+esc(row.title||'Untitled listing')+'</h3>'+
  (row.review_source?'<p>'+link(row.review_source.url,row.review_source.title)+' · '+esc(row.review_source.note)+'</p>':'')+
  (claims?'<p><b>Item claims</b> · '+esc(claims)+'</p>':'')+
  (row.evidence?'<blockquote>'+esc(row.evidence)+'</blockquote>':'')+
  '<div class="line">'+(link(row.url,'Product page')||'<small>Product link unavailable</small>')+notice+history+link(source.url,'Feed')+'</div>'+
  '<details class="receipt"><summary>Receipt · '+esc(row.merchant_product_id||row.product_id)+'</summary>'+
  '<p>Listing · '+esc(row.product_id)+'<br>Merchant ID · '+esc(row.merchant_product_id)+'<br>Feed checked · '+stamp(source.checked_at)+'</p>'+
  (Array.isArray(row.variant_ids)&&row.variant_ids.length?'<p>Variant IDs · '+row.variant_ids.map(esc).join(', ')+'</p>':'')+
  (source.sha256?'<small>Feed SHA-256</small><code>'+esc(source.sha256)+'</code>':'')+
  (status.checked_at?'<p>Stock checked · '+stamp(status.checked_at)+'</p>':'')+
  (status.recall_checked_at?'<p>Recall check · '+stamp(status.recall_checked_at)+'</p>':'')+
  '</details></article>';
}

// This script only changes visibility. It never fetches or stores evidence.
function filters(){
 const one=id=>document.getElementById(id);
 const search=one('search'),maker=one('maker'),reason=one('reason');
 const buttons=[...document.querySelectorAll('button[data-status]')];
 const groups=[...document.querySelectorAll('.group')].map(group=>({
  group,number:group.querySelector('.number'),
  rows:[...group.querySelectorAll('article')].map(el=>({el,terms:el.textContent.toLowerCase()}))
 }));
 let status=buttons.find(b=>b.getAttribute('aria-pressed')==='true').dataset.status;
 function update(){
  let matches=0,visibleGroups=0;
  const terms=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.status===status));
  for(const {group,number,rows} of groups){
   const allowed=!reason.value||group.dataset.reason===reason.value;
   let n=0;
   for(const {el,terms:text} of rows){
    el.hidden=!(allowed&&(!status||status===el.dataset.status)&&(!maker.value||el.dataset.maker===maker.value)&&
      terms.every(term=>text.includes(term)||group.dataset.reason.toLowerCase().includes(term)));
    if(!el.hidden)n++;
   }
   number.textContent=String(n);
   group.hidden=n===0;
   if(n)group.open=++visibleGroups===1||!!terms.length||!!maker.value;
   matches+=n;
  }
  one('result').textContent=matches?matches+' '+(matches===1?'listing':'listings')+' · '+visibleGroups+' '+(visibleGroups===1?'reason':'reasons'):'No matching listings. Try clearing the filters.';
 }
 for(const b of buttons)b.onclick=()=>{status=b.dataset.status;update()};
 search.oninput=update;
 maker.onchange=reason.onchange=update;
 one('reset').onclick=()=>{status=maker.value=reason.value=search.value='';update();search.focus()};
 update();
}
const css=String.raw`
*{box-sizing:border-box}body{margin:0;background:#f7f6ee;color:#16382c;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:65rem;margin:auto;padding:clamp(16px,4vw,45px)}h1{font:normal clamp(34px,6vw,57px)/1.1 Georgia,serif;margin:.22em 0}
small,.hint{color:#53675f;font-size:14px}.kicker{font-size:12px;letter-spacing:.1em;text-transform:uppercase;font-weight:700}
p{margin:6px 0}button,select,input{font:inherit;color:inherit;background:#fff;border:1px solid #a7b9ae;padding:9px 12px;border-radius:8px;min-height:44px}
button,summary,select{cursor:pointer}button:hover,button[aria-pressed=true]{background:#16382c;color:white}button b{margin-left:7px}
button:focus-visible,summary:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid #ac591a;outline-offset:2px}
.line,nav{display:flex;gap:8px 16px;align-items:center;flex-wrap:wrap}nav{gap:7px;margin:24px 0 12px}nav button{font-size:14px}
.fields{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:12px}label{min-width:0;font-weight:600;font-size:14px}input,select{width:100%;font-size:16px;font-weight:400;margin-top:4px}
.results{justify-content:space-between;margin:10px 0}.results button{background:transparent;color:#10604d;border:0;text-decoration:underline}
.group{border:1px solid #bfcfc6;background:#fff;margin:12px 0;border-radius:10px}.group>summary{font:normal 23px/1.3 Georgia,serif;padding:16px 18px}
.number{float:right;padding:4px 10px;border-radius:6px;background:#e0efe4;font:bold 14px system-ui}.hint{padding:0 18px 15px;max-width:78ch}
article{padding:18px;border-top:1px solid #d4dfd8}article small{margin-left:auto}.badge{font-size:13px;background:#ebece8;padding:4px 9px;border-radius:6px}
article[data-status=review] .badge{color:#713c07;background:#ffebcc}article[data-status=publish] .badge{background:#e0efe4}
h3{font-size:18px;margin:.5em 0}a{color:#006449;text-underline-offset:3px;font-weight:600;padding:6px 0}blockquote{border-left:3px solid #b9ccb8;padding-left:12px;color:#3d5549;margin:10px 0}
.receipt{font-size:14px;color:#52645f}.receipt summary{padding:6px 0}code{display:block;overflow-wrap:anywhere}
@media(max-width:640px){.fields{grid-template-columns:1fr;gap:6px}nav button{flex:1 1 45%;padding:7px 4px;font-size:13px}article small{margin:0;flex-basis:100%}.group>summary,article{padding:13px}.group>summary{font-size:20px}}
[hidden]{display:none!important}
`;
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
export function exceptionsHtml(audit){
 const groups=new Map(),makers=new Map(),totals=new Map();
 const rows=Array.isArray(audit?.rows)?audit.rows:[];
 for(const item of rows){
  const row=item||{};
  const maker=safeText(row.maker_id)||'unresolved';
  const verdict=states.has(row.verdict)?row.verdict:'review';
  const reason=safeText(row.reason)||'unspecified';
  makers.set(maker,safeText(row.maker)||maker);
  totals.set(verdict,(totals.get(verdict)||0)+1);
  if(!groups.has(reason))groups.set(reason,[]);
  groups.get(reason).push({row,maker,verdict});
 }
 const active=(totals.get('review')||0)>0?'review':'';
 const button=(state,title,n)=>'<button data-status="'+state+'" aria-pressed="'+(state===active)+'">'+title+' <b>'+n+'</b></button>';
 const option=([key,name])=>'<option value="'+esc(key)+'">'+esc(name)+'</option>';
 const ordered=[...groups].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 const script='('+filters.toString()+')()';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';base-uri \'none\';form-action \'none\';script-src '+hash(script)+';style-src '+hash(css)+'">'+
  '<meta name="referrer" content="no-referrer"><title>Catalog review · EthicalAlt</title><style>'+css+'</style></head><body><main>'+
  '<header><div class="kicker">EthicalAlt · Private review</div><h1>Catalog exceptions</h1><small>'+stamp(audit?.generated_at)+' · '+rows.length+' listings</small>'+
  '<p>Review the evidence by reason. Filters work offline. This snapshot cannot change publication or stock.</p>'+
  (count(audit?.unresolved_variants)?'<p><b>'+audit.unresolved_variants+' unresolved variants</b> · Check their seller identities separately in the import queue.</p>':'')+'</header>'+
  '<nav aria-label="Review status">'+button('','All listings',rows.length)+[...states].map(([v,[name]])=>button(v,name,totals.get(v)||0)).join('')+'</nav>'+
  '<div class="fields"><label>Search<input id="search" type="search" autocomplete="off" placeholder="Product, ID or material"></label>'+
  '<label>Maker<select id="maker"><option value="">All makers</option>'+[...makers].sort((a,b)=>a[1].localeCompare(b[1])).map(option).join('')+'</select></label>'+
  '<label>Reason<select id="reason"><option value="">All reasons</option>'+ordered.map(([key])=>option([key,label(key)])).join('')+'</select></label></div>'+
  '<div class="line results"><strong id="result" role="status">'+(rows.length?'All listings':'No listings in this batch.')+'</strong><button id="reset">Clear filters</button></div>'+
  ordered.map(([key,items])=>'<details class="group" data-reason="'+esc(key)+'"><summary><span class="number">'+items.length+'</span>'+esc(label(key))+'</summary>'+
   '<p class="hint">'+nextStep(key,items[0].verdict)+'</p>'+items.map(rowHtml).join('')+'</details>').join('')+
  '</main><script>'+script+'</script></body></html>';
}
