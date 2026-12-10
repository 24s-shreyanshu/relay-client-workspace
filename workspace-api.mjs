import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { withDatabase } from './database.mjs';

const statuses = ['New', 'In progress', 'Awaiting review', 'Completed'];
const fieldTypes = ['text', 'email', 'phone', 'date', 'status'];
const defaultColumns = [
  ['client', 'Client name', 'text'], ['company', 'Company', 'text'], ['email', 'Email address', 'email'],
  ['status', 'Status', 'status'], ['date', 'Last updated', 'date'],
].map(([id, name, type]) => ({ id, name, type }));
const sampleClients = [
  ['Olivia Bennett', 'Studio North', 'olivia@studionorth.example', 'In progress', '2026-06-12'],
  ['Marcus Reed', 'Fieldwork Co.', 'marcus@fieldwork.example', 'Awaiting review', '2026-06-11'],
  ['Aisha Patel', 'Brightline Labs', 'aisha@brightline.example', 'Completed', '2026-06-10'],
  ['Noah Williams', 'Evergreen Group', 'noah@evergreen.example', 'New', '2026-06-09'],
  ['Sofia Chen', 'Tandem Creative', 'sofia@tandemcreative.example', 'In progress', '2026-06-08'],
  ['Amara Okafor', 'Common Ground', 'amara@commonground.example', 'Completed', '2026-06-07'],
  ['Leo Rivera', 'Westward Studio', 'leo@westward.example', 'Awaiting review', '2026-06-06'],
  ['Ella Brooks', 'Juniper Works', 'ella@juniper.example', 'In progress', '2026-06-05'],
];

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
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
  response.setHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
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

async function readBody(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Send JSON data.');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 64_000) fail(413, 'This request is too large.');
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

function validPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    fail(400, 'Use a password between 8 and 128 characters.');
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
  return { ...JSON.parse(row.data), id: row.id, code: row.code, hasPassword: Boolean(row.secret) };
}

async function createSample(db, owner) {
  const code = await db.get('SELECT id FROM projects WHERE code = ?', 'NS-1042')
    ? 'NS-' + randomBytes(4).toString('hex').toUpperCase() : 'NS-1042';
  const rows = sampleClients.map(values => ({
    id: randomUUID(),
    values: Object.fromEntries(defaultColumns.map((column, index) => [column.id, values[index]])),
  }));
  const data = { name: 'Northstar Onboarding', columns: defaultColumns, rows, schemaVersion: 1 };
  await db.run('INSERT INTO projects (id, owner, code, data, created_at) VALUES (?, ?, ?, ?, ?)', randomUUID(), owner, code, JSON.stringify(data), Date.now());
}

async function developer(db, request, response, bootstrap = false) {
  const token = readCookie(request, 'relay_developer');
  if (token && await db.get('SELECT token FROM developers WHERE token = ?', token)) return token;
  if (!bootstrap) fail(401, 'Reopen the developer workspace and try again.');
  const owner = issueCookie(request, response, 'relay_developer', 60 * 60 * 24 * 365);
  await db.run('INSERT INTO developers (token) VALUES (?)', owner);
  await createSample(db, owner);
  return owner;
}

async function mediatorProject(db, request) {
  const token = readCookie(request, 'relay_mediator');
  const session = token && await db.get('SELECT project_id FROM mediator_sessions WHERE token = ? AND expires > ?', token, Date.now());
  if (!session) fail(401, 'Sign in with your project ID and password.');
  return getProject(db, session.project_id);
}

async function updateData(db, project, data) {
  const serialized = JSON.stringify(data);
  await db.run('UPDATE projects SET data = ? WHERE id = ?', serialized, project.id);
  return publicProject({ ...project, data: serialized });
}

function cleanValues(input, columns) {
  if (!input || typeof input !== 'object') fail(400, 'Enter the client details.');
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
  if (!Number.isInteger(rowCount) || rowCount < 0 || rowCount > 200) fail(400, 'Choose between 0 and 200 rows.');
  const nextColumns = columns.map((column, index) => {
    const name = typeof column?.name === 'string' ? column.name.trim() : '';
    if (!name || name.length > 60 || !fieldTypes.includes(column?.type)) fail(400, 'Give each column a name and type.');
    const previous = data.columns[index];
    return { id: previous?.id || randomUUID(), name, type: previous?.type || column.type };
  });
  const rows = data.rows.slice(0, rowCount).map(row => ({
    ...row,
    values: Object.fromEntries(nextColumns.map(column => [column.id, row.values[column.id] || ''])),
  }));
  while (rows.length < rowCount) rows.push({ id: randomUUID(), values: {} });
  return updateData(db, project, { ...data, columns: nextColumns, rows, schemaVersion: data.schemaVersion + 1 });
}

