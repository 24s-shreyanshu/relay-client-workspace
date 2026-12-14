/* WorkManaGVi — From many directions to one flow. Original, deterministic motion artwork. */
const canvas=document.querySelector('#film'),ctx=canvas.getContext('2d',{alpha:false});
const clamp=v=>Math.min(1,Math.max(0,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v);},ease=v=>1-Math.pow(1-clamp(v),3),lerp=(a,b,t)=>a+(b-a)*t;
let seed=241214;function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
const fibers=Array.from({length:39},(_,i)=>({phase:random()*6.28,height:(random()-.5)*200,depth:random(),weight:.7+random()*1.8,warm:i%3!==0,offset:(random()-.5)*10}));
const dust=Array.from({length:90},()=>({x:random(),y:random(),size:random()*1.3+.2,speed:random()*.012+.002,opacity:random()*.18+.02}));
const grain=document.createElement('canvas');grain.width=grain.height=192;const gc=grain.getContext('2d'),pixels=gc.createImageData(192,192);for(let i=0;i<pixels.data.length;i+=4){const v=random()*255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=15;}gc.putImageData(pixels,0,0);
let W=1600,H=900;const vertices=[[-130,-88],[-68,90],[0,-28],[68,90],[130,-88]],lengths=vertices.slice(1).map((p,i)=>Math.hypot(p[0]-vertices[i][0],p[1]-vertices[i][1])),total=lengths.reduce((a,b)=>a+b,0);
function wPoint(p){let remaining=clamp(p)*total;for(let i=0;i<lengths.length;i++){if(remaining<=lengths[i]||i===lengths.length-1){const v=remaining/lengths[i];return {x:lerp(vertices[i][0],vertices[i+1][0],v),y:lerp(vertices[i][1],vertices[i+1][1],v)};}remaining-=lengths[i];}}
function glow(x,y,r,color,alpha){if(alpha<=0)return;ctx.save();ctx.globalAlpha=alpha;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();}
function line(points,style,width,alpha,blur=0){ctx.save();ctx.globalAlpha=clamp(alpha);ctx.strokeStyle=style;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';if(blur)ctx.filter=`blur(${blur}px)`;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.restore();}
function text(text,x,y,size,alpha,color='#eeece7',spacing=0,weight=500){if(alpha<=0)return;ctx.save();ctx.globalAlpha=clamp(alpha);ctx.font=`${weight} ${size}px Brand`;ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.letterSpacing=spacing+'px';ctx.fillText(text,x,y);ctx.restore();}
window.configure=(width,height)=>{W=canvas.width=width;H=canvas.height=height;};
window.renderFrame=t=>{
 const portrait=H>W,unit=Math.min(W/(portrait?880:1500),H/900),cx=W/2,cy=H*(portrait?.37:.38),morph=smooth((t-1.55)/2.1),resolve=ease((t-3.25)/1.15),title=ease((t-4.3)/.9),open=smooth(t/.65);
 ctx.fillStyle='#08090c';ctx.fillRect(0,0,W,H);
 const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(W,H)*.65);bg.addColorStop(0,'#181918');bg.addColorStop(.45,'#0e1012');bg.addColorStop(1,'#08090c');ctx.globalAlpha=open;ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;
 glow(cx-W*.15+Math.sin(t*.4)*60,cy-H*.04,Math.min(W,H)*.6,'#a2773821',open*(1-title*.5));
 glow(cx+W*.18,cy+90*unit,Math.min(W,H)*.42,'#7870b516',open*.9);
 for(const d of dust){const x=((d.x+t*d.speed*.06)%1)*W,y=d.y*H+Math.sin(t*.3+d.x*6.28)*4;ctx.fillStyle=`rgba(222,215,198,${d.opacity*open*(1-resolve*.8)})`;ctx.beginPath();ctx.arc(x,y,d.size*unit,0,6.28);ctx.fill();}
 // A restrained macro view pulls back as independent streams find their common route.
 ctx.save();ctx.translate(cx,cy);const zoom=lerp(1.3,1,resolve);ctx.scale(unit*zoom,unit*zoom);
 const ordered=(index,p)=>{const w=wPoint(p),f=fibers[index],startX=(p-.5)*1500,startY=Math.sin(p*8.2+t*.7+f.phase)*60+Math.sin(p*3.1-t*.42+f.phase)*50+f.height;return {x:lerp(startX,w.x,morph),y:lerp(startY,w.y+f.offset*(1-resolve),morph)};};
 for(let i=0;i<fibers.length;i++){
  const f=fibers[i],alpha=open*(1-resolve)*(.12+f.depth*.42),points=[];for(let n=0;n<=160;n++)points.push(ordered(i,n/160));
  const grad=ctx.createLinearGradient(-600,-130,500,120);grad.addColorStop(0,'#8278a3');grad.addColorStop(.34,f.warm?'#d7aa62':'#929aa3');grad.addColorStop(.58,f.warm?'#fff1d4':'#e6e8e5');grad.addColorStop(1,'#9a6e32');
  line(points,grad,f.weight+4,alpha*.07);line(points,grad,f.weight*.72,alpha);
  const head=(t*.24+f.phase/6.28)%1,trail=[];for(let n=0;n<=24;n++){const p=head-.09+n*.09/24;if(p>=0)trail.push(ordered(i,p));}line(trail,'#fff3d8',f.weight*.8,alpha*.65);
 }
 // Three continuous routes form a single W. Fine highlights give it a machined optical edge.
 if(resolve>0){
  const emblem=[];for(let n=0;n<=200;n++)emblem.push(wPoint(n/200));
  const metal=ctx.createLinearGradient(-130,-90,140,100);metal.addColorStop(0,'#a5947c');metal.addColorStop(.2,'#f7e8ca');metal.addColorStop(.4,'#b98c4f');metal.addColorStop(.58,'#fff4dc');metal.addColorStop(.74,'#d4b386');metal.addColorStop(1,'#a27e53');
  ctx.save();ctx.translate(0,9);line(emblem,'#000',22,resolve*.65,13);ctx.restore();
  line(emblem,'#d2a96d',28,resolve*.06,20);
  line(emblem,'#3c3831',16,resolve);line(emblem,metal,11.5,resolve);
  ctx.save();ctx.translate(-1,-2);line(emblem,'#fff2d3',1.4,resolve*.8);ctx.restore();
  ctx.save();ctx.translate(1,3);line(emblem,'#3e3425',1.4,resolve*.7);ctx.restore();
  const head=clamp((t-3.45)/1.6),tail=[];for(let n=0;n<32;n++){const p=head-.12+n*.12/31;if(p>=0&&p<=1)tail.push(wPoint(p));}line(tail,'#fffaf0',3,resolve*(1-smooth((t-5.3)/.7)),2);
  for(const [i,p]of [vertices[0],vertices[4]].entries()){const a=resolve*smooth((t-3.5-i*.15)/.6);glow(p[0],p[1],18,'#f3cb8b66',a*.8);ctx.fillStyle=`rgba(255,239,207,${a})`;ctx.beginPath();ctx.arc(p[0],p[1],3,0,6.28);ctx.fill();}
 }
 ctx.restore();
 const first=smooth((t-.35)/.5)*(1-smooth((t-1.65)/.5)),second=smooth((t-1.95)/.4)*(1-smooth((t-3.4)/.45));
 const lineY=cy+(portrait?230:210)*unit;
 text('Work, in a thousand directions.',cx,lineY,Math.min(W*.037,24*unit),first*.82,'#b7b3a9');
 text('Bring it into flow.',cx,lineY,Math.min(W*.045,29*unit),second*.9,'#d8d0bf');
 const finalY=cy+(portrait?240:212)*unit;
 let fontSize=(portrait?79:86)*unit;ctx.font=`650 ${fontSize}px Brand`;fontSize*=Math.min(1,W*.84/ctx.measureText('WorkManaGVi').width);
 text('WorkManaGVi',cx,finalY+lerp(16,0,title),fontSize,title,'#f1eee7',-.9*unit,650);
 text('YOUR WORK.  IN FLOW.',cx,finalY+67*unit,Math.min(W*.028,14*unit),smooth((t-4.95)/.75)*.8,'#b5aa97',2.8*unit,450);
 // Grain stays subtle and deterministic, with a film-like texture instead of a flat digital backdrop.
 ctx.save();ctx.globalAlpha=.19;ctx.fillStyle=ctx.createPattern(grain,'repeat');ctx.fillRect(0,0,W,H);ctx.restore();
 if(t<.2){ctx.fillStyle=`rgba(8,9,12,${1-smooth(t/.2)})`;ctx.fillRect(0,0,W,H);}
};
await document.fonts.load('650 86px Brand');window.filmReady=true;window.configure(1600,900);window.renderFrame(5.8);
