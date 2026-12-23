import { createHash } from 'node:crypto';

export const maxRows = 1000;
// One list for every lead. Keep public/lead-status.js the same.
export const leadStatuses = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won', 'Lost'];
// Values saved before the two status lists were merged. They stay valid so no lead loses its status.
export const earlierStatuses = ['Assigned', 'Qualified', 'Awaiting review', 'Completed'];
export const allStatuses = [...leadStatuses, ...earlierStatuses];
export const closingStatuses = ['Won', 'Lost'];
export const roles = ['viewer', 'member', 'admin'];

const everything = data => ({ columnIds: data.columns.map(c => c.id), rowMode: 'all', rowIds: [] });

/*
 * owner   created the project
 * admin   manages leads, tasks and people
 * member  works on every lead and adds tasks
 * viewer  sees leads and team tasks, and can comment
 * custom  has row, column or approval limits from Advanced access. Members from before roles existed keep their limits this way.
 */
export async function roleFor(db, project, owner) {
  if (project.owner === owner) return 'owner';
  const member = await db.get('SELECT m.owner, r.role FROM project_members m LEFT JOIN project_roles r ON r.owner=m.owner AND r.project_id=m.project_id WHERE m.owner=? AND m.project_id=?', owner, project.id);
  if (!member) return null;
  if (member.role) return member.role;
  const grant = await db.get('SELECT can_edit FROM project_edit_permissions WHERE owner=? AND project_id=?', owner, project.id);
  if (Number(grant?.can_edit) === 1) return 'custom';
  const saved = await db.get('SELECT settings FROM project_view_controls WHERE owner=? AND project_id=?', owner, project.id);
  if (!saved) return 'viewer';
  const settings = JSON.parse(saved.settings);
  const seesAll = settings.all === true || settings.rowMode === 'all' && JSON.parse(project.data).columns.every(c => settings.columnIds.includes(c.id));
  return seesAll ? 'viewer' : 'custom';
}
export const manages = role => role === 'owner' || role === 'admin';
export const addsLeads = role => manages(role) || role === 'member';

export async function setRole(db, project, owner, role) {
  await db.run('INSERT INTO project_roles(owner,project_id,role,updated_at) VALUES(?,?,?,?) ON CONFLICT(owner,project_id) DO UPDATE SET role=excluded.role,updated_at=excluded.updated_at', owner, project.id, role, Date.now());
  await clearLimits(db, project, owner);
  // This row outlives membership. It marks a person whose access was chosen by hand, so leaving and rejoining cannot raise it.
  await db.run('INSERT INTO project_view_controls(owner,project_id,settings) VALUES(?,?,?) ON CONFLICT(owner,project_id) DO UPDATE SET settings=excluded.settings', owner, project.id, JSON.stringify({ all: true, columnIds: [], rowMode: 'all', rowIds: [], role }));
}
async function clearLimits(db, project, owner) {
  for (const table of ['project_edit_permissions', 'project_edit_controls', 'project_review_controls']) await db.run('DELETE FROM ' + table + ' WHERE owner=? AND project_id=?', owner, project.id);
}
// Someone who joins for the first time gets the project's starting role. Someone who returns, for example after a
// password change, gets back the role they were given, but never Admin: the owner chooses that again.
export async function applyJoinRole(db, project, owner) {
  const saved = await db.get('SELECT settings FROM project_view_controls WHERE owner=? AND project_id=?', owner, project.id);
  const role = saved ? JSON.parse(saved.settings).role : (await db.get('SELECT join_role FROM workspace_options WHERE project_id=?', project.id))?.join_role;
  if (!['member', 'admin'].includes(role)) return;
  await db.run('INSERT INTO project_roles(owner,project_id,role,updated_at) VALUES(?,?,?,?) ON CONFLICT(owner,project_id) DO NOTHING', owner, project.id, 'member', Date.now());
}

