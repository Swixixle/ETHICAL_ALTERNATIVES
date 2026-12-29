import express from 'express';
import sharp from 'sharp';
import {recognize} from './scan-claude.mjs';

const path='/api/v1/scan/recognize';
const coord=n=>Number.isFinite(n)&&n>=0&&n<=1;
const keys=(o,names)=>o!=null&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));

export function validScope(data){
  if(data?.consent==='inventory')return keys(data,['consent','image']);
  const fields=['consent','image'];
  if(data&&Object.hasOwn(data,'detail')){
    const d=data.detail;
    if(!keys(d,['x','y','w','h'])||![d.x,d.y,d.w,d.h].every(coord)||
       d.w<=0||d.h<=0||d.x+d.w>1+1e-8||d.y+d.h>1+1e-8)return false;
    fields.push('detail');
  }
  if(data?.consent==='selection+scene'){
    return keys(data,[...fields,'scene','point'])&&keys(data.point,['x','y'])&&
      coord(data.point.x)&&coord(data.point.y)&&typeof data.scene==='string'&&data.scene.length>0;
  }
  return ['selection','full-photo'].includes(data?.consent)&&keys(data,fields);
}

// Coordinates refer only to the approved selection, including when the user
// separately opts into a second photo. The client cannot supply a third image.
function closeupBounds({width,height},box){
  const w=box.w*width,h=box.h*height;
  if(Math.min(w,h)<6||Math.max(w,h)<12)return null;
  const pad=.18*Math.max(w,h);
  const left=Math.max(0,Math.floor(box.x*width-pad));
  const top=Math.max(0,Math.floor(box.y*height-pad));
  const right=Math.min(width,Math.ceil(box.x*width+w+pad));
  const bottom=Math.min(height,Math.ceil(box.y*height+h+pad));
  if((right-left)*(bottom-top)>.85*width*height)return null;
  return {left,top,width:right-left,height:bottom-top};
}

// Decode only JPEG previews, under a pixel budget. Never forward the original
// request body, EXIF, filenames, embedded thumbnails or trailing file data.
async function cleanImage(value,detail){
  if(typeof value!=='string'||value.length<100||value.length>1_400_000||value.length%4||
    !value.startsWith('/9j/')||!/^[a-zA-Z0-9+/]+={0,2}$/.test(value))throw Error('Invalid JPEG');
  const bytes=Buffer.from(value,'base64');
  const image=sharp(bytes,{limitInputPixels:1440*1440,failOn:'warning'});
  const info=await image.metadata();
  if(info.format!=='jpeg'||info.width>1440||info.height>1440||Math.min(info.width,info.height)<4)
    throw Error('Invalid dimensions');
  const jpeg=async source=>(await source.jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer()).toString('base64');
  const crop=detail&&closeupBounds(info,detail);
  const zoom=crop&&await jpeg(image.clone().extract(crop).resize(512,512,{fit:'inside'}));
  return {image:await jpeg(image),zoom};
}

function sameOrigin(req){
  const origin=req.get('origin');
  if(!origin||req.get('x-ethicalalt-scan')!=='1'||(req.get('sec-fetch-site')&&req.get('sec-fetch-site')!=='same-origin'))return false;
  try{
    const u=new URL(origin);
    return u.origin===origin&&u.host===req.get('host')&&
      (u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)));
  }catch{return false}
}

function providerConfig(env,provider,prefix){
  const apiKey=env[prefix+'_API_KEY']?.trim();
  const model=env[prefix+'_VISION_MODEL']?.trim()||undefined;
  const limit=Number(env['EA_'+provider.toUpperCase()+'_DAILY_LIMIT']??40);
  return {apiKey,model,limit,used:0,enabled:!!apiKey&&Number.isSafeInteger(limit)&&limit>0};
}

