import React from 'react';
import {productNotice} from '../utils/productNotice.js';

export default function ProductNotice({brand,text}){
 const notice=productNotice(brand,text);
 if(!notice)return null;
 return <aside className="product-notice">
  <strong>Check the label · {notice.entity}</strong>
  <p>{notice.detail}</p>
  <a href={notice.url} target="_blank" rel="noreferrer">{notice.reference} · photos and instructions ↗</a>
 </aside>;
}