export async function viewAccess(db, project, owner, role) {
  role ??= await roleFor(db, project, owner);
  const data = JSON.parse(project.data);
  const saved = role === 'custom' ? await db.get('SELECT settings FROM project_view_controls WHERE owner = ? AND project_id = ?', owner, project.id) : null;
  const stored = saved && JSON.parse(saved.settings);
  const settings = stored && stored.all !== true ? stored : everything(data);
  const { columnIds, rowMode, rowIds } = settings;
  // The role is part of the fingerprint so an open page refreshes when someone's role changes.
  return { columnIds: data.columns.filter(c => columnIds.includes(c.id)).map(c => c.id), rowMode, rowIds: data.rows.filter(r => rowMode === 'all' || rowIds.includes(r.id)).map(r => r.id), fingerprint: createHash('sha256').update(JSON.stringify([role, stored?.all ? null : stored])).digest('hex') };
}
export async function reviewAccess(db, project, owner, role) {
  role ??= await roleFor(db, project, owner);
  if (role !== 'custom') return { mode: 'off', columnIds: [], pipeline: addsLeads(role) };
  const saved = await db.get('SELECT settings FROM project_review_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  return saved ? JSON.parse(saved.settings) : { mode: 'off', columnIds: [], pipeline: false };
}
export async function canEditProject(db, project, owner, role) {
  role ??= await roleFor(db, project, owner);
  if (role !== 'custom') return addsLeads(role);
  return Boolean(await db.get(`SELECT p.owner FROM project_edit_permissions p JOIN project_members m ON m.owner=p.owner AND m.project_id=p.project_id WHERE p.owner=? AND p.project_id=? AND p.can_edit=1`, owner, project.id));
}
export async function editAccessForAccount(db, project, owner, role) {
  role ??= await roleFor(db, project, owner);
  const data = JSON.parse(project.data), enabled = await canEditProject(db, project, owner, role), view = await viewAccess(db, project, owner, role), review = await reviewAccess(db, project, owner, role);
  const shared = { role, canManagePipeline: review.pipeline, reviewMode: review.mode, viewFingerprint: view.fingerprint };
  if (role !== 'custom') return { ...shared, canEdit: enabled, editableColumnIds: enabled ? data.columns.map(c => c.id) : [], editableRowIds: enabled ? null : [], reviewColumnIds: [] };
  const saved = await db.get('SELECT * FROM project_edit_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const columns = saved?.column_ids ? JSON.parse(saved.column_ids) : data.columns.map(c => c.id);
  const editableColumnIds = enabled ? columns.filter(id => view.columnIds.includes(id) && data.columns.some(c => c.id === id)) : [];
  const allowed = saved?.row_mode === 'selected' ? new Set(JSON.parse(saved.row_ids)) : null, seen = new Set(view.rowIds);
  const editableRowIds = enabled ? data.rows.filter(r => seen.has(r.id) && (!allowed || allowed.has(r.id))).map(r => r.id) : [];
  return { ...shared, canEdit: enabled && editableColumnIds.length > 0 && editableRowIds.length > 0, editableColumnIds, editableRowIds, reviewColumnIds: review.mode === 'all' ? editableColumnIds : review.mode === 'selected' ? review.columnIds : [] };
}
export async function projectForAccount(db, project, owner) {
  const role = await roleFor(db, project, owner);
  const data = JSON.parse(project.data), view = await viewAccess(db, project, owner, role);
  const columns = data.columns.filter(c => view.columnIds.includes(c.id)), seen = new Set(view.rowIds);
  return { id: project.id, code: project.code, name: data.name, hasPassword: Boolean(project.secret), schemaVersion: data.schemaVersion, rowsVersion: data.rowsVersion || 0, columns,
    rows: data.rows.filter(r => seen.has(r.id)).map(r => ({ id: r.id, ...(r.version !== undefined && { version: r.version }), values: Object.fromEntries(columns.map(c => [c.id, r.values[c.id] || ''])), ...(r.source && { source: manages(role) ? r.source : { filename: r.source.filename, row: r.source.row, page: r.source.page } }) })), ...await editAccessForAccount(db, project, owner, role) };
}
export async function person(db, owner) {
  const identity = await db.get('SELECT email, display_name FROM account_identities WHERE owner = ? AND provider = ? ORDER BY subject LIMIT 1', owner, 'google.com');
  return { name: identity?.display_name || identity?.email || 'Team member', email: identity?.email || '' };
}
// What teammates see about each other: a name, never an email address.
export async function teammate(db, owner) {
  const { name, email } = await person(db, owner);
  return { name: name === email && email ? email.split('@')[0] : name };
}
