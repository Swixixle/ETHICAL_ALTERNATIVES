import {readBlend} from './garments.js';

// A close-up must not replace a previously seen whole garment.
export function liveEvidence(previous={}){
 const seen={},locked={brand:previous.brand,tag:readBlend(previous.tag||'').blend?previous.tag:''};
 let best=previous.visual?.[0]?.similarity||0;
 function repeated(key,value){
  const same=seen[key]===value;
  seen[key]=value;
  return value&&same;
 }
 return ({brand='',text='',visual=[],color='',kind=''})=>{
  const patch={};
  let conflict='';
  const blend=readBlend(text).blend;
  if(repeated('brand',brand)){
   if(!locked.brand)patch.brand=locked.brand=brand;
   else if(locked.brand!==brand)conflict='Also saw '+brand+'. Keeping '+locked.brand+'.';
  }
  const signature=b=>JSON.stringify(Object.entries(b).sort());
  if(repeated('blend',blend&&signature(blend))){
   if(!locked.tag)patch.tag=locked.tag=text;
   else if(signature(readBlend(locked.tag).blend)!==signature(blend))conflict='Different fabric label detected. Keeping the first blend.';
  }
  const score=visual[0]?.similarity||0;
  const candidate=(!brand||score>.64)&&!/\d\s*%/.test(text)&&kind;
  if(repeated('kind',candidate)&&score>best){
   best=score;
   Object.assign(patch,{kind,visual,color:score>.87?visual[0].family:color});
  }
  return {patch,conflict};
 };
}
