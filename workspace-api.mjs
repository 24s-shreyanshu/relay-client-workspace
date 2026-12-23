import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { withDatabase } from './database.mjs';
import { handleAccountApi, saveCurrentProject } from './accounts.mjs';
import { handleFeatures, handleInvites, propose, revision, validateRecordAccess } from './workspace-features.mjs';
import { cleanupSourceFiles } from './workspace-imports.mjs';
import { handlePlanning } from './workspace-planning.mjs';
import { identityConfig } from './identity.mjs';
import { recordWorkspaceChange, handleWorkspaceControls } from './workspace-controls.mjs';
import { addsLeads, allStatuses as statuses, canEditProject, closingStatuses, editAccessForAccount, manages, maxRows, projectForAccount, roleFor } from './workspace-access.mjs';
import { statusColumn, unifyStatuses } from './workspace-leads.mjs';

const fieldTypes = ['text', 'email', 'phone', 'date', 'status'];
const defaultColumns = [
  ['client', 'Client name', 'text'], ['company', 'Company', 'text'], ['email', 'Email address', 'email'],
  ['status', 'Status', 'status'], ['date', 'Last updated', 'date'],
].map(([id, name, type]) => ({ id, name, type }));
const developerCookie = 'relay_developer_session';
const sessionDuration = 60 * 60 * 24 * 30;
const renewalWindow = 60 * 60 * 24;

function fail(status, message, code) {
  throw Object.assign(new Error(message), { status, code });
}

function result(data, status = 200) {
  return { data, status };
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function readCookie(request, name) {
  const prefix = name + '=';
  const value = (request.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(prefix))?.slice(prefix.length);
  return /^[a-f0-9]{64}$/.test(value || '') ? hashToken(value) : null;
}

function setCookie(request, response, name, value, maxAge) {
  const secure = process.env.VERCEL || request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
  response.appendHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}

function issueCookie(request, response, name, maxAge) {
  const token = randomBytes(32).toString('hex');
  setCookie(request, response, name, token, maxAge);
  return hashToken(token);
}

function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

const dummyHash = passwordHash(randomUUID());

function verifyPassword(password, secret) {
  const stored = secret || dummyHash;
  const computed = passwordHash(password, stored.split(':')[0]);
  return timingSafeEqual(Buffer.from(stored), Buffer.from(computed)) && Boolean(secret);
}

async function readBody(request, path) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Send JSON data.');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > (/^\/api\/workspaces\/[a-f0-9-]+\/(?:imports\/(preview|commit)|planning\/files|planning\/tasks\/import)$/.test(path) ? 3_200_000 : /^\/api\/workspaces\/[a-f0-9-]+\/control\//.test(path) ? 400_000 : 64_000)) fail(413, 'This request is too large.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    fail(400, 'Enter valid information and try again.');
  }
}

function validPassword(password, minimum = 8) {
  if (typeof password !== 'string' || password.length < minimum || password.length > 128) {
    fail(400, `Use a password between ${minimum} and 128 characters.`);
  }
  return password;
}

