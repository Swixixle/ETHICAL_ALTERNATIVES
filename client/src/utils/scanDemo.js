// Test scene with rasterized type. Every selection goes through the same reader as a photo.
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
  function word(txt,x,y,size,c,weight=800){
    g.font=weight+' '+size+'px Arial, sans-serif';g.textAlign='center';g.fillStyle=c;g.fillText(txt,x,y);
  }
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
  word('TARGET',1132,722,78,'#b52720');
  // Folded sweatshirt
  shade();path('M70 183L257 85L530 88L755 178L869 521L696 590L663 900L134 890L117 608L28 567Z','#283e49');g.restore();
  path('M65 187L257 85L530 88L755 178L864 528L696 590L663 900L134 890L117 608L28 567Z',grad(40,85,640,850,'#526e76','#284957','#142f3f'));
  path('M247 86Q399 368 544 89Q397 42 247 86','#20343f');
  path('M249 87Q403 341 541 86',null,'#65818b',37);
  path('M249 87Q403 342 541 86',null,'#344e5e',27);
  box(373,126,58,31,3,'#efdfbf');
  path('M75 182L143 319L119 607M745 181L652 338L691 589M129 829L669 838',null,'#75919875',6);
  path('M198 610Q305 576 631 685L666 845L128 832Z','#14324299');
  word('NIKE',393,467,132,'#f6f1e4',900);
  word('SWEATSHIRT',394,548,36,'#d6e3e5');
  // Coffee cup
  shade();path('M559 590H936L897 928Q745 984 607 922Z','#ad8c5b');g.restore();
  path('M562 583H937L896 924Q754 961 605 922Z',grad(563,700,933,700,'#c9b9a2','#fff7ea','#eee7dc','#b2a18b'));
  path('M575 678H926L907 853Q750 867 593 853Z',grad(579,748,928,748,'#10352d','#145540','#0c4334'));
  word('STARBUCKS',750,780,46,'#ffffff',700);
  box(567,542,366,54,21,'#323533');box(549,574,402,43,15,grad(548,574,954,574,'#171b1b','#54524a','#0d1112'));
  path('M568 595H938',null,'#ffffff33',3);
  return canvas;
}
