import {test} from 'node:test';
import assert from 'node:assert/strict';
import {IncomingMessage,ServerResponse} from 'node:http';
import {Duplex} from 'node:stream';
import sharp from 'sharp';
import express from 'express';
import {scanRecognition} from './scan-recognition.mjs';

const photo=sharp({create:{width:64,height:72,channels:3,background:'#d13442'}});
const image=(await photo.withExif({IFD0:{Copyright:'hidden-mark'}}).jpeg().toBuffer()).toString('base64');
const single={consent:'selection',image};
const pair={consent:'selection+scene',image,scene:image,point:{x:.4,y:.8}};
const answer={item:'bag',brand:'',tag:'',confidence:'low',evidence:'',others:[]};
async function serve(t,options={}){
  const calls=[];
  const app=express();
  scanRecognition(app,{apiKey:'test-only',dailyLimit:6,
    identify:async(input)=>{calls.push(input);return answer},...options});
  // Exercise the Express router and JSON parser in memory, including on
  // build workers and offline environments that cannot open a network port.
  const origin='https://example.test';
  function request(method,body,headers){
    return new Promise((resolve,reject)=>{
      const socket=new Duplex({read(){},write(chunk,encoding,done){done()}});
      const req=new IncomingMessage(socket);
      req.url='/api/v1/scan/recognize';req.method=method;
      req.headers={host:'example.test','x-forwarded-for':'127.0.0.1',...headers};
      req.httpVersionMajor=1;req.httpVersionMinor=1;
      const res=new ServerResponse(req);
      res.assignSocket(socket);
      const end=res.end;
      res.end=function(chunk,...args){
        const response=new Response(chunk,{status:this.statusCode,headers:this.getHeaders()});
        end.call(this,chunk,...args);
        resolve(response);
      };
      req.on('error',reject);
      if(body){
        req.headers['content-length']=String(Buffer.byteLength(body));
        req.push(Buffer.from(body));
      }
      req.complete=true;
      req.push(null);
      app(req,res);
    });
  }
  const post=(value,overrides={})=>request('POST',typeof value==='string'?value:JSON.stringify(value),
    {origin,'content-type':'application/json','x-ethicalalt-scan':'1',...overrides});
  return {post,calls,get:()=>request('GET')};
}
test('missing server key disables all uploads and returns no credentials',async t=>{
  const {post,calls,get}=await serve(t,{apiKey:''});
  const check=await get();
  assert.deepEqual(await check.json(),{available:false});
  assert.equal(check.headers.get('cache-control'),'no-store');
  assert.equal((await post(single)).status,503);
  assert.equal(calls.length,0);
});
test('single selection discards metadata and conveys no context',async t=>{
  const {post,calls,get}=await serve(t);
  assert.deepEqual(await (await get()).json(),{available:true});
  const response=await post(single);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),answer);
  assert.deepEqual(Object.keys(calls[0]).sort(),['image','signal']);
  const metadata=await sharp(Buffer.from(calls[0].image,'base64')).metadata();
  assert.equal(metadata.exif,undefined);
  assert.equal(metadata.width,64);
  assert.notEqual(calls[0].image,image);
  assert.equal((await post({consent:'full-photo',image})).status,200);
  assert.ok(!calls[1].scene);
});
test('separate opt-in required for the scene and tap coordinates',async t=>{
  const {post,calls}=await serve(t);
  for(const body of [{image},{...single,scene:image},{...single,point:pair.point},
    {...pair,consent:'selection'},{...pair,point:{x:2,y:0}},{...pair,point:null},
    {...pair,scene:''},{...pair,point:{...pair.point,more:'hidden'}},{...single,prompt:'untrusted'}]){
    assert.equal((await post(body)).status,400);
  }
  assert.equal(calls.length,0);
  assert.equal((await post(pair)).status,200);
  assert.deepEqual(calls[0].point,pair.point);
  assert.ok(calls[0].scene&&calls[0].scene!==image);
});
test('rejects cross-site, malformed, spoofed, oversize or non-JPEG posts before the provider',async t=>{
  const {post,calls}=await serve(t);
  for(const headers of [{origin:'https://example.net'},{'x-ethicalalt-scan':'0'},{'sec-fetch-site':'cross-site'}])
    assert.equal((await post(single,headers)).status,403);
  assert.equal((await post(single,{'content-type':'text/plain'})).status,415);
  const huge=(await sharp({create:{width:1441,height:50,channels:3,background:'red'}})
    .jpeg().toBuffer()).toString('base64');
  const png=(await photo.png().toBuffer()).toString('base64');
  for(const value of [null,[],png,huge,'/9j/'+'A'.repeat(800),image.slice(0,600)]){
    assert.equal((await post({...single,image:value})).status,400);
  }
  const broken=await post('{"private":"should never be echoed"');
  assert.equal(broken.status,400);
  assert.doesNotMatch(await broken.text(),/never be echoed/);
  assert.equal((await post({...single,image:'x'.repeat(2900000)})).status,413);
  assert.equal(calls.length,0);
});
test('time limits cancel recognition and upstream errors remain private',async t=>{
  const hanging=await serve(t,{timeoutMs:75,identify:({signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  })});
  assert.equal((await hanging.post(single)).status,504);
  const failed=await serve(t,{identify:async()=>{throw Error('private-provider-output')}});
  const response=await failed.post(single);
  assert.equal(response.status,502);
  assert.doesNotMatch(await response.text(),/private-provider-output/);
});
test('per-client cooldown and service limit count upstream requests only',async t=>{
  let clock=1;
  const {post,calls}=await serve(t,{now:()=>clock,dailyLimit:5});
  for(let i=0;i<4;i++)assert.equal((await post(single)).status,200);
  assert.equal((await post(pair)).status,429);
  clock+=600001;
  assert.equal((await post(pair)).status,200);
  assert.equal((await post(single,{'x-forwarded-for':'127.0.0.2'})).status,429);
  assert.equal(calls.length,5);
  clock+=86400000;
  assert.equal((await post(single)).status,200);
});
