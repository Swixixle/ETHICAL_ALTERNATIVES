// No type, hidden regions or answer key. The scanner sees only these pixels.
export function sampleScene(){
  const canvas=document.createElement('canvas');
  canvas.width=1500;canvas.height=1000;
  const g=canvas.getContext('2d');
  function path(s,c,stroke,n=2){
    const p=new Path2D(s);
    if(c){g.fillStyle=c;g.fill(p)}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=n;g.stroke(p)}
  }
  function ellipse(x,y,rx,ry,c){
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();
  }
  function grad(x,y,a,b,...colors){
    const v=g.createLinearGradient(x,y,a,b);
    colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c));return v;
  }
  function box(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
  function shade(){g.save();g.shadowColor='#120d0988';g.shadowBlur=34;g.shadowOffsetX=22;g.shadowOffsetY=32}
  box(0,0,1500,1000,0,grad(0,0,1200,1000,'#eee4d3','#d7c7ad','#ac977c'));
  path('M0 0H900L0 670Z','#fff9dc47');
  path('M1500 500L950 1000H1500Z','#866c5425');
  // Canvas tote
  path('M844 358 Q858 84 991 87 Q1132 60 1142 349',null,'#b99e7a',40);
  path('M981 370 Q990 53 1145 54 Q1302 48 1322 358',null,'#efe2cb',45);
  path('M981 370 Q990 53 1145 54 Q1302 48 1322 358',null,'#c8ac89',3);
  shade();path('M758 278 L1398 240 L1432 893 L781 945Z','#a78965');g.restore();
  path('M815 276L1398 240L1432 893L852 931Z',grad(820,560,1410,520,'#d7c5ab','#fff6e6','#f6ead6','#e8d4b8'));
  path('M815 324L1398 289 M855 900L1426 865',null,'#c6b293',3);
  for(const [r,c] of [[107,'#c52b25'],[74,'#fcf4e2'],[41,'#c52b25']])ellipse(1128,500,r,r,c);
  path('M950 270L951 333M1200 254L1204 313',null,'#ba9c75',8);
  // Folded sweatshirt
  shade();path('M70 183L257 85L530 88L755 178L869 521L696 590L663 900L134 890L117 608L28 567Z','#283e49');g.restore();
  path('M65 187L257 85L530 88L755 178L864 528L696 590L663 900L134 890L117 608L28 567Z',grad(40,85,640,850,'#526e76','#284957','#142f3f'));
  path('M247 86Q399 368 544 89Q397 42 247 86','#20343f');
  path('M249 87Q403 341 541 86',null,'#65818b',37);
  path('M249 87Q403 342 541 86',null,'#344e5e',27);
  box(373,126,58,31,3,'#efdfbf');
  path('M75 182L143 319L119 607M745 181L652 338L691 589M129 829L669 838',null,'#75919875',6);
  path('M198 610Q305 576 631 685L666 845L128 832Z','#14324299');
  // Embroidered mark on the folded front.
  path('M289 362C262 416 293 450 352 435L558 382L323 468C234 499 188 461 289 362Z','#fffaf0');
  // Back of an aluminum tablet, with camera, kickstand seam and four panes.
  shade();box(503,621,555,335,19,'#0f141d');g.restore();
  box(503,616,555,331,19,grad(530,620,900,935,'#e5e8e9','#adb9c1','#eff2f5','#b1bbc2'));
  box(510,623,541,315,13,grad(538,621,964,960,'#cdd6db','#f8f8f5','#c5cfd4'));
  ellipse(780,643,9,9,'#212833');ellipse(782,641,3,3,'#607287');
  path('M506 864H1055',null,'#717e89',2);
  for(const [i,color] of ['#f25022','#7fba00','#00a4ef','#ffb900'].entries())
    box(707+76*(i%2),688+76*Math.floor(i/2),70,70,0,color);
  // Subtle cloth weave, edge stitching and grain.
  g.setLineDash([7,5]);
  path('M88 185L159 320L135 610M739 187L636 337L673 575M141 817L469 823M837 345L865 902M1381 288L1408 852L1088 878',null,'#fff3cd55',3);
  g.setLineDash([]);
  const frame=g.getImageData(0,0,1500,1000);
  let seed=317;
  for(let i=0;i<frame.data.length;i+=4){
    seed=Math.imul(1664525,seed)+1013904223|0;
    const noise=((seed>>>24)-128)*.075;
    for(let k=i;k<i+3;k++)frame.data[k]+=noise;
  }
  g.putImageData(frame,0,0);
  return canvas;
}
