import {ListingEvidence} from './Catalog.jsx';
import React from 'react';
import {checkLink} from './Ownership.jsx';

const outside={target:'_blank',rel:'noopener noreferrer'};
export default function ProductLead({lead,brand}){
 if(!lead)return null;
 const {item,product:p,example}=lead;
 return <section className="swap-lead">
  <small>{example?'Category example':'One option to compare'} · {item}</small>
  <strong><a href={p.offer_url||p.product} {...outside}>{p.maker} · {p.name} ↗</a></strong>
  <p>{p.detail}</p>
  <div><a href={p.proof} {...outside}>Maker disclosure ↗</a>
    {p.source&&<a href={p.source[1]} {...outside}>{p.source[0]} ↗</a>}
    <a data-local href={checkLink(brand?[brand,p.maker].join('\n'):p.maker)} {...outside}>{brand?'Compare companies':'Check this maker'} ↗</a>
  </div>
  <ListingEvidence product={p}/>
 </section>;
}
