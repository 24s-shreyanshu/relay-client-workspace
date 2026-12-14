/* An illustrative workflow using only synthetic example content. No account APIs. */
const c=document.querySelector('canvas'),x=c.getContext('2d',{alpha:false}),W=1000,H=820;
const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v);},ease=v=>1-Math.pow(1-clamp(v),3),mix=(a,b,t)=>a+(b-a)*t;
const colors={bg:'#111315',surface:'#1c1f22',line:'#3c4044',ink:'#f0efe9',muted:'#a6acae',gold:'#e4bd79',green:'#9ed4b8',violet:'#aaa0d5'};
function card(px,py,w,h,fill=colors.surface,stroke=colors.line,r=14){x.beginPath();x.roundRect(px,py,w,h,r);x.fillStyle=fill;x.fill();if(stroke){x.lineWidth=1.2;x.strokeStyle=stroke;x.stroke();}}
function text(s,px,py,size=20,color=colors.ink,weight=450,align='left'){x.font=`${weight} ${size}px Brand`;x.fillStyle=color;x.textAlign=align;x.textBaseline='middle';x.fillText(s,px,py);}
function label(s,px,py,color=colors.muted){x.save();x.letterSpacing='2px';text(s,px,py,11,color,550);x.restore();}
function line(points,color=colors.line,width=1.5){x.beginPath();points.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.strokeStyle=color;x.lineWidth=width;x.lineCap='round';x.lineJoin='round';x.stroke();}
function check(px,py,size=14,color=colors.green){line([[px-size*.38,py],[px-size*.08,py+size*.3],[px+size*.45,py-size*.36]],color,2.2);}
function badge(s,px,py,color=colors.gold){x.font='500 15px Brand';const w=x.measureText(s).width+25;card(px,py-16,w,32,color+'12',color+'55',5);text(s,px+12,py,15,color,500);return w;}
function avatar(s,px,py,color=colors.gold){card(px,py,46,46,color+'12',color+'55',10);text(s,px+23,py+24,14,color,650,'center');}
function statusDot(px,py,color=colors.green){x.fillStyle=color;x.beginPath();x.arc(px,py,3,0,Math.PI*2);x.fill();}
function cursor(px,py,alpha=1,click=0){x.save();x.globalAlpha=alpha;if(click){x.beginPath();x.arc(px,py,18+click*22,0,6.28);x.strokeStyle=`rgba(228,189,121,${1-click})`;x.lineWidth=1.5;x.stroke();}x.shadowColor='#0008';x.shadowBlur=8;x.beginPath();x.moveTo(px,py);x.lineTo(px+4,py+29);x.lineTo(px+12,py+21);x.lineTo(px+23,py+19);x.closePath();x.fillStyle='#f7f2e7';x.fill();x.shadowBlur=0;x.strokeStyle='#111';x.lineWidth=1.6;x.stroke();x.restore();}
function connection(a,b,t,color=colors.gold){line([a,b],colors.line,1.6);const p=(t*.55)%1;const px=mix(a[0],b[0],p),py=mix(a[1],b[1],p);x.save();const g=x.createRadialGradient(px,py,0,px,py,18);g.addColorStop(0,color+'65');g.addColorStop(1,'transparent');x.fillStyle=g;x.fillRect(px-18,py-18,36,36);statusDot(px,py,color);x.restore();}
function top(){card(24,24,952,772,'#15181a','#393d40',22);x.save();x.beginPath();x.roundRect(25,25,950,68,[21,21,0,0]);x.fillStyle='#1b1e20';x.fill();x.restore();line([[25,94],[975,94]],'#35393c',1);card(49,44,30,30,'#111315','#6e6049',8);line([[55,52],[59,66],[64,56],[69,66],[74,52]],colors.gold,2);text('WorkManaGVi',91,60,19,colors.ink,650);statusDot(810,60,colors.gold);label('PRODUCT TOUR',824,60);}
function header(stage){const names=['Bring work together.','Share with control.','Make every change count.','Keep the next step clear.'];label('WEBSITE LAUNCH / EXAMPLE PROJECT',70,134);text(names[stage],70,188,42,colors.ink,650);}
function importScene(t){
 const arrive=ease((t-.1)/.7),scan=clamp((t-.6)/1.45);
 x.save();x.translate(mix(-50,0,arrive),0);x.globalAlpha=arrive;
 card(70,262,270,282,'#1c2022','#59503f',16);card(94,287,52,58,'#29271f','#665438',7);line([[105,302],[132,302],[132,332],[105,332],[105,302]],colors.gold,1.5);line([[110,312],[127,312]],colors.gold);line([[110,320],[127,320]],colors.gold);text('Launch leads.csv',94,378,20,colors.ink,600);text('Ready to organize',94,411,16,colors.muted);badge('CSV · XLSX · PDF',94,458);x.restore();
 connection([341,400],[404,400],t);
 card(405,262,525,320,'#1b1e20',colors.line,14);text('Client records',431,294,23,colors.ink,600);badge('Import preview',769,294,colors.violet);line([[406,326],[929,326]],colors.line,1);label('BUSINESS',431,349);label('STATUS',785,349);
 const names=['Northstar Studio','Harbor & Co.','Fieldwork Design'];for(let i=0;i<3;i++){const a=ease((scan-i*.24)/.38);x.save();x.globalAlpha=a;x.translate(0,(1-a)*18);line([[427,375+i*62],[906,375+i*62]],'#303638',1);avatar(names[i].split(' ').map(s=>s[0]).slice(0,2).join(''),431,386+i*62,colors.violet);text(names[i],492,408+i*62,18,colors.ink,500);badge('New',788,408+i*62,colors.muted);x.restore();}
 const done=smooth((t-2)/.45);x.save();x.globalAlpha=done;card(405,608,525,68,'#18231f','#385649',10);check(435,642,18);text('3 records added. Duplicates checked.',460,642,18,colors.green,500);x.restore();
}
function controlScene(t){
 avatar('DV',72,260);text('Developer',132,274,20,colors.ink,600);text('Workspace owner',132,301,15,colors.muted);avatar('MD',714,260,colors.violet);text('Mediator',774,274,20,colors.ink,600);text('Assigned collaborator',774,301,15,colors.muted);
 connection([262,282],[683,282],t,colors.violet);
 card(70,350,860,308,'#1b1e20',colors.line,14);text('Choose who can change what.',98,391,25,colors.ink,600);badge('Control',811,389,colors.violet);
 const rows=[['Business name','View only',false],['Status','Can edit',true],['Internal notes','Hidden',false]];
 rows.forEach(([a,b,edit],i)=>{line([[96,423+i*67],[905,423+i*67]],'#303638',1);text(a,101,456+i*67,20,colors.ink,500);const ready=t> .65+i*.28;
 if(edit){const p=ease((t-.9)/.4);card(719,507,47,27,p>.5?'#897342':'#303536',p>.5?'#b2945f':'#4a5053',14);x.fillStyle=p>.5?'#fff0cb':'#b5bcbd';x.beginPath();x.arc(mix(733,752,p),520,9,0,6.28);x.fill();}
 badge(ready?b:'Assign access',790,456+i*67,edit&&ready?colors.gold:colors.muted);
 });
 const p=ease(t/1.1);cursor(mix(540,747,p),mix(605,520,p),1-smooth((t-2.1)/.45),t>1.05&&t<1.5?(t-1.05)/.45:0);
}
function reviewScene(t){
 const approved=smooth((t-1.7)/.42);card(70,261,860,373,'#1b1e20',colors.line,14);avatar('MD',98,286,colors.violet);text('Suggested status change',160,301,24,colors.ink,600);text('Northstar Studio',160,331,16,colors.muted);badge(approved>.5?'Approved':'Needs approval',753,310,approved>.5?colors.green:colors.gold);
 card(98,370,355,100,'#202124','#414345',8);label('BEFORE',119,393);text('New',119,434,25,colors.muted,500);text('→',488,421,32,colors.gold,450,'center');card(524,370,378,100,'#202720','#415747',8);label('AFTER',545,393,colors.green);text('In progress',545,434,25,colors.green,550);
 text('“Client confirmed the project brief.”',99,511,21,colors.ink,450);text('Reason attached · submitted by mediator',99,545,15,colors.muted);
 card(694,565,208,44,approved>.5?'#2b4034':'#d4ad69',approved>.5?'#517460':'#d4ad69',7);text(approved>.5?'Change approved':'Approve change',798,588,17,approved>.5?colors.green:'#221c13',650,'center');
 const pos=ease(t/1.5);cursor(mix(601,797,pos),mix(678,586,pos),1-smooth((t-2.4)/.35),t>1.6&&t<2.05?(t-1.6)/.45:0);
 x.save();x.globalAlpha=approved;check(105,676,16);text('The developer stays in control.',131,676,18,colors.green,500);x.restore();
}
function followScene(t){
 const move=ease((t-.25)/1.2);const columns=[['New',move<.8?'01':'00'],['Contacted',move<.8?'00':'01'],['Qualified','00']];columns.forEach(([s,n],i)=>{const px=70+i*294;card(px,261,272,215,'#191c1e','#343a3d',12);label(s.toUpperCase(),px+18,292);text(n,px+240,292,15,colors.muted,450,'right');});
 const px=mix(84,378,move),py=334-Math.sin(move*Math.PI)*20;card(px,py,244,112,'#25272a','#9c8053',9);avatar('NS',px+15,py+17);text('Northstar Studio',px+15,py+88,18,colors.ink,550);
 const a=ease((t-1.2)/.6);x.save();x.globalAlpha=a;x.translate(0,(1-a)*18);card(70,510,860,157,'#1b1e20','#494d42',14);label('NEXT ACTION',94,541,colors.gold);text('Follow up on the proposal',94,581,27,colors.ink,600);avatar('MD',801,546,colors.violet);text('Assigned to mediator · Due tomorrow',94,625,17,colors.muted,450);check(878,581,19);x.restore();
}
window.renderFrame=t=>{
 t=Math.max(0,Math.min(11.999,t));const stage=Math.floor(t/3),local=t-stage*3;
 x.fillStyle=colors.bg;x.fillRect(0,0,W,H);
 const glow=x.createRadialGradient(640,320,0,640,320,650);glow.addColorStop(0,'#e4bd7908');glow.addColorStop(1,'transparent');x.fillStyle=glow;x.fillRect(0,0,W,H);
 top();const alpha=smooth(local/.27)*(1-smooth((local-2.78)/.22));x.save();x.globalAlpha=alpha;x.translate(0,(1-ease(local/.45))*14);header(stage);[importScene,controlScene,reviewScene,followScene][stage](local);x.restore();
 line([[70,713],[930,713]],colors.line,1);const chapters=['IMPORT','CONTROL','REVIEW','FOLLOW UP'];chapters.forEach((s,i)=>{const px=70+i*218;label('0'+(i+1)+' / '+s,px,745,i===stage?colors.gold:colors.muted);card(px,766,185,3,'#34383b',null,1);if(i===stage)card(px,766,Math.max(1,185*local/3),3,colors.gold,null,1);});
};
await document.fonts.load('650 42px Brand');window.filmReady=true;window.renderFrame(.9);
