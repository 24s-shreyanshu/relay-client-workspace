import { randomUUID } from 'node:crypto';
import { verifyIdentity } from './identity.mjs';
import { applyJoinRole, projectForAccount } from './workspace-access.mjs';
import { unifyStatuses } from './workspace-leads.mjs';

export async function handleAccountApi(db, request, response, path, body, auth) {
  const { fail, result, developer, googleAccount, readCookie, publicProject, passwordHash, startDeveloperSession, loginLimit, recordAttempt, verifyPassword } = auth;
  const method = request.method;
  async function memberProject(owner, id) {
    const project = await db.get('SELECT * FROM projects WHERE id = ?', id);
    const membership = project && await db.get('SELECT owner FROM project_members WHERE owner = ? AND project_id = ?', owner, id);
    if (!project || (project.owner !== owner && !membership)) fail(404, 'Workspace not found.');
    return project;
  }

  if (path === '/api/account/identity' && method === 'POST') {
    const { address, now, attempts } = await loginLimit(db, request, 'identity');
    if (attempts >= 20) return result({ error: 'Too many attempts. Try again in a minute.' }, 429);
    const linkOwner = body.mode === 'link' ? await developer(db, request) : null;
    let identity;
    try {
      request.identityVerification ||= verifyIdentity(body.idToken);
      identity = await request.identityVerification;
    } catch (error) {
      await recordAttempt(db, address, now + 60_000);
      return result({ error: error.status === 503 ? error.message : 'Your sign-in could not be verified. Please sign in again.' }, error.status === 503 ? 503 : 401);
    }
    if (identity.provider !== 'google.com') return result({ error: 'Use Google to sign in to WorkManaGVi.' }, 401);
    const existing = await db.get('SELECT owner FROM account_identities WHERE subject = ?', identity.subject);
    if (linkOwner && existing && existing.owner !== linkOwner) return result({ error: 'This sign-in already belongs to another WorkManaGVi account. Sign in to that account to view its workspaces.' }, 409);
    let owner = existing?.owner || linkOwner;
    if (!owner && readCookie(request, 'relay_developer_session')) {
      try {
        const legacyOwner = await developer(db, request);
        const connected = await db.get('SELECT subject FROM account_identities WHERE owner = ?', legacyOwner);
        const claimed = await db.get('SELECT target_owner FROM account_recoveries WHERE source_owner = ?', legacyOwner);
        if (!connected && !claimed) owner = legacyOwner;
      } catch (error) { if (error.status !== 401) throw error; }
    }
    if (!owner) {
      owner = randomUUID();
      await db.run('INSERT INTO developers (token) VALUES (?)', owner);
      await db.run('INSERT INTO developer_accounts (username, owner, secret) VALUES (?, ?, ?)', 'member-' + randomUUID().replaceAll('-', '').slice(0, 24), owner, passwordHash(randomUUID() + randomUUID()));
    }
    await db.run(`INSERT INTO account_identities (subject, owner, provider, email, phone, display_name) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (subject) DO UPDATE SET provider = excluded.provider, email = excluded.email, phone = excluded.phone, display_name = excluded.display_name`,
      identity.subject, owner, identity.provider, identity.email, identity.phone, identity.name);
    const sessionToken = await startDeveloperSession(db, request, response, owner);
    if (identity.provider === 'google.com') await db.run('INSERT INTO google_sessions (token, subject, verified_at) VALUES (?, ?, ?)', sessionToken, identity.subject, Date.now());
    await saveCurrentProject(db, request, owner, readCookie);
    return result({});
  }

  if (!path.startsWith('/api/account/')) return null;
  const owner = await developer(db, request);
  if (path === '/api/account/session' && method === 'GET') {
    const account = await db.get('SELECT username FROM developer_accounts WHERE owner = ?', owner);
    const identities = await db.all('SELECT provider, email, phone, display_name FROM account_identities WHERE owner = ?', owner);
    let googleAuthenticated = false;
    try { await googleAccount(db, request); googleAuthenticated = true; }
    catch (error) { if (error.status !== 401) throw error; }
    return result({ username: account.username, identities, googleAuthenticated });
  }
  await googleAccount(db, request);
  if (path === '/api/account/workspaces' && method === 'GET') {
    const owned = await db.all('SELECT * FROM projects WHERE owner = ? ORDER BY ' + db.projectOrder, owner);
    const joined = await db.all('SELECT projects.* FROM projects JOIN project_members ON project_members.project_id = projects.id WHERE project_members.owner = ? AND projects.owner <> ? ORDER BY project_members.joined_at DESC', owner, owner);
    const cards = [];
    for (const row of joined) { const visible = await projectForAccount(db,row,owner); cards.push({id:row.id,code:row.code,name:visible.name,role:'mediator',access:visible.role,recordCount:visible.rows.length}); }
    return result({workspaces:[...owned.map(row=>({id:row.id,code:row.code,name:JSON.parse(row.data).name,role:'developer',access:'owner',recordCount:JSON.parse(row.data).rows.length})),...cards]});
  }
  if (path === '/api/account/join' && method === 'POST') {
    const { address, now, attempts } = await loginLimit(db, request, 'join');
    if (attempts >= 20) return result({ error: 'Too many attempts. Try again in a minute.' }, 429);
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 32) : '';
    const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';
    const row = await db.get('SELECT * FROM projects WHERE code = ?', code);
    if (!verifyPassword(password, row?.secret)) {
      await recordAttempt(db, address, now + 60_000);
      return result({ error: 'That project ID or password is incorrect.' }, 401);
    }
    const settings = row && await db.get('SELECT shared_join FROM workspace_settings WHERE project_id=?',row.id);
    if (row.owner !== owner && (settings?.shared_join === 0 || await db.get('SELECT owner FROM project_member_blocks WHERE owner=? AND project_id=?',owner,row.id))) fail(403,'This project needs a personal invitation from its owner.');
    if (row.owner !== owner && !await db.get('SELECT owner FROM project_members WHERE owner=? AND project_id=?', owner, row.id)) {
      await db.run('INSERT INTO project_members (owner, project_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (owner, project_id) DO NOTHING', owner, row.id, Date.now());
      await applyJoinRole(db, row, owner);
    }
    return result({ id: row.id, role: row.owner === owner ? 'developer' : 'mediator' });
  }
  if (path === '/api/account/recover' && method === 'POST') {
    const { address, now, attempts } = await loginLimit(db, request, 'recover');
    if (attempts >= 10) return result({ error: 'Too many attempts. Try again in 10 minutes.' }, 429);
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase().slice(0, 32) : '';
    const password = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';
    const source = await db.get('SELECT owner, secret FROM developer_accounts WHERE username = ?', username);
    if (!verifyPassword(password, source?.secret)) {
      await recordAttempt(db, address, now + 600000);
      return result({ error: 'The previous username or password is incorrect.' }, 401);
    }
    if (source.owner === owner) return result({ recovered: 0 });
    if (await db.get('SELECT subject FROM account_identities WHERE owner = ?', source.owner)) {
      return result({ error: 'That account already has a connected sign-in method. Sign in with that account instead.' }, 409);
    }
    const claim = await db.get('SELECT target_owner FROM account_recoveries WHERE source_owner = ?', source.owner);
    if (claim && claim.target_owner !== owner) return result({ error: 'These workspaces have already been recovered into another account.' }, 409);
    const projects = await db.all('SELECT id FROM projects WHERE owner = ?', source.owner);
    const memberships = await db.all('SELECT project_id FROM project_members WHERE owner = ?', source.owner);
    await db.run('UPDATE projects SET owner = ? WHERE owner = ?', owner, source.owner);
    await db.run(`INSERT INTO project_members (owner, project_id, joined_at)
      SELECT ?, project_id, joined_at FROM project_members WHERE owner = ?
      ON CONFLICT (owner, project_id) DO NOTHING`, owner, source.owner);
    await db.run(`INSERT INTO project_view_controls(owner,project_id,settings) SELECT ?,project_id,settings FROM project_view_controls WHERE owner=? ON CONFLICT(owner,project_id) DO NOTHING`,owner,source.owner);
    await db.run('DELETE FROM project_members WHERE owner = ?', source.owner);
    await db.run('DELETE FROM developer_sessions WHERE owner = ?', source.owner);
    await db.run(`INSERT INTO account_recoveries (source_owner, target_owner, recovered_at) VALUES (?, ?, ?)
      ON CONFLICT (source_owner) DO NOTHING`, source.owner, owner, Date.now());
    return result({ recovered: projects.length + memberships.length });
  }
  const membership = path.match(/^\/api\/account\/projects\/([a-f0-9-]+)\/membership$/);
  if (membership && method === 'DELETE') {
    const row = await memberProject(owner, membership[1]);
    if (row.owner === owner) fail(403, 'You own this project. Use Delete project to remove it.');
    await db.run('DELETE FROM project_members WHERE owner = ? AND project_id = ?', owner, row.id);
    // Do not let a legacy project cookie silently restore a removed membership.
    const legacyToken = readCookie(request, 'relay_mediator');
    if (legacyToken) await db.run('DELETE FROM mediator_sessions WHERE token = ? AND project_id = ?', legacyToken, row.id);
    return result({});
  }
  const match = path.match(/^\/api\/account\/projects\/([a-f0-9-]+)$/);
  if (match && method === 'GET') {
    const row = await memberProject(owner, match[1]);
    return result({ project: await projectForAccount(db, await unifyStatuses(db, row), owner), role: row.owner === owner ? 'developer' : 'mediator' });
  }
  if (match && (method === 'PATCH' || method === 'DELETE')) {
    const row = await memberProject(owner, match[1]);
    if (row.owner !== owner) fail(403, 'Only the owner can rename or delete this project.');
    if (method === 'PATCH') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 80) fail(400, 'Enter a project name up to 80 characters.');
      const data = JSON.parse(row.data);
      if (body.expectedName !== data.name) fail(409, 'The project was renamed. Refresh the page and try again.');
      await db.run('UPDATE projects SET data = ? WHERE id = ?', JSON.stringify({ ...data, name }), row.id);
      return result({});
    }
    if (body.confirmationCode !== row.code) fail(400, 'Enter the project ID to confirm deletion.');
    await db.run('DELETE FROM project_members WHERE project_id = ?', row.id);
    await db.run('DELETE FROM mediator_sessions WHERE project_id = ?', row.id);
    const sources=await db.all('SELECT location FROM workspace_sources WHERE project_id=?',row.id);
    await db.run('DELETE FROM projects WHERE id = ?', row.id);
    return result({sourceCleanup:sources.map(s=>s.location)});
  }
  fail(404, 'This action is unavailable.');
}

export async function saveCurrentProject(db, request, owner, readCookie) {
  const token = readCookie(request, 'relay_mediator');
  if (!token) return;
  const current = await db.get('SELECT project_id, expires FROM mediator_sessions WHERE token = ?', token);
  if (!current || Number(current.expires) <= Date.now()) return;
  const row = await db.get('SELECT owner FROM projects WHERE id = ?', current.project_id);
  const settings=row&&await db.get('SELECT shared_join FROM workspace_settings WHERE project_id=?',current.project_id);
  const blocked=row&&await db.get('SELECT owner FROM project_member_blocks WHERE owner=? AND project_id=?',owner,current.project_id);
  if (row && row.owner !== owner && !blocked && settings?.shared_join!==0) await db.run('INSERT INTO project_members (owner, project_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (owner, project_id) DO NOTHING', owner, current.project_id, Date.now());
}
