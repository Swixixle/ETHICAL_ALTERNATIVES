import test from 'node:test';
import assert from 'node:assert/strict';
import {readSceneText,readNames,cancelRead} from '../client/src/utils/scanVision.js';
import {letterLine} from '../client/src/utils/scanLettering.js';

const profiles=[
  {slug:'nike',name:'Nike'},
  {slug:'apple',name:'Apple Inc.'},
  {slug:'microsoft',name:'Microsoft',aliases:['GitHub']},
  {slug:'alphabet',name:'Alphabet',aliases:['YouTube']},
  {slug:'north-face',name:'The North Face',parent:'VF Corporation'},
  {slug:'target',name:'Target'}
];
const frame={width:400,height:250};
const word=(text,x0,x1,y=25,confidence=95)=>({text,confidence,bbox:{x0,x1,y0:y,y1:y+25}});
const data=(...rows)=>({
  text:rows.map(row=>row.map(w=>w.text).join(' ')).join('\n'),confidence:96,
  blocks:[{paragraphs:[{lines:rows.map(words=>({words}))}]}]
});

function browser(t,outputs){
  const calls=[];
  t.after(()=>{cancelRead();delete globalThis.window;delete globalThis.document});
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage(){},translate(){},rotate(){},putImageData(){},
    getImageData:()=>({data:new Uint8ClampedArray(4)})
  })})};
  globalThis.window={location:{origin:'https://demo.invalid'},Tesseract:{async createWorker(){
    let mode;
    return {
      async setParameters(p){mode=p.tessedit_pageseg_mode},
      async recognize(canvas,_,options){
        calls.push({mode,width:canvas.width,height:canvas.height,blocks:!!options.blocks});
        return {data:outputs.shift()||data()};
      },
      terminate(){}
    };
  }}};
  return calls;
}

test('localize separate names, multi-word labels and repeated products without inferring owners',async t=>{
  const source=data(
    [word('GitHub',1,50),word('YouTube',55,125)],
    [word('Nike',10,60,65),word('Microsoft',100,220,65)],
    [word('The',10,45,120),word('North',50,110,120),word('Face',115,160,120)],
    [word('VF',20,40,160),word('Corporation',55,150,160)],
    [word('Nike',300,350,200)]
  );
  const calls=browser(t,[source]);
  const {hits,text}=await readSceneText(frame,profiles);
  assert.equal(text,source.text);
  assert.deepEqual(hits.map(h=>h.slug),['nike','microsoft','north-face','nike']);
  assert.equal(hits[2].text,'The North Face');
  assert.deepEqual(hits[2].box,{x:.025,y:.48,w:.375,h:.1});
  assert.deepEqual(calls,[{mode:'11',width:400,height:250,blocks:true}]);
});

test('no alias, parent, partial, ordinary sentence, out-of-range, low-confidence or cross-sign matches',async t=>{
  const input=data(
    [word('GitHub',20,100),word('YouTube',115,190)],
    [word('Apple',15,65),word('pie',70,115)],
    [word('VF',15,40),word('Corporation',46,155)],
    [word('North',10,75),word('Face',260,340)],
    [word('Nike',10,65,50,42),word('Nikes',90,160,50)],
    [word('Microsoft',10,92,244),word('Microsoft',105,205,22,NaN)],
    [word('Micr0soft',30,120)]
  );
  const calls=browser(t,[input,input]);
  assert.deepEqual((await readSceneText(frame,profiles)).hits,[]);
  assert.equal(calls.length,2);
});

test('second full-frame pass recovers faint names without duplicating an existing label',async t=>{
  const one={...data([word('Nike',10,70)]),confidence:47};
  const two=data([word('Nike',12,72)],[word('Target',240,330,150)]);
  browser(t,[one,two]);
  const {hits}=await readSceneText(frame,profiles);
  assert.deepEqual(hits.map(h=>[h.slug,h.level]),[['nike','exact'],['target','possible']]);
});

test('point read returns only print at the chosen product',async t=>{
  const source=data([word('Nike',10,60),word('Microsoft',180,300)]);
  browser(t,[source,source,source]);
  for(const [x,text] of [[.08,'Nike'],[.6,'Microsoft'],[.31,'']]){
    assert.equal((await readNames(frame,profiles,null,null,false,false,{x,y:.14})).text,text);
  }
});

test('two sloping rows are separated without a tap and never returned once per glyph',()=>{
  const w=320,h=200,pixels=new Uint8ClampedArray(w*h*4);
  for(const [left,top,drift] of [[24,28,2],[140,130,-2]]){
    for(let k=0;k<6;k++)for(let dx=0;dx<12;dx++)for(let dy=0;dy<21;dy++){
      pixels.set([250,245,247,255],4*((top+k*drift+dy)*w+left+17*k+dx));
    }
  }
  const rows=letterLine(pixels,w,h,0,0,true);
  assert.equal(rows.length,2);
  assert.ok(rows.every(r=>r.count===6&&r.box.w===97/w&&r.box.h===31/h));
  assert.deepEqual(rows.map(r=>r.box.x).sort((a,b)=>a-b),[24/w,140/w]);
});

test('a readable unbranded tag keeps every line without a brand requirement',async t=>{
  const text='Made in India\nBody: 95% cotton\n5% elastane\nWash separately';
  const calls=browser(t,[{text,confidence:94}]);
  assert.deepEqual(await readNames(frame,profiles,null,null,false,true),{text});
  assert.equal(calls.length,1);
});

test('an unclear tag gets a full-height retry with no duplicated lines or stray earlier numbers',async t=>{
  const text='58% cotton\n42% linen';
  const calls=browser(t,[{text:'80% rayon',confidence:37},{text,confidence:92}]);
  assert.equal((await readNames(frame,profiles,null,null,false,true)).text,text);
  assert.deepEqual(calls.map(c=>[c.mode,c.height]),[['6',250],['11',250]]);
});

test('sideways tag retries both directions, capped at four reads',async t=>{
  const text='100% cotton\nMade in India';
  const calls=browser(t,[data(),data(),data(),{text,confidence:94}]);
  assert.equal((await readNames(frame,profiles,null,null,false,true)).text,text);
  assert.deepEqual(calls.map(c=>c.width),[400,400,250,250]);
});
