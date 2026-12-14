/* Large-type, illustrative feature previews. Uses synthetic examples, never account data. */
import { mkdir, writeFile } from 'node:fs/promises';
const sizes = { clients:[268,168], control:[216,256], reviews:[248,184], followups:[232,232], imports:[224,280] };
const titles = { clients:'Client records', control:'Who can edit?', reviews:'Review an edit', followups:'Today’s follow-ups', imports:'Import your leads' };
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
await mkdir('public/features',{recursive:true});
for (const theme of ['day','dark']) {
 const dark=theme==='dark';
 const p=dark?{bg:'#191b1e',panel:'#23272c',ink:'#f4f4f6',muted:'#b9bdc6',line:'#42464e',accent:'#edbb59',buttonInk:'#211c12',green:'#a8dcbc',greenBg:'#20352a',warn:'#efc278',warnBg:'#352b1d'}:{bg:'#f6f7f9',panel:'#ffffff',ink:'#202327',muted:'#59626e',line:'#d4d8df',accent:'#5d50b8',buttonInk:'#ffffff',green:'#256747',greenBg:'#e5f2e9',warn:'#845a18',warnBg:'#fff1d8'};
 const text=(x,y,value,size=17,color=p.ink,weight=500)=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}">${escape(value)}</text>`;
 const box=(x,y,w,h,fill=p.panel,stroke=p.line,r=7)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
 const line=(x,y,x2,y2)=>`<path d="M${x} ${y}H${x2}" stroke="${p.line}"/>`;
 const check=(x,y,enabled=true)=>box(x,y,20,20,enabled?p.accent:p.panel,enabled?p.accent:p.line,4)+(enabled?`<path d="m${x+4} ${y+10} 4 4 8-9" fill="none" stroke="${p.buttonInk}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`:'');
 const button=(x,y,w,h,label)=>box(x,y,w,h,p.accent,p.accent)+text(x+12,y+h/2+6,label,17,p.buttonInk,600);
 const views={
  clients:()=>text(16,30,titles.clients,20,p.ink,700)+line(16,43,252)+text(16,65,'CLIENT',14,p.muted,600)+text(155,65,'STATUS',14,p.muted,600)+text(16,99,'Northstar',17)+box(149,78,104,29,p.greenBg,p.greenBg)+text(158,98,'In progress',16,p.green,600)+line(16,117,252)+text(16,145,'Harbor',17)+text(158,145,'New',17),
  control:()=>text(16,31,titles.control,20,p.ink,700)+text(16,57,'Mediator access',16,p.muted)+line(16,72,200)+check(16,88,false)+text(47,104,'Client name',17)+check(16,126)+text(47,142,'Status',17)+check(16,164)+text(47,180,'Follow-up date',17)+box(16,207,184,34,p.greenBg,p.greenBg)+text(27,229,'Approval required',17,p.green,600),
  reviews:()=>text(16,31,titles.reviews,20,p.ink,700)+text(16,58,'Suggested status',16,p.muted)+box(16,72,88,43)+text(28,99,'New',17)+text(112,100,'→',22,p.muted)+box(142,72,90,43,p.greenBg,p.greenBg)+text(149,99,'In progress',16,p.green,600)+button(16,135,216,34,'Approve change'),
  followups:()=>text(16,31,titles.followups,20,p.ink,700)+box(16,47,109,28,p.warnBg,p.warnBg)+text(27,67,'Due today',16,p.warn,600)+box(16,91,200,75)+text(28,117,'Northstar Studio',17,p.ink,600)+text(28,145,'Send proposal',17,p.muted)+button(16,185,200,33,'Mark complete'),
  imports:()=>text(16,31,titles.imports,20,p.ink,700)+text(16,58,'CSV · Excel · PDF',16,p.muted)+box(16,79,192,68)+text(28,104,'Business → Name',17)+line(28,114,195)+text(28,137,'Email → Email',17)+box(16,163,192,34,p.greenBg,p.greenBg)+text(28,186,'3 records ready',17,p.green,600)+text(16,220,'1 duplicate found',17,p.warn)+button(16,239,192,28,'Import records'),
 };
 for(const[id,[width,height]] of Object.entries(sizes)) {
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc"><title id="title">${escape(titles[id])}</title><desc id="desc">Illustrative WorkManaGVi feature preview with synthetic sample data.</desc><g font-family="Arial, Helvetica, sans-serif"><rect width="${width}" height="${height}" fill="${p.bg}"/>${views[id]()}</g></svg>`;
  await writeFile(`public/features/${id}-${theme}.svg`,svg);
 }
}
console.log('Rendered ten large-type SVG feature previews.');