// Per-process safeguards for the public scanner. No image or query history.
// Each provider has its own daily budget including failures. The per-client
// allowance and concurrent request limit apply across all three providers.
export function scanRecognition(app,{
  env=process.env,identify=recognize,now=Date.now,timeoutMs=55000
}={}){
  const configs={
    openai:providerConfig(env,'openai','OPENAI'),
    claude:providerConfig(env,'claude','ANTHROPIC'),
    gemini:providerConfig(env,'gemini','GEMINI')
  };
  const providers=Object.fromEntries(Object.entries(configs).map(([name,c])=>[name,c.enabled]));
  let today=0,running=0;
  const clients=new Map();
  function remaining(req){
    const t=now(),date=Math.floor(t/86400000);
    if(date!==today){
      today=date;
      for(const config of Object.values(configs))config.used=0;
    }
    for(const [k,v] of clients)if(v.until<=t)clients.delete(k);
    // Railway sets the forwarded client address. The independent global
    // budget applies even when the proxy address changes.
    const address=req.get('x-forwarded-for')?.split(',').at(-1).trim()||req.ip;
    return {address,t,client:clients.get(address)};
  }
  const reject=(res,status)=>res.status(status).json({error:status===429?'limit':status===503?'unavailable':'scan_failed'});
  app.all(path,(_,res,next)=>{res.set('Cache-Control','no-store');next()});
  // The original client only offers Claude, and doesn't send a provider
  // header. Never reinterpret its consent as permission for another service.
  app.get(path,(_,res)=>res.json({available:providers.claude,providers}));
  app.post(path,(req,res,next)=>{
    if(!sameOrigin(req))return reject(res,403);
    const provider=req.get('x-ethicalalt-provider')??'claude';
    if(typeof provider!=='string'||!Object.hasOwn(configs,provider))return reject(res,400);
    const config=configs[provider];
    if(!config.enabled)return reject(res,503);
    if(!req.is('application/json'))return reject(res,415);
    const {client}=remaining(req);
    if(config.used>=config.limit||running>=3||client?.count>=4)return reject(res,429);
    res.locals.provider=provider;
    next();
  },express.json({limit:'2800kb',inflate:false,strict:true}),(req,res)=>{
    if(!validScope(req.body))return reject(res,400);
    if(running>=3)return reject(res,429);
    const {provider}=res.locals;
    const config=configs[provider];
    running++;
    const task=new AbortController();
    const timer=setTimeout(()=>task.abort(),timeoutMs);
    const disconnected=()=>task.abort();
    res.once('close',disconnected);
    async function run(){
      let image,zoom,scene;
      const {point,consent}=req.body;
      try{
        ({image,zoom}=await cleanImage(req.body.image,req.body.detail));
        if(point)scene=(await cleanImage(req.body.scene)).image;
      }catch{return reject(res,400)}
      finally{req.body=null}
      if(res.destroyed)return;
      if(task.signal.aborted)return reject(res,504);
      const {address,t,client}=remaining(req);
      if(config.used>=config.limit||client?.count>=4)return reject(res,429);
      clients.set(address,{count:(client?.count||0)+1,until:client?.until||t+600000});
      config.used++;
      const result=await identify({image,...(consent==='inventory'?{inventory:true}:{}),
        ...(zoom?{zoom}:{}),...(scene?{scene,point}:{}),signal:task.signal},
        {apiKey:config.apiKey,model:config.model,provider});
      if(!res.destroyed){
        if(task.signal.aborted)return reject(res,504);
        res.json(result);
      }
    }
    run().catch(error=>{
      if(res.headersSent||res.destroyed)return;
      reject(res,task.signal.aborted?504:error?.status===429?429:502);
    }).finally(()=>{
      clearTimeout(timer);
      res.off('close',disconnected);running--;
    });
  },(err,req,res,next)=>{
    // Parser errors may carry a copy of the request. Do not log or echo it.
    if(!res.destroyed&&!res.headersSent)reject(res,err?.status===413?413:400);
  });
}
