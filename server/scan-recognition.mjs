import express from 'express';
import sharp from 'sharp';
import {recognize} from './scan-claude.mjs';

const path='/api/v1/scan/recognize';
const coord=n=>Number.isFinite(n)&&n>=0&&n<=1;
const keys=(o,names)=>o!=null&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));

export function validScope(data){
  if(data?.consent==='selection+scene'){
    return keys(data,['consent','image','scene','point'])&&keys(data.point,['x','y'])&&
      coord(data.point.x)&&coord(data.point.y)&&typeof data.scene==='string'&&data.scene.length>0;
  }
  return ['selection','full-photo'].includes(data?.consent)&&keys(data,['consent','image']);
}

// Decode only JPEG previews, under a pixel budget. Never forward the original
// request body, EXIF, filenames, embedded thumbnails or trailing file data.
async function cleanImage(value){
  if(typeof value!=='string'||value.length<100||value.length>1_400_000||value.length%4||
    !value.startsWith('/9j/')||!/^[a-zA-Z0-9+/]+={0,2}$/.test(value))throw Error('Invalid JPEG');
  const bytes=Buffer.from(value,'base64');
  const image=sharp(bytes,{limitInputPixels:1440*1440,failOn:'warning'});
  const info=await image.metadata();
  if(info.format!=='jpeg'||info.width>1440||info.height>1440||Math.min(info.width,info.height)<4)
    throw Error('Invalid dimensions');
  return (await image.jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer()).toString('base64');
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

// Per-process safeguards for the public scanner. No image or query history.
// Budget includes failed provider calls. No automatic retries.
export function scanRecognition(app,{
  apiKey=process.env.ANTHROPIC_API_KEY?.trim(),model=process.env.ANTHROPIC_VISION_MODEL?.trim()||undefined,
  dailyLimit=Number(process.env.EA_CLAUDE_DAILY_LIMIT??40),identify=recognize,
  now=Date.now,timeoutMs=55000
}={}){
  const enabled=!!apiKey&&Number.isSafeInteger(dailyLimit)&&dailyLimit>0;
  let today=0,used=0,running=0;
  const clients=new Map();
  function remaining(req){
    const t=now(),date=Math.floor(t/86400000);
    if(date!==today){today=date;used=0}
    for(const [k,v] of clients)if(v.until<=t)clients.delete(k);
    // Railway sets the forwarded client address. The independent global
    // budget applies even when the proxy address changes.
    const address=req.get('x-forwarded-for')?.split(',').at(-1).trim()||req.ip;
    return {address,t,client:clients.get(address)};
  }
  const reject=(res,status)=>res.status(status).json({error:status===429?'limit':status===503?'unavailable':'scan_failed'});
  app.all(path,(_,res,next)=>{res.set('Cache-Control','no-store');next()});
  app.get(path,(_,res)=>res.json({available:enabled}));
  app.post(path,(req,res,next)=>{
    if(!enabled)return reject(res,503);
    if(!sameOrigin(req))return reject(res,403);
    if(!req.is('application/json'))return reject(res,415);
    const {client}=remaining(req);
    if(used>=dailyLimit||running>=3||client?.count>=4)return reject(res,429);
    next();
  },express.json({limit:'2800kb',inflate:false,strict:true}),(req,res)=>{
    if(!validScope(req.body))return reject(res,400);
    if(running>=3)return reject(res,429);
    running++;
    const task=new AbortController();
    const timer=setTimeout(()=>task.abort(),timeoutMs);
    const disconnected=()=>task.abort();
    res.once('close',disconnected);
    async function run(){
      let image,scene;
      const {point}=req.body;
      try{
        image=await cleanImage(req.body.image);
        if(point)scene=await cleanImage(req.body.scene);
      }catch{return reject(res,400)}
      finally{req.body=null}
      if(res.destroyed)return;
      if(task.signal.aborted)return reject(res,504);
      const {address,t,client}=remaining(req);
      if(used>=dailyLimit||client?.count>=4)return reject(res,429);
      clients.set(address,{count:(client?.count||0)+1,until:client?.until||t+600000});
      used++;
      const result=await identify({image,...(scene?{scene,point}:{}),signal:task.signal},{apiKey,model});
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
