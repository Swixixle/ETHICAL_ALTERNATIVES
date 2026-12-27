import express from 'express';
import {createHash,timingSafeEqual} from 'node:crypto';
import {validReport} from '../client/src/utils/scanReport.js';
import {createInbox} from './scan-inbox.mjs';

// Only a paired tester can submit. There is deliberately no public report reader.
export function scanReports(app,{fingerprint=process.env.EA_SCAN_UPLOAD_SHA256,save=createInbox(),clock=Date.now}={}){
 const path='/api/scan-reports';
 const expected=/^[a-f0-9]{64}$/.test(fingerprint||'')?Buffer.from(fingerprint,'hex'):null;
 let until=0,writes=0;
 function authorize(req,res,next){
  res.set('Cache-Control','no-store');
  if(!expected)return res.sendStatus(503);
  const token=/^Bearer ([a-zA-Z0-9_-]{43})$/.exec(req.get('authorization')||'')?.[1];
  if(!token||!timingSafeEqual(expected,createHash('sha256').update(token).digest())||
    req.get('sec-fetch-site')&&req.get('sec-fetch-site')!=='same-origin')return res.sendStatus(403);
  if(!req.is('application/json'))return res.sendStatus(415);
  if(clock()>=until){until=clock()+60000;writes=0}
  if(++writes>30)return res.set('Retry-After','60').sendStatus(429);
  next();
 }
 app.post(path,authorize,express.json({limit:'48kb',inflate:false}),async(req,res)=>{
  if(!validReport(req.body))return res.sendStatus(400);
  try{
   await save(req.body);
   res.json({accepted:req.body.id});
  }catch{res.sendStatus(503)}
 },(err,req,res,next)=>{
  // Never log the rejected request, echo its contents or expose storage errors.
  res.sendStatus(err.status===413?413:400);
 });
}
