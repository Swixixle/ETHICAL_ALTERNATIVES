import React from 'react';
import {sourcedBrand,isAmbiguous,makerFor} from '../utils/companyCheck.js';
export function checkLink(name){return '/pro#q='+encodeURIComponent(name)}
export default function Ownership({name,archive=false}){
 const entry=!isAmbiguous(name)&&sourcedBrand(name);
 const maker=makerFor(name);
 if(!entry&&!archive&&!maker)return null;
 return <aside className="ownership-link">
  {entry&&<><span>{entry.brand} · {entry.group}</span>
   <small>{entry.note} <a target="_blank" rel="noreferrer" href={entry.sources[0].url}>Source ↗</a></small></>}
  {!entry&&maker&&<span>Maker sources · {maker.name}</span>}
  <a href={checkLink(entry?.brand||maker?.name||name)} target="_blank" rel="noreferrer">Check company &amp; connections ↗</a>
 </aside>;
}
