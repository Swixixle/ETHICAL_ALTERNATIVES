import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {maskContains,overlaySubject,renderSubject} from '../client/src/utils/subjectRender.js';

function mask(width,height,alpha){
  const data=new Uint8ClampedArray(width*height);
  for(let i=0;i<data.length;i++)data[i]=alpha(i%width,Math.floor(i/width));
  return {width,height,data};
}

// The production image runs these tests without a browser or native canvas.
// Only the renderer's final compositing integration test uses optional Skia.
function browser(t,canvasFactory){
  const calls=[];
  const original=globalThis.document;
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    if(canvasFactory)return canvasFactory(1,1);
    const canvas={getContext:()=>ctx};
    const ctx={canvas,
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(image){canvas.pixels=image.data},
      drawImage(...args){calls.push({mode:this.globalCompositeOperation,args})},
      fillRect(){calls.push({mode:this.globalCompositeOperation,color:this.fillStyle})}
    };
    return canvas;
  }};
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original});
  return calls;
}

test('hit testing includes the last pixel and respects feathered edges and holes',()=>{
  const m=mask(4,1,x=>[127,128,0,255][x]);
  for(const [x,hit] of [[0,false],[.25,true],[.6,false],[1,true],[1.001,false],[-.2,false],[NaN,false]]){
    assert.equal(maskContains(m,{x,y:1}),hit);
  }
  assert.equal(maskContains(m,null),false);
  assert.equal(maskContains(null,{x:0,y:0}),false);
  assert.equal(maskContains({...m,width:10},{x:0,y:0}),false);
});

test('no selection never exports the entire input photo',t=>{
  browser(t);
  const blank=mask(4,3,()=>0),src={width:800,height:600};
  assert.equal(renderSubject(src,blank),null);
  assert.equal(renderSubject(src,{...blank,width:5}),null);
  assert.equal(renderSubject({naturalWidth:0,naturalHeight:0,width:100,height:100},mask(1,1,()=>255)),null);
  const empty=overlaySubject(blank);
  assert.deepEqual([empty.width,empty.height],[4,3]);
  assert.equal(empty.pixels,undefined);
});

test('use native photo pixels, not CSS display dimensions or mask resolution',t=>{
  const calls=browser(t);
  const src={naturalWidth:4000,naturalHeight:2000,width:400,height:200};
  const m=mask(8,4,(x,y)=>x>=2&&x<6&&y===2?255:0);
  const {canvas,box}=renderSubject(src,m,{maxSize:1000});
  assert.deepEqual(box,{x:.25,y:.5,w:.5,h:.25});
  assert.deepEqual([canvas.width,canvas.height],[1000,250]);
  assert.deepEqual(calls[0].args,[src,1000,1000,2000,500,0,0,1000,250]);
  assert.equal(calls[1].mode,'destination-in');
  assert.deepEqual(calls[1].args.slice(1),[2,2,4,1,0,0,1000,250]);
  assert.equal(calls.length,2);
  assert.equal(canvas.getContext('2d').globalCompositeOperation,'source-over');
});

test('relative padding clips to edges, keeps faint alpha and uses the longest subject dimension',t=>{
  const calls=browser(t);
  const m=mask(8,8,(x,y)=>x===0&&y===3?1:x===3&&y===4?255:0);
  const {canvas,box}=renderSubject({width:160,height:80},m,{padding:.25,background:'#fdfafa'});
  assert.deepEqual(box,{x:0,y:.125,w:.625,h:.75});
  assert.deepEqual([canvas.width,canvas.height],[100,60]);
  assert.deepEqual(calls.at(-1),{mode:'destination-over',color:'#fdfafa'});
  assert.equal(renderSubject({width:4800,height:2400},mask(1,1,()=>255)).canvas.width,2560);
});

test('the preview leaves the subject clear, adds an outer rim and preserves interior holes',t=>{
  browser(t);
  const m=mask(48,36,(x,y)=>x>=13&&x<=34&&y>=9&&y<=26&&!(x===24&&y===18)?255:0);
  const original=m.data.slice(),layer=overlaySubject(m);
  const at=(x,y)=>layer.pixels.slice((y*48+x)*4,(y*48+x+1)*4);
  assert.deepEqual([layer.width,layer.height],[48,36]);
  assert.equal(at(13,11)[3],0);
  assert.equal(at(19,18)[3],0);
  assert.ok(at(24,18)[3]>200);
  const [r,g,b,a]=at(12,12);
  assert.ok(r>=g&&g>b&&b>200&&a>220);
  assert.ok(at(11,12)[3]>at(0,0)[3]);
  assert.ok(at(0,0)[3]>50&&at(0,0)[3]<120);
  assert.deepEqual(m.data,original);
});

let createCanvas;
try{({createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas'))}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
test('native canvas preserves PNG transparency and high-resolution texture, with a separate flat OCR export',
  {skip:!createCanvas&&'Optional @napi-rs/canvas integration'},t=>{
    browser(t,createCanvas);
    const src=createCanvas(20,14),g=src.getContext('2d');
    g.fillStyle='#ff0000';g.fillRect(0,0,20,14);
    g.fillStyle='#0000ff';g.fillRect(9,0,1,14);
    const pixel=(c,x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data];
    const m=mask(20,14,(x,y)=>x<2||y<2||x>17||y>11||x===6?0:x===7?128:255);
    const {canvas}=renderSubject(src,m);
    assert.deepEqual([canvas.width,canvas.height],[16,10]);
    assert.equal(pixel(canvas,4,3)[3],0);
    assert.equal(pixel(canvas,5,3)[3],128);
    assert.deepEqual(pixel(canvas,7,3),[0,0,255,255]);
    assert.equal(canvas.toBuffer('image/png').subarray(1,4).toString(),'PNG');
    const flat=renderSubject(src,m,{background:'#ffffff'}).canvas;
    assert.deepEqual(pixel(flat,4,3),[255,255,255,255]);
    assert.deepEqual(pixel(src,6,5),[255,0,0,255]);
    const lowRes=mask(10,7,(x,y)=>x>=1&&x<9&&y>=1&&y<6?255:0);
    const detailed=renderSubject(src,lowRes).canvas;
    assert.deepEqual(pixel(detailed,7,3),[0,0,255,255]);
    assert.deepEqual(pixel(detailed,8,3),[255,0,0,255]);
    assert.equal(pixel(overlaySubject(m),9,5)[3],0);
  });
