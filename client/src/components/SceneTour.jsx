import React,{useMemo} from 'react';
import {getCrop} from '../utils/scanVision.js';
import {productArea} from '../utils/sceneResults.js';
import './SceneTour.css';

function SceneRow({row,index,source,pick,highlight}){
  const {hit,ai}=row;
  const b=hit.box;
  const thumb=useMemo(()=>{
    if(!source?.naturalWidth)return;
    try{
      const area=productArea(b,source.naturalWidth/source.naturalHeight,.36);
      return getCrop(source,area,132).toDataURL('image/jpeg',.9);
    }catch{return}
  },[source,b.x,b.y,b.w,b.h]);
  const local=hit.method==='print'?'Text':hit.method==='logo'?'Logo':'';
  const label=local?(ai?local+' + AI':local):'AI';
  return <button type="button" className="scene-hit tour-item" onClick={()=>pick(row)}
      onPointerEnter={()=>highlight(index)} onPointerLeave={()=>highlight(-1)}
      onFocus={()=>highlight(index)} onBlur={()=>highlight(-1)}>
    <span className="tour-number">{index+1}</span>
    {thumb&&<img alt="" src={thumb}/>}
    <span className="tour-title"><b>{hit.name}</b>
      <small>{ai?.item||ai?.evidence||hit.reason}</small>
    </span>
    <span className={'tour-method'+(ai&&local?' agreed':'')}>{label}</span>
    <svg aria-hidden="true" width="15" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m5 3 5 5-5 5"/></svg>
  </button>;
}

export default function SceneTour({rows,source,pick,highlight,inventory,status,children}){
  const agree=rows.filter(r=>r.ai&&r.hit.method!=='ai').length;
  return <section className="scene-tour" aria-label="Matches in this photo">
    <div className="tour-head">
      <div className="lens-kicker">In this photo</div>
      <span>{inventory?'On device + AI':'On device'}</span>
    </div>
    <h2>{rows.length?rows.length+(rows.length===1?' possible match':' possible matches'):status?'Looking for brands…':'Look a little closer'}</h2>
    <p className="lens-note" role="status">{inventory?
      !inventory.others?.length?'AI found no clear brands. Review any local suggestions below.':
      agree?'Both checks suggest the same brand on '+agree+(agree===1?' item.':' items.')+' Verify before confirming.':
      'AI suggestions are shown separately. Review each item before confirming.':
      rows.length?'Choose a mark to inspect it and check the company.':status||'Tap a logo, read a tag or try AI on the full photo.'}</p>
    <div className="tour-rows">
      {rows.map((row,i)=><SceneRow key={row.hit.brandKey+':'+i} row={row} index={i} source={source}
        pick={pick} highlight={highlight}/>)}
    </div>
    {children}
  </section>;
}
