import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import pg from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS developers (token TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES developers(token),
    code TEXT UNIQUE NOT NULL, secret TEXT, data TEXT NOT NULL,
    created_at BIGINT NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS mediator_sessions (
    token TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), expires BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS login_limits (
    address TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS projects_owner ON projects (owner);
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

async function sqliteDatabase() {
  const { DatabaseSync } = await import('node:sqlite');
  const dataDir = resolve(process.env.RELAY_DATA_DIR || join(import.meta.dirname, 'work'));
  mkdirSync(dataDir, { recursive: true });
  const sqlite = new DatabaseSync(join(dataDir, 'relay.sqlite'));
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  sqlite.exec(schema);
  if (!sqlite.prepare('PRAGMA table_info(projects)').all().some(column => column.name === 'created_at')) {
    sqlite.exec('ALTER TABLE projects ADD COLUMN created_at BIGINT NOT NULL DEFAULT 0');
  }
  const queries = {
    get: (sql, ...values) => sqlite.prepare(sql).get(...values),
    all: (sql, ...values) => sqlite.prepare(sql).all(...values),
    run: (sql, ...values) => sqlite.prepare(sql).run(...values),
    projectOrder: 'rowid DESC',
  };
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

let connection;

export async function withDatabase(task, write) {
  if (!connection) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (process.env.VERCEL && !url) {
      throw Object.assign(new Error('The hosted database is not configured.'), { status: 503 });
    }
    connection = (url ? postgresDatabase(url) : sqliteDatabase()).catch(error => {
      connection = undefined;
      throw error;
    });
  }
  return (await connection)(task, write);
}