function projectCode(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function getProject(db, id) {
  return db.get('SELECT * FROM projects WHERE id = ?', id);
}

function publicProject(row) {
  return { ...JSON.parse(row.data), id: row.id, code: row.code, hasPassword: Boolean(row.secret), role: 'owner' };
}

async function developer(db, request) {
  const session = await authenticatedSession(db, request, developerCookie, 'developer_sessions');
  return session.owner;
}

async function googleAccount(db, request) {
  const owner = await developer(db, request);
  const proof = await db.get(`SELECT google_sessions.subject FROM google_sessions
    JOIN account_identities ON account_identities.subject = google_sessions.subject
    WHERE google_sessions.token = ? AND account_identities.owner = ? AND account_identities.provider = ?`, readCookie(request, developerCookie), owner, 'google.com');
  if (!proof) fail(401, 'Sign in with Google to continue.', 'google_signin_required');
  return owner;
}

async function authenticatedSession(db, request, cookie, table) {
  const token = readCookie(request, cookie);
  if (!token) fail(401, 'Sign in to continue.', 'authentication_required');
  const session = await db.get('SELECT * FROM ' + table + ' WHERE token = ?', token);
  const now = Date.now();
  if (!session || Number(session.expires) <= now) {
    fail(401, 'Your session has expired. Sign in again to continue.', 'session_expired');
  }
  if (Number(session.expires) - now < (sessionDuration - renewalWindow) * 1000) {
    await db.run('UPDATE ' + table + ' SET expires = ? WHERE token = ?', now + sessionDuration * 1000, token);
    request.renewedSessionCookie = { name: cookie, duration: sessionDuration };
  }
  return session;
}

function usernameFrom(body) {
  return typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
}

async function startDeveloperSession(db, request, response, owner) {
  // A new session replaces any renewal scheduled for the old cookie during identity linking.
  request.renewedSessionCookie = null;
  const now = Date.now();
  const duration = sessionDuration;
  const existing = readCookie(request, developerCookie);
  if (existing) await db.run('DELETE FROM developer_sessions WHERE token = ?', existing);
  await db.run('DELETE FROM developer_sessions WHERE expires <= ?', now);
  const token = issueCookie(request, response, developerCookie, duration);
  await db.run('INSERT INTO developer_sessions (token, owner, expires) VALUES (?, ?, ?)', token, owner, now + duration * 1000);
  return token;
}

async function loginLimit(db, request, scope) {
  const forwarded = process.env.VERCEL && request.headers['x-vercel-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded : request.socket.remoteAddress || 'unknown';
  const address = hashToken(scope + ':' + ip);
  const now = Date.now();
  await db.run('DELETE FROM login_limits WHERE expires <= ?', now);
  const entry = await db.get('SELECT attempts FROM login_limits WHERE address = ?', address);
  return { address, now, attempts: entry?.attempts || 0 };
}

function recordAttempt(db, address, expires) {
  return db.run(`INSERT INTO login_limits (address, attempts, expires) VALUES (?, 1, ?)
    ON CONFLICT (address) DO UPDATE SET attempts = login_limits.attempts + 1`, address, expires);
}

async function registerDeveloper(db, request, response, body) {
  const username = usernameFrom(body);
  if (!/^[a-z0-9][a-z0-9 ._-]{2,31}$/.test(username)) {
    fail(400, 'Use 3–32 letters, numbers, spaces, dots, underscores, or hyphens. Start with a letter or number.');
  }
  const password = validPassword(body.password, 12);
  const { address, now, attempts } = await loginLimit(db, request, 'register');
  if (attempts >= 5) return result({ error: 'Too many attempts. Try again in 10 minutes.' }, 429);
  await recordAttempt(db, address, now + 600_000);
  if (await db.get('SELECT owner FROM developer_accounts WHERE username = ?', username)) {
    return result({ error: 'That username is already in use.' }, 409);
  }

  // A legacy cookie can claim its existing workspace once. It can never open the developer API.
  const legacy = readCookie(request, 'relay_developer');
  const claimed = legacy && await db.get(`SELECT token FROM developers WHERE token = ?
    AND NOT EXISTS (SELECT 1 FROM developer_accounts WHERE owner = developers.token)`, legacy);
  const owner = claimed?.token || randomUUID();
  if (claimed) setCookie(request, response, 'relay_developer', '', 0);
  else await db.run('INSERT INTO developers (token) VALUES (?)', owner);
  await db.run('INSERT INTO developer_accounts (username, owner, secret) VALUES (?, ?, ?)', username, owner, passwordHash(password));
  await startDeveloperSession(db, request, response, owner);
  await saveCurrentProject(db, request, owner, readCookie);
  return result({}, 201);
}

async function signInDeveloper(db, request, response, body) {
  const { address, now, attempts } = await loginLimit(db, request, 'developer');
  if (attempts >= 20) return result({ error: 'Too many attempts. Try again in a minute.' }, 429);
  const username = usernameFrom(body).slice(0, 32);
  const password = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';
  const account = await db.get('SELECT owner, secret FROM developer_accounts WHERE username = ?', username);
  if (!verifyPassword(password, account?.secret)) {
    await recordAttempt(db, address, now + 60_000);
    return result({ error: 'That username or password is incorrect.' }, 401);
  }
  await startDeveloperSession(db, request, response, account.owner);
  await saveCurrentProject(db, request, account.owner, readCookie);
  return result({});
}

async function mediatorProject(db, request, projectId) {
  const owner = await googleAccount(db, request);
  if (!projectId) fail(400, 'Choose a project from your account.');
  const row = await getProject(db, projectId);
  const membership = row && await db.get('SELECT owner FROM project_members WHERE owner = ? AND project_id = ?', owner, projectId);
  if (!row || row.owner !== owner && !membership) fail(404, 'Project not found.');
  return row;
}

async function updateData(db, project, data) {
  const serialized = JSON.stringify(data);
  await db.run('UPDATE projects SET data = ? WHERE id = ?', serialized, project.id);
  return { ...publicProject({ ...project, data: serialized }), canEdit: true };
}

function cleanValues(input, columns) {
  if (!input || typeof input !== 'object') fail(400, 'Enter the lead details.');
  return Object.fromEntries(columns.map(column => {
    const value = typeof input[column.id] === 'string' ? input[column.id].trim() : '';
    if (value.length > 500) fail(400, 'Keep each field under 500 characters.');
    if (column.type === 'status' && value && !statuses.includes(value)) fail(400, 'Choose a valid status.');
    if (column.type === 'date' && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(400, 'Enter a valid date.');
    return [column.id, value];
  }));
}

function changeTable(db, project, body) {
  const data = JSON.parse(project.data);
  const { columns, rowCount, schemaVersion, rowsVersion } = body;
  if (schemaVersion !== data.schemaVersion) fail(409, 'The table layout changed. Reload the workspace and try again.');
  if (rowsVersion !== (data.rowsVersion || 0)) fail(409, 'Rows were added or removed. Reload the workspace and try again.');
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 20) fail(400, 'Choose between 1 and 20 columns.');
  if (!Number.isInteger(rowCount) || rowCount < 0 || rowCount > maxRows) fail(400, `Choose between 0 and ${maxRows} rows.`);
  const nextColumns = columns.map((column, index) => {
    const name = typeof column?.name === 'string' ? column.name.trim() : '';
    if (!name || name.length > 60 || !fieldTypes.includes(column?.type)) fail(400, 'Give each column a name and type.');
    const previous = data.columns[index];
    return { id: previous?.id || randomUUID(), name, type: column.type };
  });
  for (const [index, column] of nextColumns.entries()) {
    if (!data.columns[index] || data.columns[index].type === column.type) continue;
    for (const [rowIndex, row] of data.rows.slice(0, rowCount).entries()) {
      const value = row.values[column.id] || '';
      if (!value) continue;
      const compatible = compatibleFieldValue(value, column.type);
      if (!compatible) {
        fail(400, `Row ${rowIndex + 1} in “${column.name}” does not match the ${column.type} type. Update that value first, then change the field type.`);
      }
    }
  }
  const rows = data.rows.slice(0, rowCount).map(row => ({
    ...row,
    values: Object.fromEntries(nextColumns.map(column => [column.id, row.values[column.id] || ''])),
  }));
  while (rows.length < rowCount) rows.push({ id: randomUUID(), values: {} });
  return updateData(db, project, { ...data, columns: nextColumns, rows, schemaVersion: data.schemaVersion + 1 });
}

function compatibleFieldValue(value, type) {
  if (type === 'status') return statuses.includes(value);
  if (type === 'email') return /^[^\s@]+@[^\s@]+$/.test(value);
  if (type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  return true;
}

async function api(db, request, response, path, body) {
  const method = request.method;

  { const planning = await handlePlanning(db,request,path,body,{googleAccount,result});if(planning)return planning; }
  if (path.startsWith('/api/workspaces/')) { const feature = await handleFeatures(db, request, path, body, { googleAccount, fail, result }); if (feature) return feature; }
  if (path.startsWith('/api/account/invitations/')) { const invitation = await handleInvites(db, request, path, body, { googleAccount, fail, result }); if (invitation) return invitation; }
  if (path.startsWith('/api/workspaces/')) return handleWorkspaceControls(db, request, path, body, { googleAccount, readCookie, fail, result });

  if (path === '/api/account/register' && method === 'POST') return registerDeveloper(db, request, response, body);
  if (path === '/api/account/session' && method === 'POST') return signInDeveloper(db, request, response, body);
  if (path === '/api/account/sign-out' && method === 'POST') {
    for (const [cookie, table] of [[developerCookie, 'developer_sessions'], ['relay_mediator', 'mediator_sessions']]) {
      const token = readCookie(request, cookie);
      if (token) await db.run('DELETE FROM ' + table + ' WHERE token = ?', token);
      setCookie(request, response, cookie, '', 0);
    }
    return result({});
  }
  if (path.startsWith('/api/account/')) return handleAccountApi(db, request, response, path, body, { fail, result, developer, googleAccount, readCookie, publicProject, passwordHash, startDeveloperSession, loginLimit, recordAttempt, verifyPassword });

  if (path === '/api/developer/register' && method === 'POST') return registerDeveloper(db, request, response, body);
  if (path === '/api/developer/session' && method === 'POST') return signInDeveloper(db, request, response, body);
  if (path === '/api/developer/sign-out' && method === 'POST') {
    const token = readCookie(request, developerCookie);
    if (token) await db.run('DELETE FROM developer_sessions WHERE token = ?', token);
    setCookie(request, response, developerCookie, '', 0);
    return result({});
  }

  if (path === '/api/developer/workspace' && method === 'GET') {
    const owner = await googleAccount(db, request);
    const rows = await db.all('SELECT * FROM projects WHERE owner = ? ORDER BY ' + db.projectOrder, owner);
    const waiting = new Set((await db.all(`SELECT DISTINCT w.project_id FROM lead_workflows w JOIN projects p ON p.id=w.project_id WHERE p.owner=? AND w.payload NOT LIKE '%"unified":true%'`, owner)).map(entry => entry.project_id));
    const projects = [];
    for (const row of rows) projects.push(publicProject(waiting.has(row.id) ? await unifyStatuses(db, row) : row));
    return result({ projects });
  }

  if (path === '/api/developer/projects' && method === 'POST') {
    const owner = await googleAccount(db, request);
    const code = projectCode(body.code);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) fail(400, 'Enter a project name up to 80 characters.');
    if (!/^[A-Z0-9-]{3,32}$/.test(code)) fail(400, 'Use 3–32 letters, numbers, or hyphens for the project ID.');
    if (await db.get('SELECT id FROM projects WHERE code = ?', code)) fail(409, 'This project ID is already in use.');
    if (body.joinRole !== undefined && !['viewer', 'member'].includes(body.joinRole)) fail(400, 'Choose what people can do when they join.');
    const id = randomUUID();
    const data = { name, columns: defaultColumns, rows: [], schemaVersion: 1 };
    const row = { id, owner, code, secret: passwordHash(validPassword(body.password)), data: JSON.stringify(data) };
    await db.run('INSERT INTO projects (id, owner, code, secret, data, created_at) VALUES (?, ?, ?, ?, ?, ?)', id, owner, code, row.secret, row.data, Date.now());
    if (body.joinRole) await db.run('INSERT INTO workspace_options (project_id, join_role) VALUES (?, ?)', id, body.joinRole);
    return result(publicProject(row), 201);
  }

  if (path === '/api/mediator/session') {
    if (method === 'GET') {
      const row = await mediatorProject(db, request, new URL(request.url, 'http://localhost').searchParams.get('projectId'));
      return result(await projectForAccount(db, await unifyStatuses(db, row), await googleAccount(db, request)));
    }
    if (method === 'POST') fail(401, 'Sign in with Google first, then join the workspace.', 'google_signin_required');
  }

  if (path === '/api/mediator/sign-out' && method === 'POST') {
    const token = readCookie(request, 'relay_mediator');
    if (token) await db.run('DELETE FROM mediator_sessions WHERE token = ?', token);
    setCookie(request, response, 'relay_mediator', '', 0);
    return result({});
  }

  if (!body) fail(404, 'This action is unavailable.');
  const route = path.match(/^\/api\/(developer|mediator)\/projects\/([a-f0-9-]+)\/(layout|password|rows)(?:\/([a-f0-9-]+))?$/);
  if (!route) fail(404, 'This action is unavailable.');
  const [, role, projectId, action, rowId] = route;
  const actor = await googleAccount(db, request);
  const owner = role === 'developer' ? actor : null;
  const project = role === 'developer' ? await getProject(db, projectId) : await mediatorProject(db, request, projectId);
  if (!project || project.id !== projectId || (owner && project.owner !== owner)) {
    fail(404, 'Project not found.');
  }

  const access = await roleFor(db, project, actor);
  if (action === 'layout' && method === 'PUT' && manages(access)) {
    const { id } = await changeTable(db, project, body);
    return result(await projectForAccount(db, await getProject(db, id), actor));
  }
  if (action === 'password' && method === 'PUT' && access === 'owner') {
    const secret = passwordHash(validPassword(body.password));
    await db.run('UPDATE projects SET secret = ? WHERE id = ?', secret, project.id);
    await db.run('DELETE FROM mediator_sessions WHERE project_id = ?', project.id);
    await db.run('DELETE FROM project_members WHERE project_id = ?', project.id);
    return result(publicProject({ ...project, secret }));
  }

  if (action === 'rows') {
    if (!await canEditProject(db, project, actor, access)) fail(403, 'You can view this project but not change leads. Ask the owner to make you a Member.', 'edit_permission_required');
    const data = JSON.parse(project.data);
    if (body.schemaVersion !== data.schemaVersion) fail(409, 'The table layout changed. Reload the workspace and try again.');
    if (method === 'PATCH' && rowId) {
      const row = data.rows.find(item => item.id === rowId);
      if (!row) fail(404, 'This lead is no longer in the table.');
      if (body.rowVersion !== (row.version || 0)) fail(409, 'Someone just updated this lead. Reload the page to see their changes.');
      let limits;
      if (!manages(access)) {
        limits = await editAccessForAccount(db, project, actor, access);
        if (limits.editableRowIds !== null && !limits.editableRowIds.includes(row.id)) fail(403, 'You cannot edit this lead. Ask the owner to update your access.', 'edit_scope_required');
        if (!body.values || typeof body.values !== 'object' || Array.isArray(body.values)) fail(400, 'Enter the lead details.');
      }
      const values = cleanValues(limits ? { ...row.values, ...body.values } : body.values, data.columns);
      const changes = data.columns.filter(column => (row.values[column.id] || '') !== values[column.id])
        .map(column => ({ id: column.id, field: column.name, before: row.values[column.id] || '', after: values[column.id] }));
      if (limits && data.columns.some(column => (row.values[column.id] || '') !== values[column.id] && !limits.editableColumnIds.includes(column.id))) fail(403, 'You cannot edit one of these columns. Ask the owner to update your access.', 'edit_scope_required');
      if (limits) {
        limits = await validateRecordAccess(db, project, actor, row, changes);
        const statusId = statusColumn(data)?.id;
        const closing = access === 'custom' && changes.some(c => c.id === statusId && closingStatuses.includes(c.after));
        if (changes.length && (body.suggest === true || closing || changes.some(c => limits.reviewColumnIds.includes(c.id)))) {
          const visible=await projectForAccount(db,project,actor);
          await propose(db, project, actor, body, {kind:'record',rowId:row.id,label:visible.rows.find(r=>r.id===row.id)?.values[visible.columns[0]?.id]||'Lead',schemaVersion:data.schemaVersion,baseVersion:row.version||0,changes});
          return result({ ...visible, suggestionPending:true },202);
        }
      }
      await revision(db,project,actor,row.id,changes,data);
      if (changes.length) await recordWorkspaceChange(db, project.id, actor, 'record_updated', row.values[data.columns[0].id] || 'Lead', changes.map(({id,...change})=>change));
      row.values = values;
      row.version = (row.version || 0) + 1;
    } else if (method === 'POST' && addsLeads(access) && !rowId) {
      if (data.rows.length >= maxRows) fail(400, `This table is full. A project holds up to ${maxRows} leads.`);
      data.rows.push({ id: randomUUID(), values: cleanValues(body.values, data.columns) });
      data.rowsVersion = (data.rowsVersion || 0) + 1;
      await recordWorkspaceChange(db, project.id, actor, 'leads_added', data.rows.at(-1).values[data.columns[0].id] || 'a lead');
    } else if (method === 'PUT' && manages(access) && !rowId && Array.isArray(body.ids)) {
      const remaining = data.rows.filter(row => !body.ids.includes(row.id));
      const removed = data.rows.length - remaining.length;
      if (removed) {
        data.rowsVersion = (data.rowsVersion || 0) + 1;
        await recordWorkspaceChange(db, project.id, actor, 'leads_deleted', removed + (removed === 1 ? ' lead' : ' leads'));
      }
      data.rows = remaining;
    } else {
      fail(403, 'Only the owner or an admin can do this.');
    }
    await updateData(db, project, data);
    return result(await projectForAccount(db, { ...project, data: JSON.stringify(data) }, actor));
  }
  fail(403, 'Only the owner or an admin can do this.');
}

export default async function handleApi(request, response) {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(request.url, 'http://localhost');
    const rewrittenPath = url.pathname === '/api/relay' && url.searchParams.get('relayPath');
    const path = rewrittenPath ? '/api/' + rewrittenPath : url.pathname;
    const { method } = request;
    if (!['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) fail(405, 'This action is unavailable.');
    if (method !== 'GET' && request.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Open WorkManaGVi to make this change.');
    if (method === 'GET' && path === '/api/developer/workspace' && !readCookie(request, developerCookie)) {
      fail(401, 'Sign in to your developer account.');
    }
    if (method === 'GET' && path === '/api/account/config') {
      response.statusCode = 200;
      return response.end(JSON.stringify(identityConfig()));
    }
    const body = method === 'GET' ? null : await readBody(request, path);
    const write = method !== 'GET' || path === '/api/developer/workspace' || path === '/api/mediator/session' || path.startsWith('/api/account/') || path.startsWith('/api/workspaces/');
    const { status, data } = await withDatabase(db => {
      response.removeHeader('Set-Cookie');
      request.renewedSessionCookie = null;
      return api(db, request, response, path, body);
    }, write);
    if (request.renewedSessionCookie) {
      const { name, duration } = request.renewedSessionCookie;
      const prefix = name + '=';
      const rawToken = (request.headers.cookie || '').split(';').map(part => part.trim())
        .find(part => part.startsWith(prefix))?.slice(prefix.length);
      setCookie(request, response, name, rawToken, duration);
    }
    if (data?.sourceCleanup) { await cleanupSourceFiles(data.sourceCleanup); delete data.sourceCleanup; }
    response.statusCode = status;
    response.end(JSON.stringify(data));
  } catch (error) {
    if (!error.status) console.error('WorkManaGVi API error', error.code || error.message);
    response.removeHeader('Set-Cookie');
    response.statusCode = error.status || 500;
    response.end(JSON.stringify({
      error: error.status ? error.message : 'Something went wrong. Try again.',
      ...(error.status && error.code && { code: error.code }),
    }));
  }
}
