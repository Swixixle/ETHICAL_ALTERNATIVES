import React from 'react';
import {sourcedBrand} from '../utils/companyCheck.js';
export function checkLink(name){return '/pro#q='+encodeURIComponent(name)}
export default function Ownership({name,archive=false}){
 const entry=sourcedBrand(name);
 if(!entry&&!archive)return null;
 return <aside className="ownership-link">
  {entry&&<><span>{entry.brand} · {entry.group}</span>
   <small>{entry.note} <a target="_blank" rel="noreferrer" href={entry.sources[0].url}>Source ↗</a></small></>}
  <a href={checkLink(entry?.brand||name)} target="_blank" rel="noreferrer">Check company &amp; connections ↗</a>
 </aside>;
}
