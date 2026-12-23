import { mkdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import pg from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS developers (token TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS developer_accounts (
    username TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL REFERENCES developers(token), secret TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS developer_sessions (
    token TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES developer_accounts(owner), expires BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES developers(token),
    code TEXT UNIQUE NOT NULL, secret TEXT, data TEXT NOT NULL,
    created_at BIGINT NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS mediator_sessions (
    token TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), expires BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS account_identities (
    subject TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES developer_accounts(owner),
    provider TEXT NOT NULL, email TEXT, phone TEXT, display_name TEXT
  );
  CREATE TABLE IF NOT EXISTS google_sessions (
    token TEXT PRIMARY KEY REFERENCES developer_sessions(token) ON DELETE CASCADE,
    subject TEXT NOT NULL REFERENCES account_identities(subject), verified_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS account_recoveries (
    source_owner TEXT PRIMARY KEY REFERENCES developer_accounts(owner),
    target_owner TEXT NOT NULL REFERENCES developer_accounts(owner), recovered_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS project_members (
    owner TEXT NOT NULL REFERENCES developer_accounts(owner), project_id TEXT NOT NULL REFERENCES projects(id),
    joined_at BIGINT NOT NULL, PRIMARY KEY (owner, project_id)
  );
  CREATE INDEX IF NOT EXISTS project_members_owner ON project_members (owner);
  CREATE TABLE IF NOT EXISTS project_edit_permissions (
    owner TEXT NOT NULL, project_id TEXT NOT NULL, can_edit INTEGER NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL, PRIMARY KEY (owner, project_id),
    FOREIGN KEY (owner, project_id) REFERENCES project_members(owner, project_id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS workspace_presence (
    token TEXT NOT NULL REFERENCES google_sessions(token) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    tab_id TEXT NOT NULL, last_seen BIGINT NOT NULL, last_active BIGINT NOT NULL, sequence BIGINT NOT NULL,
    PRIMARY KEY (token, project_id, tab_id)
  );
  CREATE TABLE IF NOT EXISTS project_edit_controls (
    owner TEXT NOT NULL, project_id TEXT NOT NULL, column_ids TEXT,
    row_mode TEXT NOT NULL, row_ids TEXT NOT NULL, revision TEXT NOT NULL,
    PRIMARY KEY (owner, project_id),
    FOREIGN KEY (owner, project_id) REFERENCES project_members(owner, project_id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS workspace_presence_project ON workspace_presence (project_id);
  CREATE TABLE IF NOT EXISTS workspace_changes (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    actor TEXT NOT NULL REFERENCES developer_accounts(owner), kind TEXT NOT NULL,
    label TEXT NOT NULL, details TEXT NOT NULL, created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_changes_project ON workspace_changes (project_id, created_at);
  CREATE TABLE IF NOT EXISTS login_limits (
    address TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspace_settings (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, shared_join INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS project_view_controls (
    owner TEXT NOT NULL REFERENCES developer_accounts(owner), project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    settings TEXT NOT NULL, PRIMARY KEY (owner, project_id)
  );
  CREATE TABLE IF NOT EXISTS project_review_controls (
    owner TEXT NOT NULL, project_id TEXT NOT NULL, settings TEXT NOT NULL,
    PRIMARY KEY (owner, project_id), FOREIGN KEY (owner, project_id) REFERENCES project_members(owner, project_id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS workspace_invitations (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL, email TEXT NOT NULL, expires BIGINT NOT NULL,
    state TEXT NOT NULL, initial_view TEXT NOT NULL, accepted_by TEXT, created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS project_member_blocks (
    owner TEXT NOT NULL REFERENCES developer_accounts(owner), project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    PRIMARY KEY(owner, project_id)
  );
  CREATE TABLE IF NOT EXISTS change_requests (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    actor TEXT NOT NULL REFERENCES developer_accounts(owner), payload TEXT NOT NULL, state TEXT NOT NULL,
    revision TEXT NOT NULL, created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS record_revisions (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    actor TEXT NOT NULL REFERENCES developer_accounts(owner), payload TEXT NOT NULL, reverted INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS lead_workflows (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, row_id TEXT NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY(project_id, row_id)
  );
  CREATE TABLE IF NOT EXISTS workspace_sources (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    filename TEXT NOT NULL, mime TEXT NOT NULL, digest TEXT NOT NULL, location TEXT NOT NULL, size INTEGER NOT NULL,
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspace_imports (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    summary TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS project_planning (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS project_roles (
    owner TEXT NOT NULL, project_id TEXT NOT NULL, role TEXT NOT NULL, updated_at BIGINT NOT NULL,
    PRIMARY KEY (owner, project_id),
    FOREIGN KEY (owner, project_id) REFERENCES project_members(owner, project_id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS workspace_options (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, join_role TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspace_invitation_roles (
    invitation_id TEXT PRIMARY KEY REFERENCES workspace_invitations(id) ON DELETE CASCADE, role TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS projects_owner ON projects (owner);
  CREATE INDEX IF NOT EXISTS developer_sessions_expires ON developer_sessions (expires);
  CREATE INDEX IF NOT EXISTS mediator_sessions_project ON mediator_sessions (project_id);
  CREATE INDEX IF NOT EXISTS mediator_sessions_expires ON mediator_sessions (expires);
  CREATE INDEX IF NOT EXISTS login_limits_expires ON login_limits (expires);
`;

function postgresQueries(client) {
  function query(sql, ...values) {
    let index = 0;
    return client.query(sql.replace(/\?/g, () => '$' + ++index), values);
  }
  return {
    get: async (sql, ...values) => (await query(sql, ...values)).rows[0],
    all: async (sql, ...values) => (await query(sql, ...values)).rows,
    run: query,
    projectOrder: 'created_at DESC, id DESC',
  };
}

async function postgresTransaction(pool, task) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // The prototype stores each table as one document. Serialize mutations so concurrent functions cannot overwrite each other.
    await client.query('SELECT pg_advisory_xact_lock(1947201501)');
    const result = await task(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function postgresDatabase(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 4, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000, allowExitOnIdle: true });
  pool.on('error', error => console.error('Idle PostgreSQL connection failed', error.code || error.name));
  try {
    await postgresTransaction(pool, client => client.query(schema));
  } catch (error) {
    await pool.end();
    throw error;
  }
  return (task, write) => write
    ? postgresTransaction(pool, client => task(postgresQueries(client)))
    : task(postgresQueries(pool));
}

function initializeSqlite(sqlite) {
  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  sqlite.exec(schema);
  if (!sqlite.prepare('PRAGMA table_info(projects)').all().some(column => column.name === 'created_at')) {
    sqlite.exec('ALTER TABLE projects ADD COLUMN created_at BIGINT NOT NULL DEFAULT 0');
  }
}

function sqliteQueries(sqlite) {
  return {
    get: (sql, ...values) => sqlite.prepare(sql).get(...values),
    all: (sql, ...values) => sqlite.prepare(sql).all(...values),
    run: (sql, ...values) => sqlite.prepare(sql).run(...values),
    projectOrder: 'rowid DESC',
  };
}

async function sqliteDatabase() {
  const { DatabaseSync } = await import('node:sqlite');
  const dataDir = resolve(process.env.RELAY_DATA_DIR || join(import.meta.dirname, 'work'));
  mkdirSync(dataDir, { recursive: true });
  const sqlite = new DatabaseSync(join(dataDir, 'relay.sqlite'));
  sqlite.exec('PRAGMA journal_mode = WAL');
  initializeSqlite(sqlite);
  const queries = sqliteQueries(sqlite);
  let queued = Promise.resolve();
  return (task, write) => {
    const operation = queued.then(async () => {
      if (!write) return task(queries);
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = await task(queries);
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    });
    queued = operation.catch(() => {});
    return operation;
  };
}

const snapshotPath = 'relay-db.sqlite';

async function snapshotRequest(DatabaseSync, task, write) {
  const metadata = await head(snapshotPath).catch(error => {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  });
  const current = metadata && await get(metadata.url, { access: 'private', useCache: false });
  if (metadata && !current) throw new Error('The workspace snapshot metadata exists but content is unavailable.');
  const directory = await mkdtemp(join(tmpdir(), 'relay-db-'));
  const filename = join(directory, snapshotPath);
  try {
    if (current) await writeFile(filename, current.stream, { mode: 0o600 });
    const sqlite = new DatabaseSync(filename);
    let result;
    let changed;
    try {
      initializeSqlite(sqlite);
      result = await task(sqliteQueries(sqlite));
      changed = sqlite.prepare('SELECT total_changes() AS count').get().count > 0;
    } finally {
      sqlite.close();
    }
    if (write && changed) {
      await put(snapshotPath, await readFile(filename), {
        access: 'private',
        addRandomSuffix: false,
        contentType: 'application/octet-stream',
        ...(metadata && { ifMatch: metadata.etag }),
      });
    }
    return result;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function blobDatabase() {
  const { DatabaseSync } = await import('node:sqlite');
  return async (task, write) => {
    // A private snapshot gives each request a consistent database. Conditional writes prevent lost updates across instances.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        return await snapshotRequest(DatabaseSync, task, write);
      } catch (error) {
        const conflict = error instanceof BlobPreconditionFailedError
          || (error.name === 'BlobError' && /blob already exists/i.test(error.message));
        if (!conflict) throw error;
      }
    }
    throw Object.assign(new Error('The workspace is busy. Try saving again.'), { status: 409 });
  };
}

let connection;

export async function withDatabase(task, write) {
  if (!connection) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const useBlob = process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN;
    if (process.env.VERCEL && !url && !useBlob) {
      throw Object.assign(new Error('The hosted database is not configured.'), { status: 503 });
    }
    const connect = url ? postgresDatabase(url) : useBlob ? blobDatabase() : sqliteDatabase();
    connection = connect.catch(error => {
      connection = undefined;
      throw error;
    });
  }
  return (await connection)(task, write);
}
