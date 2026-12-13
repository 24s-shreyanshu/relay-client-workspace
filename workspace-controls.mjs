import { randomUUID } from 'node:crypto';

export async function canEditProject(db, project, owner) {
  if (project.owner === owner) return true;
  return Boolean(await db.get(`SELECT permissions.owner FROM project_edit_permissions AS permissions
    JOIN project_members AS members ON members.owner = permissions.owner AND members.project_id = permissions.project_id
    WHERE permissions.owner = ? AND permissions.project_id = ? AND permissions.can_edit = 1`, owner, project.id));
}

export async function projectForAccount(db, project, owner, publicProject) {
  return { ...publicProject(project), ...await editAccessForAccount(db, project, owner) };
}

export async function editAccessForAccount(db, project, owner) {
  const data = JSON.parse(project.data);
  const enabled = await canEditProject(db, project, owner);
  const controls = project.owner === owner ? null : await db.get('SELECT * FROM project_edit_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const selectedColumns = controls?.column_ids === null || !controls ? null : new Set(JSON.parse(controls.column_ids));
  const editableColumnIds = enabled ? data.columns.filter(column => !selectedColumns || selectedColumns.has(column.id)).map(column => column.id) : [];
  const selectedRows = controls?.row_mode === 'selected' ? new Set(JSON.parse(controls.row_ids)) : null;
  const editableRowIds = !enabled ? [] : selectedRows ? data.rows.filter(row => selectedRows.has(row.id)).map(row => row.id) : null;
  return { canEdit: enabled && editableColumnIds.length > 0 && (editableRowIds === null || editableRowIds.length > 0), editableColumnIds, editableRowIds };
}

async function controlMember(db, project, owner) {
  const grant = await db.get('SELECT * FROM project_edit_permissions WHERE owner = ? AND project_id = ?', owner, project.id);
  const controls = await db.get('SELECT * FROM project_edit_controls WHERE owner = ? AND project_id = ?', owner, project.id);
  const data = JSON.parse(project.data);
  const columnIds = controls?.column_ids === null || !controls ? data.columns.map(column => column.id) : JSON.parse(controls.column_ids).filter(id => data.columns.some(column => column.id === id));
  return { id: owner, ...await person(db, owner), enabled: grant?.can_edit === 1, columnIds, rowMode: controls?.row_mode || 'all', rowIds: controls ? JSON.parse(controls.row_ids).filter(id => data.rows.some(row => row.id === id)) : [], revision: controls?.revision || 'legacy:' + (grant?.updated_at || 0) };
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

async function person(db, owner) {
  const identity = await db.get('SELECT email, display_name FROM account_identities WHERE owner = ? AND provider = ? ORDER BY subject LIMIT 1', owner, 'google.com');
  return { name: identity?.display_name || identity?.email || 'Workspace member', email: identity?.email || '' };
}

export async function handleWorkspaceControls(db, request, path, body, auth) {
  const { googleAccount, readCookie, fail, result } = auth;
  const match = path.match(/^\/api\/workspaces\/([a-f0-9-]+)\/(presence|people|permissions|control)(?:\/([a-zA-Z0-9-]{1,128}))?$/);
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
    return result({ signedIn: presence.signedIn.size, live: presence.live.size, ...await editAccessForAccount(db, project, owner), serverTime: now });
  }
  if (project.owner !== owner) fail(403, 'Only the developer can manage workspace access and view change history.');
  if (action === 'control' && !target && request.method === 'GET') {
    const data = JSON.parse(project.data);
    const members = await db.all('SELECT owner FROM project_members WHERE project_id = ? ORDER BY joined_at', projectId);
    const people = [];
    for (const member of members) if (member.owner !== owner) people.push(await controlMember(db, project, member.owner));
    return result({ name: data.name, columns: data.columns, rows: data.rows.map((row, index) => ({ id: row.id, index: index + 1, label: row.values[data.columns[0].id] || 'Unnamed record' })), schemaVersion: data.schemaVersion, rowsVersion: data.rowsVersion || 0, people });
  }
  if (action === 'control' && target && request.method === 'PUT') {
    const member = await db.get('SELECT owner FROM project_members WHERE project_id = ? AND owner = ?', projectId, target);
    if (!member) fail(404, 'This mediator is no longer in the workspace.');
    const data = JSON.parse(project.data);
    if (body.schemaVersion !== data.schemaVersion || body.rowsVersion !== (data.rowsVersion || 0)) fail(409, 'The table changed. Refresh Control before assigning access.');
    const previous = await controlMember(db, project, target);
    if (body.expectedRevision !== previous.revision) fail(409, 'This mediator’s access changed. Refresh Control before saving.');
    if (typeof body.enabled !== 'boolean' || !['all', 'selected'].includes(body.rowMode)
      || !Array.isArray(body.columnIds) || !Array.isArray(body.rowIds) || body.columnIds.length > 20 || body.rowIds.length > 200
      || body.columnIds.some(id => typeof id !== 'string' || !data.columns.some(column => column.id === id))
      || body.rowIds.some(id => typeof id !== 'string' || !data.rows.some(row => row.id === id))) fail(400, 'Choose valid columns and rows from this workspace.');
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
    if (!member) fail(404, 'This mediator is no longer in the workspace.');
    const previous = await canEditProject(db, project, target);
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
    for (const member of presence.owners) people.push({ id: member, ...await person(db, member), role: member === owner ? 'developer' : 'mediator', canEdit: await canEditProject(db, project, member), signedIn: presence.signedIn.has(member), live: presence.live.has(member) });
    const history = await db.all('SELECT * FROM workspace_changes WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 50', projectId);
    const changes = [];
    for (const entry of history) {
      const author = await person(db, entry.actor);
      changes.push({ id: entry.id, actor: author.name, actorEmail: author.email, kind: entry.kind, label: entry.label, details: JSON.parse(entry.details), createdAt: Number(entry.created_at) });
    }
    return result({ people, signedIn: presence.signedIn.size, live: presence.live.size, changes });
  }
  fail(404, 'This action is unavailable.');
}
