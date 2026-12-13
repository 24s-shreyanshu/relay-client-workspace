import { randomUUID } from 'node:crypto';

export async function canEditProject(db, project, owner) {
  if (project.owner === owner) return true;
  return Boolean(await db.get(`SELECT permissions.owner FROM project_edit_permissions AS permissions
    JOIN project_members AS members ON members.owner = permissions.owner AND members.project_id = permissions.project_id
    WHERE permissions.owner = ? AND permissions.project_id = ? AND permissions.can_edit = 1`, owner, project.id));
}

export async function projectForAccount(db, project, owner, publicProject) {
  return { ...publicProject(project), canEdit: await canEditProject(db, project, owner) };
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
  const match = path.match(/^\/api\/workspaces\/([a-f0-9-]+)\/(presence|people|permissions)(?:\/([a-zA-Z0-9-]{1,128}))?$/);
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
    return result({ signedIn: presence.signedIn.size, live: presence.live.size, canEdit: await canEditProject(db, project, owner), serverTime: now });
  }
  if (project.owner !== owner) fail(403, 'Only the developer can manage workspace access and view change history.');
  if (action === 'permissions' && target && request.method === 'PATCH') {
    if (typeof body.canEdit !== 'boolean') fail(400, 'Choose view-only or editing access.');
    const member = await db.get('SELECT owner FROM project_members WHERE project_id = ? AND owner = ?', projectId, target);
    if (!member) fail(404, 'This mediator is no longer in the workspace.');
    const previous = await canEditProject(db, project, target);
    await db.run(`INSERT INTO project_edit_permissions (owner, project_id, can_edit, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (owner, project_id) DO UPDATE SET can_edit = excluded.can_edit, updated_at = excluded.updated_at`, target, projectId, body.canEdit ? 1 : 0, now);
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
