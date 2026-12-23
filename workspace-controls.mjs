import { randomUUID } from 'node:crypto';

import { canEditProject, editAccessForAccount, manages, person, reviewAccess, roleFor, roles, setRole, teammate, viewAccess } from './workspace-access.mjs';
import { taskPulse } from './workspace-planning.mjs';
async function controlMember(db, project, owner) {
  const grant = await db.get('SELECT * FROM project_edit_permissions WHERE owner = ? AND project_id = ?', owner, project.id);
  const controls = await db.get('SELECT * FROM project_edit_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const data = JSON.parse(project.data), role = await roleFor(db, project, owner);
  if (role !== 'custom') {
    const { fingerprint, ...view } = await viewAccess(db, project, owner, role);
    const saved = await db.get('SELECT updated_at FROM project_roles WHERE owner = ? AND project_id = ?', owner, project.id);
    return { role, view, review: await reviewAccess(db, project, owner, role), id: owner, ...await person(db, owner), enabled: role !== 'viewer', columnIds: data.columns.map(column => column.id), rowMode: 'all', rowIds: [], revision: role + ':' + (saved?.updated_at || controls?.revision || grant?.updated_at || 0) };
  }
  const columnIds = controls?.column_ids === null || !controls ? data.columns.map(column => column.id) : JSON.parse(controls.column_ids).filter(id => data.columns.some(column => column.id === id));
  return { role, view: await viewAccess(db, project, owner, role), review: await reviewAccess(db, project, owner, role), id: owner, ...await person(db, owner), enabled: Number(grant?.can_edit) === 1, columnIds, rowMode: controls?.row_mode || 'all', rowIds: controls ? JSON.parse(controls.row_ids).filter(id => data.rows.some(row => row.id === id)) : [], revision: controls?.revision || 'legacy:' + (grant?.updated_at || 0) };
}

export async function recordWorkspaceChange(db, projectId, actor, kind, label, details = []) {
  await db.run('INSERT INTO workspace_changes (id, project_id, actor, kind, label, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    randomUUID(), projectId, actor, kind, label.slice(0, 500), JSON.stringify(details), Date.now());
  // Keep a useful, bounded history; these records are not a permanent compliance archive.
  await db.run(`DELETE FROM workspace_changes WHERE project_id = ? AND id NOT IN
    (SELECT id FROM workspace_changes WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 200)`, projectId, projectId);
}

async function peopleAndPresence(db, project, now) {
  const members = await db.all('SELECT owner FROM project_members WHERE project_id = ?', project.id);
  const owners = new Set([project.owner, ...members.map(member => member.owner)]);
  const sessions = await db.all(`SELECT sessions.owner, presence.last_seen, presence.last_active FROM workspace_presence AS presence
    JOIN google_sessions AS google ON google.token = presence.token
    JOIN developer_sessions AS sessions ON sessions.token = google.token
    JOIN account_identities AS identity ON identity.subject = google.subject AND identity.owner = sessions.owner
    WHERE presence.project_id = ? AND sessions.expires > ? AND identity.provider = ?`, project.id, now, 'google.com');
  const signedIn = new Set();const live = new Set();
  for (const session of sessions) {
    if (!owners.has(session.owner)) continue;
    signedIn.add(session.owner);
    if (Number(session.last_seen) > now - 75_000 && Number(session.last_active) > now - 120_000) live.add(session.owner);
  }
  return { owners, signedIn, live };
}

// Choosing limits or a switch by hand replaces a role. The member then shows as Custom.
async function leaveRole(db, project, owner) {
  const role = await roleFor(db, project, owner);
  await db.run('DELETE FROM project_roles WHERE owner = ? AND project_id = ?', owner, project.id);
  return role;
}

export async function handleWorkspaceControls(db, request, path, body, auth) {
  const { googleAccount, readCookie, fail, result } = auth;
  const match = path.match(/^\/api\/workspaces\/([a-f0-9-]+)\/(presence|people|permissions|control|roles)(?:\/([a-zA-Z0-9-]{1,128}))?$/);
  if (!match) fail(404, 'This action is unavailable.');
  const [, projectId, action, target] = match;
  const owner = await googleAccount(db, request);
  const project = await db.get('SELECT * FROM projects WHERE id = ?', projectId);
  const membership = project && await db.get('SELECT owner FROM project_members WHERE project_id = ? AND owner = ?', projectId, owner);
  if (!project || project.owner !== owner && !membership) fail(404, 'Workspace not found.');
  const now = Date.now();
  if (action === 'presence' && !target && ['GET', 'POST'].includes(request.method)) {
    if (request.method === 'POST') {
      if (!/^[a-f0-9-]{36}$/.test(body.tabId || '') || typeof body.active !== 'boolean' || !Number.isSafeInteger(body.sequence) || body.sequence < 1 || body.sequence > 1_000_000_000) fail(400, 'Invalid workspace activity.');
      await db.run('DELETE FROM workspace_presence WHERE last_seen < ?', now - 30 * 86400000);
      const token = readCookie(request, 'relay_developer_session');
      await db.run(`INSERT INTO workspace_presence (token, project_id, tab_id, last_seen, last_active, sequence) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (token, project_id, tab_id) DO UPDATE SET last_seen = excluded.last_seen, last_active = excluded.last_active, sequence = excluded.sequence
        WHERE workspace_presence.sequence < excluded.sequence`, token, projectId, body.tabId, now, body.active ? now : 0, body.sequence);
      await db.run(`DELETE FROM workspace_presence WHERE token = ? AND project_id = ? AND tab_id NOT IN
        (SELECT tab_id FROM workspace_presence WHERE token = ? AND project_id = ? ORDER BY last_seen DESC LIMIT 32)`, token, projectId, token, projectId);
    }
    const presence = await peopleAndPresence(db, project, now);
    const access = await editAccessForAccount(db, project, owner), data = JSON.parse(project.data);
    const latest = await db.get('SELECT MAX(created_at) AS time FROM workspace_changes WHERE project_id = ?', projectId);
    const pending = manages(access.role) ? Number((await db.get("SELECT COUNT(*) AS count FROM change_requests WHERE project_id = ? AND state = 'pending'", projectId)).count) : 0;
    return result({ signedIn: presence.signedIn.size, live: presence.live.size, ...access, ...await taskPulse(db, project, owner), leadsVersion: [data.schemaVersion, data.rowsVersion || 0, latest?.time || 0].join('.'), pending, serverTime: now });
  }
  const role = await roleFor(db, project, owner);
  if (action === 'people' && !target && request.method === 'GET' && !manages(role)) {
    // Teammates see names and roles. People with limited access see only the owner and themselves.
    const presence = await peopleAndPresence(db, project, now), people = [];
    for (const id of presence.owners) if (role !== 'custom' || id === owner || id === project.owner) people.push({ id, ...await teammate(db, id), role: await roleFor(db, project, id), live: presence.live.has(id) });
    return result({ people, me: owner, role });
  }
  if (!manages(role)) fail(403, 'Only the owner or an admin can manage people.');
  const targetRole = target ? await roleFor(db, project, target) : null;
  if (target && role === 'admin' && ['admin', 'owner'].includes(targetRole)) fail(403, 'Only the owner can change an admin.');
  if (action === 'roles' && target && request.method === 'PUT') {
    if (!roles.includes(body.role)) fail(400, 'Choose Viewer, Member or Admin.');
    if (!targetRole) fail(404, 'This person is no longer in the project.');
    if (targetRole === 'owner') fail(400, 'The owner always has full access.');
    if (body.role === 'admin' && role !== 'owner') fail(403, 'Only the owner can make someone an admin.');
    await setRole(db, project, target, body.role);
    if (targetRole !== body.role) await recordWorkspaceChange(db, projectId, owner, 'role_changed', (await person(db, target)).name, [{ field: 'Role', before: targetRole, after: body.role }]);
    return result({ id: target, role: body.role });
  }
  if (action === 'control' && !target && request.method === 'GET') {
    const data = JSON.parse(project.data);
    const members = await db.all('SELECT owner FROM project_members WHERE project_id = ? ORDER BY joined_at', projectId);
    const people = [];
    for (const member of members) if (member.owner !== project.owner && member.owner !== owner && !(role === 'admin' && await roleFor(db, project, member.owner) === 'admin')) people.push(await controlMember(db, project, member.owner));
    return result({ name: data.name, columns: data.columns, rows: data.rows.map((row, index) => ({ id: row.id, index: index + 1, label: row.values[data.columns[0].id] || 'Unnamed lead' })), schemaVersion: data.schemaVersion, rowsVersion: data.rowsVersion || 0, people });
  }
  if (action === 'control' && target && request.method === 'PUT') {
    const member = await db.get('SELECT owner FROM project_members WHERE project_id = ? AND owner = ?', projectId, target);
    if (!member) fail(404, 'This person is no longer in the project.');
    const data = JSON.parse(project.data);
    if (body.schemaVersion !== data.schemaVersion || body.rowsVersion !== (data.rowsVersion || 0)) fail(409, 'The table changed. Refresh this page before changing access.');
    const previous = await controlMember(db, project, target);
    if (body.expectedRevision !== previous.revision) fail(409, 'This person’s access changed. Refresh this page before saving.');
    if (typeof body.enabled !== 'boolean' || !['all', 'selected'].includes(body.rowMode)
      || !Array.isArray(body.columnIds) || !Array.isArray(body.rowIds) || body.columnIds.length > 20 || body.rowIds.length > data.rows.length
      || body.columnIds.some(id => typeof id !== 'string' || !data.columns.some(column => column.id === id))
      || body.rowIds.some(id => typeof id !== 'string' || !data.rows.some(row => row.id === id))) fail(400, 'Choose valid columns and rows from this workspace.');
    const validIds = (ids, list) => Array.isArray(ids) && ids.length <= list.length && ids.every(id => list.some(item => item.id === id));
    if (body.view && (!validIds(body.view.columnIds, data.columns) || !['all','selected'].includes(body.view.rowMode) || !validIds(body.view.rowIds, data.rows))) fail(400, 'Choose valid visible fields and rows.');
    if (body.review && (!['off','all','selected'].includes(body.review.mode) || !validIds(body.review.columnIds, data.columns) || typeof body.review.pipeline !== 'boolean')) fail(400, 'Choose a valid review mode.');
    await leaveRole(db, project, target);
    if (body.view) await db.run(`INSERT INTO project_view_controls (owner,project_id,settings) VALUES (?,?,?) ON CONFLICT(owner,project_id) DO UPDATE SET settings=excluded.settings`, target, projectId, JSON.stringify({ columnIds: body.view.columnIds, rowMode: body.view.rowMode, rowIds: body.view.rowIds }));
    if (body.review) await db.run(`INSERT INTO project_review_controls (owner,project_id,settings) VALUES (?,?,?) ON CONFLICT(owner,project_id) DO UPDATE SET settings=excluded.settings`, target, projectId, JSON.stringify(body.review));
    const columnIds = [...new Set(body.columnIds)];const rowIds = body.rowMode === 'all' ? [] : [...new Set(body.rowIds)];
    if (body.enabled && (!columnIds.length || body.rowMode === 'selected' && !rowIds.length)) fail(400, 'Select at least one column and one row before allowing editing.');
    await db.run(`INSERT INTO project_edit_permissions (owner, project_id, can_edit, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (owner, project_id) DO UPDATE SET can_edit = excluded.can_edit, updated_at = excluded.updated_at`, target, projectId, body.enabled ? 1 : 0, now);
    await db.run(`INSERT INTO project_edit_controls (owner, project_id, column_ids, row_mode, row_ids, revision) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (owner, project_id) DO UPDATE SET column_ids = excluded.column_ids, row_mode = excluded.row_mode, row_ids = excluded.row_ids, revision = excluded.revision`, target, projectId, JSON.stringify(columnIds), body.rowMode, JSON.stringify(rowIds), randomUUID());
    const columnsLabel = columnIds.length ? data.columns.filter(column => columnIds.includes(column.id)).map(column => column.name).join(', ') : 'None';
    await recordWorkspaceChange(db, projectId, owner, 'edit_scope_changed', previous.name, [
      { field: 'Editing', before: previous.enabled ? 'Enabled' : 'View only', after: body.enabled ? 'Enabled' : 'View only' },
      { field: 'Editable columns', before: data.columns.filter(column => previous.columnIds.includes(column.id)).map(column => column.name).join(', ') || 'None', after: columnsLabel },
      { field: 'Editable rows', before: previous.rowMode === 'all' ? 'All rows' : previous.rowIds.length + ' selected rows', after: body.rowMode === 'all' ? 'All rows' : rowIds.length + ' selected rows' },
    ]);
    return result(await controlMember(db, project, target));
  }
  if (action === 'permissions' && target && request.method === 'PATCH') {
    if (typeof body.canEdit !== 'boolean') fail(400, 'Choose view-only or editing access.');
    const member = await db.get('SELECT owner FROM project_members WHERE project_id = ? AND owner = ?', projectId, target);
    if (!member) fail(404, 'This person is no longer in the project.');
    const previous = await canEditProject(db, project, target);
    await leaveRole(db, project, target);
    await db.run(`INSERT INTO project_edit_permissions (owner, project_id, can_edit, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (owner, project_id) DO UPDATE SET can_edit = excluded.can_edit, updated_at = excluded.updated_at`, target, projectId, body.canEdit ? 1 : 0, now);
    await db.run(`INSERT INTO project_edit_controls (owner, project_id, column_ids, row_mode, row_ids, revision) VALUES (?, ?, NULL, 'all', '[]', ?)
      ON CONFLICT (owner, project_id) DO UPDATE SET revision = excluded.revision`, target, projectId, randomUUID());
    if (previous !== body.canEdit) await recordWorkspaceChange(db, projectId, owner, body.canEdit ? 'edit_access_granted' : 'edit_access_revoked', (await person(db, target)).name);
    return result({ canEdit: body.canEdit });
  }
  if (action === 'people' && !target && request.method === 'GET') {
    const presence = await peopleAndPresence(db, project, now);
    const people = [];
    for (const member of presence.owners) { const memberRole = await roleFor(db, project, member); people.push({ id: member, ...await person(db, member), role: memberRole, canEdit: await canEditProject(db, project, member, memberRole), signedIn: presence.signedIn.has(member), live: presence.live.has(member) }); }
    const history = await db.all('SELECT * FROM workspace_changes WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 50', projectId);
    const changes = [];
    for (const entry of history) {
      const author = await person(db, entry.actor);
      changes.push({ id: entry.id, actor: author.name, actorEmail: author.email, kind: entry.kind, label: entry.label, details: JSON.parse(entry.details), createdAt: Number(entry.created_at) });
    }
    return result({ people, me: owner, role, signedIn: presence.signedIn.size, live: presence.live.size, changes });
  }
  fail(404, 'This action is unavailable.');
}
