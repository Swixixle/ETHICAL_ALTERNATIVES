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
const provider=name=>({'x-ethicalalt-provider':name});
const allKeys={
  OPENAI_API_KEY:'test-openai',ANTHROPIC_API_KEY:'test-claude',GEMINI_API_KEY:'test-gemini',
  OPENAI_VISION_MODEL:'openai-model',ANTHROPIC_VISION_MODEL:'claude-model',GEMINI_VISION_MODEL:'gemini-model'
};
async function serve(t,options={}){
  const calls=[],routes=[];
  const app=express();
  scanRecognition(app,{env:{ANTHROPIC_API_KEY:'test-only',EA_CLAUDE_DAILY_LIMIT:'6'},
    identify:async(input,route)=>{calls.push(input);routes.push(route);return answer},...options});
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
  return {post,calls,routes,get:()=>request('GET')};
}
test('missing server key disables all uploads and returns no credentials',async t=>{
  const {post,calls,get}=await serve(t,{env:{}});
  const check=await get();
  assert.deepEqual(await check.json(),{available:false,providers:{openai:false,claude:false,gemini:false}});
  assert.equal(check.headers.get('cache-control'),'no-store');
  assert.equal((await post(single)).status,503);
  for(const name of ['claude','openai','gemini'])assert.equal((await post(single,provider(name))).status,503);
  assert.equal(calls.length,0);
});
test('legacy clients can use only Claude, even when other providers are configured',async t=>{
  const {post,get,routes}=await serve(t,{env:{...allKeys,ANTHROPIC_API_KEY:' ',EA_GEMINI_DAILY_LIMIT:'0'}});
  assert.deepEqual(await (await get()).json(),{available:false,providers:{openai:true,claude:false,gemini:false}});
  assert.equal((await post(single)).status,503);
  assert.equal((await post(single,provider('claude'))).status,503);
  assert.equal((await post(single,provider('gemini'))).status,503);
  assert.equal((await post(single,provider('openai'))).status,200);
  assert.deepEqual(routes,[{provider:'openai',apiKey:'test-openai',model:'openai-model'}]);
});
test('selection and scene use exactly the chosen provider and its server configuration',async t=>{
  const {post,get,routes,calls}=await serve(t,{env:allKeys});
  assert.deepEqual(await (await get()).json(),{available:true,providers:{openai:true,claude:true,gemini:true}});
  for(const name of ['openai','claude','gemini']){
    const response=await post(pair,{...provider(name),authorization:'Bearer ignored','x-api-key':'ignored'});
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),answer);
    assert.deepEqual(routes.at(-1),{provider:name,model:name+'-model',apiKey:'test-'+name});
    assert.deepEqual(calls.at(-1).point,pair.point);
    assert.ok(calls.at(-1).scene&&calls.at(-1).scene!==image);
  }
  assert.equal((await post(single)).status,200);
  assert.equal(routes.at(-1).provider,'claude');
  assert.equal(routes.length,4);
});
test('rejects unknown or ambiguous provider headers, wrong origins and untrusted client settings',async t=>{
  const {post,calls}=await serve(t,{env:allKeys});
  for(const value of ['','OPENAI','unknown','constructor','__proto__','openai, claude']){
    assert.equal((await post(single,provider(value))).status,400);
  }
  for(const name of ['openai','claude','gemini']){
    assert.equal((await post(single,{...provider(name),origin:'https://other.test'})).status,403);
    for(const extra of [{apiKey:'bad'},{provider:'openai'},{model:'bad'},{scene:image}]){
      assert.equal((await post({...single,...extra},provider(name))).status,400);
    }
  }
  assert.equal(calls.length,0);
});
test('failed calls consume only their own provider budget without switching providers',async t=>{
  const routed=[];
  const {post}=await serve(t,{env:{...allKeys,EA_GEMINI_DAILY_LIMIT:'1',EA_OPENAI_DAILY_LIMIT:'1'},
    identify:async(_,route)=>{
      routed.push(route.provider);
      if(route.provider==='gemini')throw Error('provider unavailable');
      return answer;
    }});
  assert.equal((await post(single,provider('gemini'))).status,502);
  assert.equal((await post(single,provider('gemini'))).status,429);
  assert.equal((await post(single,provider('openai'))).status,200);
  assert.equal((await post(single,provider('openai'))).status,429);
  assert.equal((await post(single,provider('claude'))).status,200);
  assert.deepEqual(routed,['gemini','openai','claude']);
});
test('changing providers cannot bypass the shared client cooldown',async t=>{
  let clock=1;
  const {post,calls}=await serve(t,{env:allKeys,now:()=>clock});
  for(const name of ['openai','claude','gemini','claude'])assert.equal((await post(single,provider(name))).status,200);
  assert.equal((await post(single,provider('gemini'))).status,429);
  assert.equal(calls.length,4);
  clock+=600001;
  assert.equal((await post(single,provider('openai'))).status,200);
});
test('the logo detail comes only from selected pixels and carries no metadata',async t=>{
  const {post,calls}=await serve(t);
  const green=await sharp({create:{width:32,height:32,channels:3,background:'#0ae011'}}).png().toBuffer();
  const selected=await sharp(Buffer.from(image,'base64')).composite([{input:green,left:32,top:0}])
    .withExif({IFD0:{Copyright:'private'}}).jpeg().toBuffer();
  const detail={x:.5,y:0,w:.5,h:32/72};
  for(const data of [single,pair]){
    assert.equal((await post({...data,image:selected.toString('base64'),detail})).status,200);
    const call=calls.at(-1);
    assert.equal(Boolean(call.scene),Boolean(data.scene));
    assert.equal(Boolean(call.point),Boolean(data.point));
    assert.equal(call.detail,undefined);
    const zoom=sharp(Buffer.from(call.zoom,'base64'));
    const info=await zoom.metadata();
    assert.equal(info.exif,undefined);
    assert.equal(info.format,'jpeg');
    assert.equal(Math.max(info.width,info.height),512);
    const [r,g]=await zoom.resize(1,1).raw().toBuffer();
    assert.ok(g>r*1.5,'magnified the green patch rather than the red scene');
    const original=await sharp(Buffer.from(call.image,'base64')).metadata();
    assert.equal(original.width,64);
    assert.equal(original.height,72);
  }
  assert.equal(calls.length,2);
});
test('invalid logo coordinates and supplied image bytes are refused before inference',async t=>{
  const {post,calls}=await serve(t);
  const box={x:.2,y:.1,w:.4,h:.5};
  for(const detail of [null,false,image,[0,0,.5,.5],{...box,x:-.1},{...box,y:.6},
    {...box,w:.95},{...box,w:0},{...box,h:'0.1'},{...box,extra:image}]){
    assert.equal((await post({...single,detail})).status,400);
  }
  assert.equal((await post({...pair,zoom:image})).status,400);
  assert.equal(calls.length,0);
  for(const detail of [{x:0,y:0,w:1,h:1},{...box,w:.001}]){
    assert.equal((await post({...single,detail})).status,200);
    assert.equal(calls.at(-1).zoom,undefined);
  }
});
test('single selection discards metadata and conveys no context',async t=>{
  const {post,calls,get}=await serve(t);
  assert.deepEqual(await (await get()).json(),{available:true,providers:{openai:false,claude:true,gemini:false}});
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
  const {post,calls}=await serve(t,{now:()=>clock,env:{ANTHROPIC_API_KEY:'test-only',EA_CLAUDE_DAILY_LIMIT:'5'}});
  for(let i=0;i<4;i++)assert.equal((await post(single)).status,200);
  assert.equal((await post(pair)).status,429);
  clock+=600001;
  assert.equal((await post(pair)).status,200);
  assert.equal((await post(single,{'x-forwarded-for':'127.0.0.2'})).status,429);
  assert.equal(calls.length,5);
  clock+=86400000;
  assert.equal((await post(single)).status,200);
});

test('whole-scene inventory requires a distinct single-photo consent',async t=>{
  const {post,calls}=await serve(t,{env:allKeys});
  const inventory={consent:'inventory',image};
  for(const extra of [{scene:image},{image:null},{point:pair.point},{detail:{x:0,y:0,w:.3,h:.3}},
                     {zoom:image},{inventory:true},{consent:'selection',inventory:true}]){
    assert.equal((await post({...inventory,...extra},provider('openai'))).status,400);
  }
  assert.equal(calls.length,0);
  assert.equal((await post(inventory,provider('openai'))).status,200);
  assert.equal(calls.length,1);
  assert.deepEqual(Object.keys(calls[0]).sort(),['image','inventory','signal']);
  assert.equal(calls[0].inventory,true);
  assert.equal((await sharp(Buffer.from(calls[0].image,'base64')).metadata()).exif,undefined);
});
