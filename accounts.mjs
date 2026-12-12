import { randomUUID } from 'node:crypto';
import { verifyIdentity } from './identity.mjs';

export async function handleAccountApi(db, request, response, path, body, auth) {
  const { fail, result, developer, readCookie, publicProject, passwordHash, startDeveloperSession, loginLimit, recordAttempt, verifyPassword } = auth;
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
    const existing = await db.get('SELECT owner FROM account_identities WHERE subject = ?', identity.subject);
    if (linkOwner && existing && existing.owner !== linkOwner) return result({ error: 'This sign-in already belongs to another ScopeGivi account. Sign in to that account to view its workspaces.' }, 409);
    let owner = existing?.owner || linkOwner;
    if (!owner) {
      owner = randomUUID();
      await db.run('INSERT INTO developers (token) VALUES (?)', owner);
      await db.run('INSERT INTO developer_accounts (username, owner, secret) VALUES (?, ?, ?)', 'member-' + randomUUID().replaceAll('-', '').slice(0, 24), owner, passwordHash(randomUUID() + randomUUID()));
    }
    await db.run(`INSERT INTO account_identities (subject, owner, provider, email, phone, display_name) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (subject) DO UPDATE SET provider = excluded.provider, email = excluded.email, phone = excluded.phone, display_name = excluded.display_name`,
      identity.subject, owner, identity.provider, identity.email, identity.phone, identity.name);
    await startDeveloperSession(db, request, response, owner);
    await saveCurrentProject(db, request, owner, readCookie);
    return result({});
  }

  if (!path.startsWith('/api/account/')) return null;
  const owner = await developer(db, request);
  if (path === '/api/account/session' && method === 'GET') {
    const account = await db.get('SELECT username FROM developer_accounts WHERE owner = ?', owner);
    const identities = await db.all('SELECT provider, email, phone, display_name FROM account_identities WHERE owner = ?', owner);
    return result({ username: account.username, identities });
  }
  if (path === '/api/account/workspaces' && method === 'GET') {
    const owned = await db.all('SELECT * FROM projects WHERE owner = ? ORDER BY ' + db.projectOrder, owner);
    const joined = await db.all('SELECT projects.* FROM projects JOIN project_members ON project_members.project_id = projects.id WHERE project_members.owner = ? AND projects.owner <> ? ORDER BY project_members.joined_at DESC', owner, owner);
    return result({ workspaces: [...owned.map(row => ({ row, role: 'developer' })), ...joined.map(row => ({ row, role: 'mediator' }))].map(({ row, role }) => {
      const data = JSON.parse(row.data);
      return { id: row.id, code: row.code, name: data.name, role, recordCount: data.rows.length };
    }) });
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
    if (row.owner !== owner) await db.run('INSERT INTO project_members (owner, project_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (owner, project_id) DO NOTHING', owner, row.id, Date.now());
    return result({ id: row.id, role: row.owner === owner ? 'developer' : 'mediator' });
  }
  const match = path.match(/^\/api\/account\/projects\/([a-f0-9-]+)$/);
  if (match && method === 'GET') {
    const row = await memberProject(owner, match[1]);
    return result({ project: publicProject(row), role: row.owner === owner ? 'developer' : 'mediator' });
  }
  fail(404, 'This action is unavailable.');
}

export async function saveCurrentProject(db, request, owner, readCookie) {
  const token = readCookie(request, 'relay_mediator');
  if (!token) return;
  const current = await db.get('SELECT project_id, expires FROM mediator_sessions WHERE token = ?', token);
  if (!current || Number(current.expires) <= Date.now()) return;
  const row = await db.get('SELECT owner FROM projects WHERE id = ?', current.project_id);
  if (row && row.owner !== owner) await db.run('INSERT INTO project_members (owner, project_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (owner, project_id) DO NOTHING', owner, current.project_id, Date.now());
}
