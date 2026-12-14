import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { projectForAccount, editAccessForAccount, reviewAccess, viewAccess, person } from './workspace-access.mjs';
import { recordWorkspaceChange } from './workspace-controls.mjs';
import { handleImports } from './workspace-imports.mjs';
export const stages = ['New','Assigned','Contacted','Qualified','Proposal sent','Won','Lost'];
const hash = s => createHash('sha256').update(s).digest('hex');
export function fail(status, message, code) { throw Object.assign(new Error(message),{status,code}); }
export function clean(values, columns) {
  if (!values || typeof values !== 'object' || Array.isArray(values) || Object.keys(values).some(id=>!columns.some(c=>c.id===id))) fail(400,'Choose fields from this table.');
  return Object.fromEntries(Object.entries(values).map(([id,value])=>{
    const c=columns.find(c=>c.id===id);
    if (typeof value !== 'string' || value.trim().length>500) fail(400,'Keep each field under 500 characters.');
    value=value.trim();
    if(value && c.type==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail(400,`Enter a valid email for ${c.name}.`);
    if(value && c.type==='status' && !['New','In progress','Awaiting review','Completed'].includes(value)) fail(400,'Choose a valid status.');
    if(value && c.type==='date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value+'T00:00:00Z')) || new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)) fail(400,'Enter a valid date.');
    return [id,value];
  }));
}
function explanation(body) {
  const reason=typeof body.reason==='string'?body.reason.trim():'';
  const evidence=typeof body.evidence==='string'?body.evidence.trim():'';
  if(!reason || reason.length>1000) fail(400,'Add a reason, up to 1,000 characters.');
  if(evidence){try{const u=new URL(evidence);if(!['https:','http:'].includes(u.protocol)||evidence.length>1500)throw 0;}catch{fail(400,'Use an HTTP or HTTPS evidence link.');}}
  return {reason,evidence};
}
export async function revision(db,project,actor,rowId,changes,data) {
  if(!changes.length)return;
  await db.run('INSERT INTO record_revisions(id,project_id,actor,payload,created_at) VALUES(?,?,?,?,?)',randomUUID(),project.id,actor,JSON.stringify({rowId,changes,schemaVersion:data.schemaVersion,label:data.rows.find(r=>r.id===rowId)?.values[data.columns[0].id]||'Client record'}),Date.now());
  await db.run('DELETE FROM record_revisions WHERE project_id=? AND id NOT IN (SELECT id FROM record_revisions WHERE project_id=? ORDER BY created_at DESC,id DESC LIMIT 500)',project.id,project.id);
}
export async function propose(db,project,actor,body,payload) {
  const notes=explanation(body);
  const open=await db.get("SELECT COUNT(*) AS count FROM change_requests WHERE project_id=? AND state IN ('pending','clarification')",project.id);
  if(Number(open.count)>=500)fail(400,'Review existing suggestions before adding more.');
  const id=randomUUID();await db.run('INSERT INTO change_requests(id,project_id,actor,payload,state,revision,created_at) VALUES(?,?,?,?,?,?,?)',id,project.id,actor,JSON.stringify({...payload,...notes}), 'pending',randomUUID(),Date.now());
  return {id,state:'pending'};
}
export async function validateRecordAccess(db,project,actor,row,changes){
 const access=await editAccessForAccount(db,project,actor);
 if(!access.canEdit)fail(403,'This workspace is view-only. Ask the developer to allow editing.','edit_permission_required');
 if(access.editableRowIds!==null&&!access.editableRowIds.includes(row.id)||changes.some(c=>!access.editableColumnIds.includes(c.id)))fail(403,'You cannot edit these rows or fields. Ask the developer to update Control.','edit_scope_required');
 return access;
}
async function currentWorkflow(db,projectId,rowId){const row=await db.get('SELECT payload FROM lead_workflows WHERE project_id=? AND row_id=?',projectId,rowId);return row?JSON.parse(row.payload):{stage:'New',assignee:'',due:'',nextAction:'',complete:false,version:0};}
async function workflowAccess(db,project,owner,rowId,current){
 if(project.owner===owner)return;
 const view=await viewAccess(db,project,owner), access=await editAccessForAccount(db,project,owner);
 if(!view.rowIds.includes(rowId)||!access.canManagePipeline||!access.canEdit||access.editableRowIds!==null&&!access.editableRowIds.includes(rowId)||current.assignee!==owner)fail(403,'Only an assigned mediator with pipeline access can update this lead.');
}
async function saveWorkflow(db,project,actor,rowId,next,current){
 await db.run('INSERT INTO lead_workflows(project_id,row_id,payload) VALUES(?,?,?) ON CONFLICT(project_id,row_id) DO UPDATE SET payload=excluded.payload',project.id,rowId,JSON.stringify({...next,version:current.version+1}));
 await recordWorkspaceChange(db,project.id,actor,'pipeline_updated','Lead follow-up',[{field:'Stage',before:current.stage,after:next.stage}]);
}
export async function handleInvites(db,request,path,body,auth){
 const match=path.match(/^\/api\/account\/invitations\/([a-f0-9]{64})(?:\/(accept))?$/);if(!match)return null;
 const owner=await auth.googleAccount(db,request), invite=await db.get('SELECT * FROM workspace_invitations WHERE token_hash=?',hash(match[1]));
 const email=(await person(db,owner)).email.toLowerCase();
 if(!invite||Number(invite.expires)<=Date.now()||invite.state==='revoked'||email!==invite.email)fail(404,'This invitation is unavailable, expired, or addressed to another Google account.');
 const project=await db.get('SELECT * FROM projects WHERE id=?',invite.project_id);if(!project)fail(404,'Workspace not found.');
 if(!match[2]&&request.method==='GET')return auth.result({name:JSON.parse(project.data).name,expires:Number(invite.expires),state:invite.state,initialView:invite.initial_view});
 if(match[2]&&request.method==='POST'){
  if(invite.state==='accepted'){
   if(invite.accepted_by!==owner||!await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?',owner,project.id))fail(404,'This invitation has already been used.');
   return auth.result({id:project.id});
  }
  if(project.owner!==owner){
   const existing=await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?',owner,project.id);
   await db.run('DELETE FROM project_member_blocks WHERE owner=? AND project_id=?',owner,project.id);
   await db.run('INSERT INTO project_members(owner,project_id,joined_at) VALUES(?,?,?) ON CONFLICT(owner,project_id) DO NOTHING',owner,project.id,Date.now());
   if(!existing){
    const data=JSON.parse(project.data), view={columnIds:invite.initial_view==='all'?data.columns.map(c=>c.id):[],rowMode:invite.initial_view==='all'?'all':'selected',rowIds:[]};
    await db.run('INSERT INTO project_view_controls(owner,project_id,settings) VALUES(?,?,?) ON CONFLICT(owner,project_id) DO NOTHING',owner,project.id,JSON.stringify(view));
   }
  }
  await db.run("UPDATE workspace_invitations SET state='accepted',accepted_by=? WHERE id=?",owner,invite.id);
  return auth.result({id:project.id});
 }
 fail(405,'This action is unavailable.');
}
export async function handleFeatures(db,request,path,body,auth){
 const m=path.match(/^\/api\/workspaces\/([a-f0-9-]+)\/(reviews|history|pipeline|invitations|members|settings|imports|sources)(?:\/([a-f0-9-]+|preview|commit))?$/);if(!m)return null;
 const [,id,action,target]=m,owner=await auth.googleAccount(db,request),project=await db.get('SELECT * FROM projects WHERE id=?',id);
 if(!project||project.owner!==owner&&!await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?',owner,id))fail(404,'Workspace not found.');
 const isOwner=project.owner===owner,method=request.method,data=JSON.parse(project.data),view=await viewAccess(db,project,owner);
 const requireOwner=()=>{if(!isOwner)fail(403,'Only the developer can manage this workspace.');};
 if(action==='imports'||action==='sources'){requireOwner();return auth.result(await handleImports(db,request,project,action,target,body));}
 if(action==='settings'){
  requireOwner();const settings=await db.get('SELECT shared_join FROM workspace_settings WHERE project_id=?',id);
  if(method==='GET')return auth.result({sharedJoin:settings?.shared_join!==0});
  if(method==='PUT'&&typeof body.sharedJoin==='boolean'){
   await db.run('INSERT INTO workspace_settings(project_id,shared_join) VALUES(?,?) ON CONFLICT(project_id) DO UPDATE SET shared_join=excluded.shared_join',id,body.sharedJoin?1:0);return auth.result({sharedJoin:body.sharedJoin});
  }
 }
 if(action==='invitations'){
  requireOwner();
  if(method==='GET'&&!target)return auth.result({invitations:await db.all('SELECT id,email,expires,state,initial_view,created_at FROM workspace_invitations WHERE project_id=? ORDER BY created_at DESC LIMIT 100',id)});
  if(method==='POST'&&!target){
   const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||![1,3,7].includes(body.days)||!['none','all'].includes(body.initialView))fail(400,'Enter an email, expiry and initial viewing scope.');
   const pending=await db.get("SELECT COUNT(*) AS count FROM workspace_invitations WHERE project_id=? AND state='pending' AND expires>?",id,Date.now());if(Number(pending.count)>=100)fail(400,'Revoke older invitations first.');
   const token=randomBytes(32).toString('hex'),inviteId=randomUUID(),expires=Date.now()+body.days*86400000;
   await db.run('INSERT INTO workspace_invitations(id,project_id,token_hash,email,expires,state,initial_view,created_at) VALUES(?,?,?,?,?,?,?,?)',inviteId,id,hash(token),email,expires,'pending',body.initialView,Date.now());
   return auth.result({id:inviteId,token,expires},201);
  }
  if(method==='DELETE'&&target){await db.run("UPDATE workspace_invitations SET state='revoked' WHERE id=? AND project_id=?",target,id);return auth.result({});}
 }
 if(action==='members'&&target&&method==='DELETE'){
  requireOwner();if(target===owner)fail(400,'You cannot revoke yourself.');
  if(!await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?',target,id))fail(404,'This member is no longer in the workspace.');
  await db.run('INSERT INTO project_member_blocks(owner,project_id) VALUES(?,?) ON CONFLICT(owner,project_id) DO NOTHING',target,id);
  await db.run('DELETE FROM project_members WHERE owner=? AND project_id=?',target,id);
  await db.run("UPDATE workspace_invitations SET state='revoked' WHERE project_id=? AND accepted_by=?",id,target);
  await db.run('DELETE FROM workspace_presence WHERE project_id=? AND token IN (SELECT token FROM developer_sessions WHERE owner=?)',id,target);
  await recordWorkspaceChange(db,id,owner,'member_revoked',(await person(db,target)).name);return auth.result({});
 }
 if(action==='pipeline'){
  const people=[{id:project.owner,...await person(db,project.owner)}];
  const members=await db.all('SELECT owner FROM project_members WHERE project_id=?',id);
  for(const member of members)if(member.owner!==project.owner)people.push({id:member.owner,...await person(db,member.owner)});
  if(method==='GET'&&!target){
   const rows=[];for(const r of data.rows.filter(r=>view.rowIds.includes(r.id))){const workflow=await currentWorkflow(db,id,r.id);rows.push({rowId:r.id,label:r.values[data.columns.find(c=>view.columnIds.includes(c.id))?.id]||'Client record',...workflow});}
   return auth.result({stages,rows,people:isOwner?people:people.filter(p=>p.id===owner),me:owner,isOwner,canManage:(await reviewAccess(db,project,owner)).pipeline});
  }
  if(method==='PUT'&&target){
   if(!data.rows.some(r=>r.id===target))fail(404,'Lead not found.');
   const current=await currentWorkflow(db,id,target);await workflowAccess(db,project,owner,target,current);
   if(body.version!==current.version)fail(409,'This follow-up changed. Refresh and try again.');
   const next={stage:body.stage,assignee:body.assignee,due:body.due,nextAction:typeof body.nextAction==='string'?body.nextAction.trim():'',complete:body.complete};
   if(!stages.includes(next.stage)||typeof next.complete!=='boolean'||next.nextAction.length>500||typeof next.due!=='string'||next.due&&(!/^\d{4}-\d{2}-\d{2}$/.test(next.due)||!Number.isFinite(Date.parse(next.due+'T00:00:00Z'))||new Date(next.due+'T00:00:00Z').toISOString().slice(0,10)!==next.due)||typeof next.assignee!=='string'||next.assignee&&!people.some(p=>p.id===next.assignee))fail(400,'Enter a valid stage, assignee, due date and next action.');
   if(!isOwner&&next.assignee!==current.assignee)fail(403,'Only the developer can reassign leads.');
   const review=await reviewAccess(db,project,owner);
   if(!isOwner&&(review.mode==='all'||['Won','Lost'].includes(next.stage)||body.suggest===true))return auth.result(await propose(db,project,owner,body,{kind:'pipeline',rowId:target,baseVersion:current.version,before:current,after:next}),202);
   await saveWorkflow(db,project,owner,target,next,current);return auth.result({saved:true});
  }
 }
 if(action==='reviews'){
  if(method==='GET'&&!target){
   const rows=isOwner?await db.all('SELECT * FROM change_requests WHERE project_id=? ORDER BY created_at DESC,id DESC LIMIT 500',id):await db.all('SELECT * FROM change_requests WHERE project_id=? AND actor=? ORDER BY created_at DESC,id DESC LIMIT 500',id,owner);
   const reviews=[];for(const r of rows){const p=JSON.parse(r.payload);if(!isOwner&&(!view.rowIds.includes(p.rowId)||p.kind==='record'&&p.changes.some(c=>!view.columnIds.includes(c.id))))continue;if(!isOwner)p.label=data.rows.find(row=>row.id===p.rowId)?.values[data.columns.find(c=>view.columnIds.includes(c.id))?.id]||'Client record';reviews.push({id:r.id,actor:(await person(db,r.actor)).name,state:r.state,revision:r.revision,createdAt:Number(r.created_at),...p});}
   return auth.result({reviews,isOwner});
  }
  if(method==='PATCH'&&target){
   const row=await db.get('SELECT * FROM change_requests WHERE id=? AND project_id=?',target,id);if(!row)fail(404,'Suggestion not found.');
   const p=JSON.parse(row.payload);if(body.revision!==row.revision)fail(409,'This suggestion changed. Refresh first.');
   if(body.action==='resubmit'){
    if(row.actor!==owner||row.state!=='clarification')fail(403,'Only the author can reply to a clarification request.');
    if(!view.rowIds.includes(p.rowId)||p.kind==='record'&&p.changes.some(c=>!view.columnIds.includes(c.id)))fail(403,'Your viewing access changed.');
    const notes=explanation(body);await db.run("UPDATE change_requests SET payload=?,state='pending',revision=? WHERE id=?",JSON.stringify({...p,...notes}),randomUUID(),target);return auth.result({});
   }
   requireOwner();if(row.state!=='pending')fail(409,'This suggestion is no longer pending.');
   if(!['approve','reject','clarify'].includes(body.action))fail(400,'Choose a review decision.');
   const note=typeof body.note==='string'?body.note.trim():'';if(note.length>1000||body.action!=='approve'&&!note)fail(400,'Add a short review note.');
   if(body.action==='approve'){
    if(!await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?',row.actor,id))fail(409,'The author is no longer a workspace member.');
    if(p.kind==='record'){
     const record=data.rows.find(r=>r.id===p.rowId);if(!record||data.schemaVersion!==p.schemaVersion|| (record.version||0)!==p.baseVersion)fail(409,'The record or layout changed. Review a new suggestion.');
     await validateRecordAccess(db,project,row.actor,record,p.changes);const values=clean(Object.fromEntries(p.changes.map(c=>[c.id,c.after])),data.columns);
     await revision(db,project,row.actor,record.id,p.changes,data);record.values={...record.values,...values};record.version=(record.version||0)+1;
     await db.run('UPDATE projects SET data=? WHERE id=?',JSON.stringify(data),id);
     await recordWorkspaceChange(db,id,owner,'suggestion_approved',p.label||'Client record',p.changes.map(c=>({field:c.field,before:c.before,after:c.after})));
    }else{
     if(!data.rows.some(r=>r.id===p.rowId))fail(409,'This lead was removed.');
     const current=await currentWorkflow(db,id,p.rowId);if(current.version!==p.baseVersion)fail(409,'This follow-up changed. Review a new suggestion.');
     await workflowAccess(db,project,row.actor,p.rowId,current);await saveWorkflow(db,project,owner,p.rowId,p.after,current);
    }
   }
   const state={approve:'approved',reject:'rejected',clarify:'clarification'}[body.action];await db.run('UPDATE change_requests SET payload=?,state=?,revision=? WHERE id=?',JSON.stringify({...p,reviewNote:note,reviewedAt:Date.now()}),state,randomUUID(),target);return auth.result({state});
  }
 }
 if(action==='history'){
  requireOwner();
  if(method==='GET'&&!target){const list=await db.all('SELECT * FROM record_revisions WHERE project_id=? ORDER BY created_at DESC,id DESC LIMIT 100',id);const history=[];for(const r of list)history.push({id:r.id,actor:(await person(db,r.actor)).name,createdAt:Number(r.created_at),reverted:Boolean(r.reverted),...JSON.parse(r.payload)});return auth.result({history});}
  if(method==='POST'&&target){
   const row=await db.get('SELECT * FROM record_revisions WHERE id=? AND project_id=?',target,id);if(!row||row.reverted)fail(409,'This revision is unavailable or already restored.');
   const notes=explanation(body),p=JSON.parse(row.payload),record=data.rows.find(r=>r.id===p.rowId);
   if(!record||p.schemaVersion!==data.schemaVersion||p.changes.some(c=>(record.values[c.id]||'')!==c.after))fail(409,'Newer changes conflict with this revision. Restore individual fields manually.');
   const changes=p.changes.map(c=>({...c,before:c.after,after:c.before}));
   await revision(db,project,owner,record.id,changes,data);for(const c of changes)record.values[c.id]=c.after;record.version=(record.version||0)+1;
   await db.run('UPDATE projects SET data=? WHERE id=?',JSON.stringify(data),id);await db.run('UPDATE record_revisions SET reverted=1 WHERE id=?',target);
   await recordWorkspaceChange(db,id,owner,'revision_restored',notes.reason,changes.map(c=>({field:c.field,before:c.before,after:c.after})));return auth.result({restored:true});
  }
 }
 fail(405,'This action is unavailable.');
}