async function api(db, request, response, path, body) {
  const method = request.method;

  if (path === '/api/developer/workspace' && method === 'GET') {
    const owner = await developer(db, request, response, true);
    const rows = await db.all('SELECT * FROM projects WHERE owner = ? ORDER BY ' + db.projectOrder, owner);
    return result({ projects: rows.map(publicProject) });
  }

  if (path === '/api/developer/projects' && method === 'POST') {
    const owner = await developer(db, request, response);
    const code = projectCode(body.code);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) fail(400, 'Enter a project name up to 80 characters.');
    if (!/^[A-Z0-9-]{3,32}$/.test(code)) fail(400, 'Use 3–32 letters, numbers, or hyphens for the project ID.');
    if (await db.get('SELECT id FROM projects WHERE code = ?', code)) fail(409, 'This project ID is already in use.');
    const id = randomUUID();
    const data = { name, columns: defaultColumns, rows: [], schemaVersion: 1 };
    const row = { id, owner, code, secret: passwordHash(validPassword(body.password)), data: JSON.stringify(data) };
    await db.run('INSERT INTO projects (id, owner, code, secret, data, created_at) VALUES (?, ?, ?, ?, ?, ?)', id, owner, code, row.secret, row.data, Date.now());
    return result(publicProject(row), 201);
  }

  if (path === '/api/mediator/session') {
    if (method === 'GET') return result(publicProject(await mediatorProject(db, request)));
    if (method === 'POST') {
      const forwarded = process.env.VERCEL && request.headers['x-vercel-forwarded-for'];
      const address = hashToken(typeof forwarded === 'string' ? forwarded : request.socket.remoteAddress || 'unknown');
      const now = Date.now();
      await db.run('DELETE FROM login_limits WHERE expires <= ?', now);
      const failure = await db.get('SELECT attempts FROM login_limits WHERE address = ?', address);
      if (failure?.attempts >= 20) return result({ error: 'Too many attempts. Try again in a minute.' }, 429);
      const code = projectCode(body.code).slice(0, 32);
      const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';
      const project = await db.get('SELECT * FROM projects WHERE code = ?', code);
      if (!verifyPassword(password, project?.secret)) {
        await db.run(`INSERT INTO login_limits (address, attempts, expires) VALUES (?, 1, ?)
          ON CONFLICT (address) DO UPDATE SET attempts = login_limits.attempts + 1`, address, now + 60_000);
        return result({ error: 'That project ID or password is incorrect.' }, 401);
      }
      const duration = 60 * 60 * 12;
      const token = issueCookie(request, response, 'relay_mediator', duration);
      await db.run('DELETE FROM mediator_sessions WHERE expires <= ?', now);
      await db.run('INSERT INTO mediator_sessions (token, project_id, expires) VALUES (?, ?, ?)', token, project.id, now + duration * 1000);
      return result(publicProject(project));
    }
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
  const project = role === 'developer' ? await getProject(db, projectId) : await mediatorProject(db, request);
  if (!project || project.id !== projectId || (role === 'developer' && project.owner !== await developer(db, request, response))) {
    fail(404, 'Project not found.');
  }

  if (action === 'layout' && method === 'PUT' && role === 'developer') return result(await changeTable(db, project, body));
  if (action === 'password' && method === 'PUT' && role === 'developer') {
    const secret = passwordHash(validPassword(body.password));
    await db.run('UPDATE projects SET secret = ? WHERE id = ?', secret, project.id);
    await db.run('DELETE FROM mediator_sessions WHERE project_id = ?', project.id);
    return result(publicProject({ ...project, secret }));
  }

  if (action === 'rows') {
    const data = JSON.parse(project.data);
    if (body.schemaVersion !== data.schemaVersion) fail(409, 'The table layout changed. Reload the workspace and try again.');
    if (method === 'PATCH' && rowId) {
      const row = data.rows.find(item => item.id === rowId);
      if (!row) fail(404, 'This client record is no longer in the table.');
      if (body.rowVersion !== (row.version || 0)) fail(409, 'Someone updated this record. Reload the workspace to see their changes.');
      row.values = cleanValues(body.values, data.columns);
      row.version = (row.version || 0) + 1;
    } else if (method === 'POST' && role === 'developer' && !rowId) {
      if (data.rows.length >= 200) fail(400, 'This table is full.');
      data.rows.push({ id: randomUUID(), values: cleanValues(body.values, data.columns) });
      data.rowsVersion = (data.rowsVersion || 0) + 1;
    } else if (method === 'PUT' && role === 'developer' && !rowId && Array.isArray(body.ids)) {
      const remaining = data.rows.filter(row => !body.ids.includes(row.id));
      if (remaining.length !== data.rows.length) data.rowsVersion = (data.rowsVersion || 0) + 1;
      data.rows = remaining;
    } else {
      fail(403, 'This action requires developer access.');
    }
    return result(await updateData(db, project, data));
  }
  fail(403, 'This action requires developer access.');
}

export default async function handleApi(request, response) {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(request.url, 'http://localhost');
    const rewrittenPath = url.pathname === '/api/relay' && url.searchParams.get('relayPath');
    const path = rewrittenPath ? '/api/' + rewrittenPath : url.pathname;
    const { method } = request;
    if (!['GET', 'POST', 'PATCH', 'PUT'].includes(method)) fail(405, 'This action is unavailable.');
    if (method !== 'GET' && request.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Open Relay to make this change.');
    const body = method === 'GET' ? null : await readBody(request);
    const write = method !== 'GET' || path === '/api/developer/workspace';
    const { status, data } = await withDatabase(db => {
      response.removeHeader('Set-Cookie');
      return api(db, request, response, path, body);
    }, write);
    response.statusCode = status;
    response.end(JSON.stringify(data));
  } catch (error) {
    if (!error.status) console.error('Relay API error', error.code || error.message);
    response.removeHeader('Set-Cookie');
    response.statusCode = error.status || 500;
    response.end(JSON.stringify({ error: error.status ? error.message : 'Something went wrong. Try again.' }));
  }
}
