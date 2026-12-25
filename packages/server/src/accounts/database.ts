import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = 2;
/** The tables that every version had. A backup can be older than the others. */
export const TABLES = ['claims', 'links', 'sessions', 'settings', 'users'];

const SCHEMA = `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    avatar INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('member', 'admin')),
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  ) STRICT;
  -- The id is the hash of the token in the cookie.
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX sessions_by_user ON sessions (user_id);
  -- An invitation carries the role of the new account; a reset link carries its user.
  CREATE TABLE links (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('invitation', 'reset')),
    role TEXT CHECK (role IN ('member', 'admin')),
    user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
    created_by TEXT REFERENCES users (id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    CHECK ((kind = 'invitation') = (role IS NOT NULL) AND (kind = 'reset') = (user_id IS NOT NULL))
  ) STRICT;
  CREATE TABLE claims (
    area_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    claimed_at INTEGER NOT NULL
  ) STRICT;
  -- What an administrator chose for the whole office.
  CREATE TABLE settings (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;
`;
/** Tables that came later. A database without them gets them, and keeps everything it has. */
const ADDED = `
  -- What people put in the shared space. It stays when their account is deleted.
  CREATE TABLE IF NOT EXISTS decorations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
    UNIQUE (x, y)
  ) STRICT;
  -- What people have on their desk, whichever that is. JSON of a DeskSetup.
  CREATE TABLE IF NOT EXISTS desk_setups (
    user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    setup TEXT NOT NULL
  ) STRICT;
`;

/** Opens the database and creates it when needed. `:memory:` works for tests. */
export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
    // SQLite would make the file readable by everyone; it gives its -wal file the same permissions.
    closeSync(openSync(path, 'a', 0o600));
  }
  const db = new DatabaseSync(path);
  try {
    // The command line tool can write while the server runs, so wait for each other.
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    transaction(db, () => {
      const version = schemaVersion(db);
      if (version !== 0 && version !== SCHEMA_VERSION) {
        throw new Error('The database was made by another version of Kwek.');
      }
      if (version === 0) db.exec(`${SCHEMA} PRAGMA user_version = ${SCHEMA_VERSION};`);
      db.exec(ADDED);
    });
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

export function schemaVersion(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version);
}

/** Runs `work` completely or not at all. It must not be async. */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
