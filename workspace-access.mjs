import { createHash } from 'node:crypto';
export async function viewAccess(db, project, owner) {
  const data = JSON.parse(project.data);
  const saved = project.owner === owner ? null : await db.get('SELECT settings FROM project_view_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const settings = saved ? JSON.parse(saved.settings) : { columnIds: data.columns.map(c => c.id), rowMode: 'all', rowIds: [] };
  return { ...settings, columnIds: data.columns.filter(c => settings.columnIds.includes(c.id)).map(c => c.id), rowIds: data.rows.filter(r => settings.rowMode === 'all' || settings.rowIds.includes(r.id)).map(r => r.id), fingerprint: createHash('sha256').update(JSON.stringify(settings)).digest('hex') };
}
export async function reviewAccess(db, project, owner) {
  if (project.owner === owner) return { mode: 'off', columnIds: [], pipeline: true };
  const saved = await db.get('SELECT settings FROM project_review_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  return saved ? JSON.parse(saved.settings) : { mode: 'off', columnIds: [], pipeline: false };
}
export async function canEditProject(db, project, owner) {
  if (project.owner === owner) return true;
  return Boolean(await db.get(`SELECT p.owner FROM project_edit_permissions p JOIN project_members m ON m.owner=p.owner AND m.project_id=p.project_id WHERE p.owner=? AND p.project_id=? AND p.can_edit=1`, owner, project.id));
}
export async function editAccessForAccount(db, project, owner) {
  const data = JSON.parse(project.data), enabled = await canEditProject(db, project, owner), view = await viewAccess(db, project, owner), review = await reviewAccess(db, project, owner);
  const saved = project.owner === owner ? null : await db.get('SELECT * FROM project_edit_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const columns = saved?.column_ids ? JSON.parse(saved.column_ids) : data.columns.map(c=>c.id);
  const editableColumnIds = enabled ? columns.filter(id => view.columnIds.includes(id) && data.columns.some(c=>c.id===id)) : [];
  const editableRowIds = project.owner === owner ? null : enabled ? data.rows.filter(r=>view.rowIds.includes(r.id) && (saved?.row_mode !== 'selected' || JSON.parse(saved.row_ids).includes(r.id))).map(r=>r.id) : [];
  return { canEdit: enabled && editableColumnIds.length > 0 && (editableRowIds === null || editableRowIds.length > 0), editableColumnIds, editableRowIds, reviewColumnIds: review.mode === 'all' ? editableColumnIds : review.mode === 'selected' ? review.columnIds : [], reviewMode: review.mode, canManagePipeline: review.pipeline, viewFingerprint: view.fingerprint };
}
export async function projectForAccount(db, project, owner) {
  const data = JSON.parse(project.data), view = await viewAccess(db, project, owner);
  const ownerRole = project.owner === owner;
  const columns = data.columns.filter(c=>view.columnIds.includes(c.id));
  return { id: project.id, code: project.code, name: data.name, hasPassword: Boolean(project.secret), schemaVersion: data.schemaVersion, rowsVersion: data.rowsVersion || 0, columns,
    rows: data.rows.filter(r=>view.rowIds.includes(r.id)).map(r=>({ id:r.id, ...(r.version !== undefined && {version:r.version}), values:Object.fromEntries(columns.map(c=>[c.id,r.values[c.id] || ''])), ...(r.source && { source: ownerRole ? r.source : { filename:r.source.filename, row:r.source.row, page:r.source.page } }) })), ...await editAccessForAccount(db,project,owner) };
}
export async function person(db, owner) {
  const identity = await db.get('SELECT email, display_name FROM account_identities WHERE owner = ? AND provider = ? ORDER BY subject LIMIT 1', owner,'google.com');
  return { name: identity?.display_name || identity?.email || 'Workspace member', email: identity?.email || '' };
}
