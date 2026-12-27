import test from 'node:test';
import assert from 'node:assert/strict';
import {labelResult} from '../client/src/utils/labelLens.js';
import {clearReplies,exportReplies,readReplies,removeReply,replyContext,replyEvent,
 replyKey,replyLimit,saveReply,setReplyReviewed} from '../client/src/utils/makerReplies.js';

function storage(){
 const map=new Map();
 return {getItem:key=>map.get(key)??null,setItem:(key,v)=>map.set(key,v),removeItem:key=>map.delete(key)};
}
const text='Ethique Clarifying Shampoo\nIngredients: water, glycerin\nOrder: ZX900, jane@example.com';
const note='The maker says glycerin comes from plants.';

test('saving is explicit and contains only public context and a local note',()=>{
 const s=storage();
 const scan=labelResult(text);
 const before=structuredClone(scan);
 const preview=replyContext(scan);
 assert.equal(s.getItem(replyKey),null);
 const row=saveReply(scan,note,'https://maker.example/formula?token=secret#id',s);
 assert.equal(row.brand,'Ethique');
 assert.equal(row.item,'shampoo');
 assert.deepEqual(row.terms,['glycerin']);
 assert.equal(row.question,preview.question);
 assert.match(row.question,/source of glycerin/);
 assert.equal(row.source,'https://maker.example/formula');
 assert.equal(row.reviewed,false);
 assert.deepEqual(readReplies(s),[row]);
 assert.doesNotMatch(s.getItem(replyKey),/Clarifying|ZX900|jane|water|secret|#id|ingredients:|status/i);
 assert.deepEqual(scan,before);
 assert.deepEqual(labelResult(text),before);
});

test('untrusted scanner fields and modified storage cannot supply a verdict or extra data to the export',()=>{
 const s=storage();
 const scan={brand:'Private Name',item:'ZX900 black hoodie',text:'private heading',
  analysis:{ambiguous:[{term:'private person'},{term:'not vegan'},{term:'glycerin'},{term:'glycerin'}]}};
 const row=saveReply(scan,note,'',s);
 assert.equal(row.brand,'');
 assert.equal(row.item,'black hoodie');
 assert.deepEqual(row.terms,['glycerin']);
 const dirty={...row,verdict:'verified',question:'ZX900',raw:'secret'};
 s.setItem(replyKey,JSON.stringify([dirty]));
 assert.deepEqual(readReplies(s),[row]);
 const file=exportReplies([dirty,{...row,source:'javascript:alert(1)'}]);
 assert.deepEqual(JSON.parse(file).replies,[row]);
 assert.doesNotMatch(file,/private person|ZX900|secret|javascript|verdict|Private Name/);
});

test('rejects sensitive replies, invalid sources and private credentials without saving',()=>{
 const s=storage();
 const result=labelResult(text);
 for(const value of [' ','x'.repeat(replyLimit+1),'Jane@example.com','(212) 555-1234','https://example.com']){
  assert.throws(()=>saveReply(result,value,'',s));
 }
 for(const url of ['javascript:alert(1)','http://example.com','https://user:pass@example.com','https://example.com/jane%40mail.com']){
  assert.throws(()=>saveReply(result,note,url,s),/public https/);
 }
 assert.equal(s.getItem(replyKey),null);
});

test('updates notify the local notebook, preserve other notes, and clear only this storage key',t=>{
 const initial=globalThis.window;
 globalThis.window=new EventTarget();
 t.after(()=>{if(initial===undefined)delete globalThis.window;else globalThis.window=initial;});
 const s=storage();
 s.setItem('other','keep');
 let count=0;
 window.addEventListener(replyEvent,()=>count++);
 const a=saveReply(labelResult(text),note,'',s);
 const b=saveReply(labelResult('Nike black hoodie'),'Waiting for more detail.','',s);
 assert.deepEqual(readReplies(s),[b,a]);
 setReplyReviewed(a.id,true,s);
 assert.deepEqual(readReplies(s),[b,{...a,reviewed:true}]);
 setReplyReviewed(a.id,false,s);
 removeReply(b.id,s);
 assert.deepEqual(readReplies(s),[a]);
 clearReplies(s);
 assert.equal(s.getItem(replyKey),null);
 assert.equal(s.getItem('other'),'keep');
 assert.equal(count,6);
});

test('storage errors never masquerade as successful saves or overwrite an unreadable notebook',()=>{
 const scan=labelResult(text);
 const blocked={getItem(){throw new Error('access denied');}};
 assert.deepEqual(readReplies(blocked),[]);
 assert.throws(()=>saveReply(scan,note,'',blocked),/storage/);
 const s=storage();
 s.setItem(replyKey,'{broken');
 assert.deepEqual(readReplies(s),[]);
 assert.throws(()=>saveReply(scan,note,'',s),/storage/);
 assert.equal(s.getItem(replyKey),'{broken');
 clearReplies(s);
 s.setItem=()=>{throw new Error('quota');};
 assert.throws(()=>saveReply(scan,note,'',s),/storage/);
});
