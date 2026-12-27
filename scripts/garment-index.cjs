// Run with a local Railway preview serving /vision, playwright and Chromium.
// Product photos are used in memory only. Save quantized features, not images.
const {chromium}=require('playwright');
const {execFile}=require('node:child_process');
const fetchBytes=url=>require('node:util').promisify(execFile)('curl',['-fsSL','--retry','2','--max-time','20',url],{encoding:'buffer',maxBuffer:8e6}).then(r=>r.stdout);
(async()=>{
 const {garments}=await import('../client/src/utils/garments.js');
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  const page=await browser.newPage();
  await page.goto((process.env.PREVIEW||'http://127.0.0.1:4187')+'/scan',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {FilesetResolver,ImageEmbedder}=await import('/vision/vision_bundle.mjs');
   window.embedder=await ImageEmbedder.createFromOptions(await FilesetResolver.forVisionTasks('/vision/wasm'),{baseOptions:{modelAssetPath:'/vision/garment.tflite'},l2Normalize:true,quantize:true});
  });
  const index={};
  for(const item of garments){
   const p=JSON.parse(await fetchBytes(item.product+'.js'));
   const variants=new Map();
   for(const v of p.variants){
    if(!v.available||v.price!==item.price*100||item.name.includes('Ivory')&&v.option1!=='Ivory')continue;
    if(!variants.has(v.option1))variants.set(v.option1,v);
   }
   if(!variants.size)throw Error('Check price and availability '+p.handle);
   const list=index[p.handle]=[];
   await Promise.all([...variants.values()].map(async v=>{
    const url=new URL(v.featured_image.src);
    if(url.hostname!=='cdn.shopify.com')throw Error('Review image source');
    url.searchParams.set('width','448');
    const data=await fetchBytes(url.href);
    const features=await page.evaluate(async data=>{
     const img=new Image();img.src='data:image/jpeg;base64,'+data;await img.decode();
     const vector=window.embedder.embed(img).embeddings[0].quantizedEmbedding;
     return btoa(String.fromCharCode(...new Uint8Array(vector.buffer,vector.byteOffset,vector.byteLength)));
    },data.toString('base64'));
    list.push({color:v.option1,id:v.id,features,image:url.href});
   }));
   list.sort((a,b)=>a.id-b.id);console.log(p.handle,list.length);
  }
  require('fs').writeFileSync('client/src/utils/garmentIndex.js','export default '+JSON.stringify(index,null,1)+';\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
