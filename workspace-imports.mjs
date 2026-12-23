import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { put, get, del } from '@vercel/blob';
import { maxRows } from './workspace-access.mjs';
import { recordWorkspaceChange } from './workspace-controls.mjs';
import { clean, fail } from './workspace-features.mjs';
const hash = s=>createHash('sha256').update(s).digest('hex');
const fileLimit=2*1024*1024;
const sourceDir=()=>resolve(process.env.RELAY_DATA_DIR||join(import.meta.dirname,'work'),'private-sources');
function identityKeys(values,columns){
 const keys=[];
 for(const c of columns){const v=(values[c.id]||'').trim().toLowerCase();if(!v)continue;
  if(c.type==='email')keys.push('email:'+v);
  if(c.type==='phone'){const n=v.replace(/\D/g,'');if(n.length>=7)keys.push('phone:'+n.slice(-10));}
  if(/website|domain|url/i.test(c.name)){try{keys.push('domain:'+new URL(v.startsWith('http')?v:'https://'+v).hostname.replace(/^www\./,''));}catch{}}
 }
 if(!keys.length)keys.push('exact:'+hash(JSON.stringify(columns.map(c=>(values[c.id]||'').trim().toLowerCase()))));return keys;
}
function plan(project,body,newColumns){
 const data=JSON.parse(project.data);
 if(body.schemaVersion!==data.schemaVersion||body.rowsVersion!==(data.rowsVersion||0))fail(409,'The table changed. Refresh the import preview.');
 if(!Array.isArray(body.mapping)||!body.mapping.length||body.mapping.length>20||!Array.isArray(body.rows)||!body.rows.length||body.rows.length>1000)fail(400,'Choose fields and at least one row to import.');
 const tableMode=body.tableMode??'append';
 if(!['append','file'].includes(tableMode))fail(400,'Choose a valid import mode.');
 if(tableMode==='file'&&data.rows.length)fail(409,'Create a table from a file in an empty workspace, or add records to this existing table.');
 const columns=tableMode==='file'?[]:data.columns.map(c=>({...c})),mapping=[],targets=new Set(),names=new Set();
 for(const [i,m]of body.mapping.entries()){
  if(!m||typeof m!=='object'||!Number.isInteger(m.source)||m.source<0||m.source>=50)fail(400,'Choose valid source columns.');
  if(tableMode==='file'&&m.target!=='new')fail(400,'Automatic tables must use the file fields.');
  let c=columns.find(c=>c.id===m.target);
  if(!c&&m.target==='new'&&!newColumns)fail(403,'Only the owner or an admin can add new columns. Match this column to an existing one or leave it out.');
  if(!c){if(m.target!=='new'||typeof m.name!=='string'||!m.name.trim()||m.name.trim().length>60||!['text','email','phone','date','status'].includes(m.type))fail(400,'Choose valid target fields.');c={id:'import-'+i+'-'+hash(m.name).slice(0,12),name:m.name.trim(),type:m.type};if(tableMode==='file'&&names.has(c.name.toLowerCase()))fail(400,'Give each file field a unique name.');names.add(c.name.toLowerCase());columns.push(c);}
  if(targets.has(c.id))fail(400,'Map each destination field once.');targets.add(c.id);mapping.push({source:m.source,column:c});
 }
 if(columns.length>20)fail(400,'A project can have up to 20 columns. Match to an existing column or leave one out.');
 const seen=new Set();for(const r of data.rows)for(const k of identityKeys(r.values,columns))seen.add(k);
 const rows=[],errors=[],duplicates=[];
 for(const [i,r]of body.rows.entries()){
  if(!r||!Array.isArray(r.values)||r.values.length>50||!Number.isInteger(r.sourceRow)||r.sourceRow<1||r.page!==undefined&&(!Number.isInteger(r.page)||r.page<1||r.page>50))fail(400,'Invalid source row.');
  const raw=Object.fromEntries(columns.map(c=>[c.id,c.type==='status'?'New':'']));
  for(const m of mapping){const v=r.values[m.source];if(typeof v!=='string')fail(400,'Import cells must contain text.');raw[m.column.id]=v;}
  let values;try{values=clean(raw,columns);if(!Object.values(values).some(v=>v.trim()))throw new Error('Empty row.');}catch(e){errors.push({row:i+1,message:e.message});continue;}
  const keys=identityKeys(values,columns),duplicate=keys.some(k=>seen.has(k));
  if(duplicate){duplicates.push(i+1);if(body.duplicateMode!=='include')continue;}
  for(const key of keys)seen.add(key);rows.push({values,sourceRow:r.sourceRow,...(r.page&&{page:r.page})});
 }
 if(data.rows.length+rows.length>maxRows)errors.push({row:0,message:`This project has room for ${maxRows-data.rows.length} more leads, and you are adding ${rows.length}.`});
 const fingerprint=hash(JSON.stringify({data,rows:body.rows,mapping:body.mapping,duplicateMode:body.duplicateMode,tableMode,filename:body.filename,digest:body.digest,...(body.pasted===true&&{pasted:true})}));
 return {data,columns,rows,summary:{add:rows.length,duplicates:duplicates.length,duplicateRows:duplicates,errors,newColumns:tableMode==='file'?columns.length:columns.length-data.columns.length,tableMode},fingerprint};
}
function sourceFile(body){
 const source=body.source;
 if(!source||typeof source.filename!=='string'||source.filename.length>180||!source.filename.trim()||typeof source.base64!=='string'||source.base64.length>Math.ceil(fileLimit/3)*4||!['text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/pdf'].includes(source.mime))fail(400,'Choose a CSV, XLSX or text PDF under 2 MB.');
 const bytes=Buffer.from(source.base64,'base64');if(!bytes.length||bytes.length>fileLimit||hash(bytes)!==body.digest)fail(400,'The source file changed. Select it again.');
 if(source.mime==='application/pdf'&&(!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||body.pdfReviewed!==true))fail(400,'Review the extracted PDF rows before importing.');
 if(source.mime.includes('spreadsheetml')&&bytes.subarray(0,2).toString()!=='PK')fail(400,'This is not an XLSX file.');
 return {...source,bytes,digest:hash(bytes)};
}
export async function saveSource(db,request,project,source){
 const existing=await db.get('SELECT * FROM workspace_sources WHERE project_id=? AND digest=?',project.id,source.digest);if(existing)return existing;
 const count=await db.get('SELECT COUNT(*) AS count FROM workspace_sources WHERE project_id=?',project.id);if(Number(count.count)>=30)fail(400,'This workspace has reached its 30 original-file limit.');
 request.savedImportSources ||= new Map();
 let saved=request.savedImportSources.get(source.digest);
 if(!saved){
  const id=randomUUID(),name='workspace-sources/'+project.id+'/'+id;
  let location;
  if(process.env.BLOB_READ_WRITE_TOKEN||process.env.BLOB_STORE_ID){const blob=await put(name,source.bytes,{access:'private',addRandomSuffix:false,contentType:source.mime});location=blob.url;}
  else{await mkdir(sourceDir(),{recursive:true});location=join(sourceDir(),id);await writeFile(location,source.bytes,{mode:0o600});}
  saved={id,location,filename:source.filename.replace(/[\r\n]/g,' '),mime:source.mime,digest:source.digest,size:source.bytes.length};request.savedImportSources.set(source.digest,saved);
 }
 await db.run('INSERT INTO workspace_sources(id,project_id,filename,mime,digest,location,size,created_at) VALUES(?,?,?,?,?,?,?,?)',saved.id,project.id,saved.filename,saved.mime,saved.digest,saved.location,saved.size,Date.now());return saved;
}
export async function cleanupSourceFiles(locations){
 for(const location of locations||[]){try{if(location.startsWith('https://'))await del(location);else if(location.startsWith(sourceDir()+sep))await rm(location,{force:true});}catch(e){console.error('Private source cleanup pending',e.name);}}
}
export async function handleImports(db,request,project,action,target,body,{actor,newColumns}){
 if(action==='sources'&&request.method==='GET'){
  if(!target)return {sources:(await db.all('SELECT id,filename,mime,size,created_at FROM workspace_sources WHERE project_id=? ORDER BY created_at DESC',project.id))};
  const file=await db.get('SELECT * FROM workspace_sources WHERE project_id=? AND id=?',project.id,target);if(!file)fail(404,'Source file not found.');
  let bytes;if(file.location.startsWith('https://')){const data=await get(file.location,{access:'private',useCache:false});if(!data)fail(404,'Source file unavailable.');bytes=Buffer.from(await new Response(data.stream).arrayBuffer());}else bytes=await readFile(file.location);
  return {filename:file.filename,mime:file.mime,base64:bytes.toString('base64')};
 }
 if(action==='imports'&&request.method==='POST'&&['preview','commit'].includes(target)){
  // Pasted rows have no original file to keep.
  const pasted=body.pasted===true;
  if(!pasted&&!/^[a-f0-9]{64}$/.test(body.digest||''))fail(400,'Select the original file again.');
  if(target==='commit'){
   if(!/^[a-f0-9-]{36}$/.test(body.batchId||''))fail(400,'Invalid import batch.');
   const existing=await db.get('SELECT * FROM workspace_imports WHERE id=?',body.batchId);
   if(existing){if(existing.project_id!==project.id)fail(409,'Use a new import batch.');const saved=JSON.parse(existing.summary);if(saved.planHash!==body.previewHash)fail(409,'This batch was already used for another preview.');return {...saved,idempotent:true};}
  }
  const p=plan(project,body,newColumns);if(target==='preview')return {...p.summary,previewHash:p.fingerprint};
  if(body.previewHash!==p.fingerprint)fail(409,'The preview changed. Validate it again before importing.');
  if(p.summary.errors.length)fail(400,'Fix the invalid rows before importing.');if(!p.rows.length)fail(400,'There are no new leads to add.');
  const source=pasted?null:await saveSource(db,request,project,sourceFile(body));
  const rows=p.rows.map(r=>({id:randomUUID(),values:r.values,...(source&&{source:{id:source.id,filename:source.filename,row:r.sourceRow,...(r.page&&{page:r.page})}})}));
  const next={...p.data,columns:p.columns,rows:[...p.data.rows,...rows],rowsVersion:(p.data.rowsVersion||0)+1,schemaVersion:p.data.schemaVersion+(JSON.stringify(p.columns)!==JSON.stringify(p.data.columns)?1:0)};
  await db.run('UPDATE projects SET data=? WHERE id=?',JSON.stringify(next),project.id);
  const summary={added:rows.length,skipped:p.summary.duplicates,planHash:p.fingerprint};
  await db.run('INSERT INTO workspace_imports(id,project_id,summary) VALUES(?,?,?)',body.batchId,project.id,JSON.stringify(summary));
  await recordWorkspaceChange(db,project.id,actor,'leads_added',rows.length+(rows.length===1?' lead':' leads'));return summary;
 }
 fail(405,'This import action is unavailable.');
}
