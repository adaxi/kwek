import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { openDatabase, SCHEMA_VERSION, schemaVersion, TABLES } from './database.ts';

/** Makes a consistent copy, also while the server runs. */
export async function backupDatabase(databasePath: string, target: string): Promise<void> {
  if (!existsSync(databasePath)) throw new Error(`There is no database at ${databasePath}.`);
  if (existsSync(target)) throw new Error(`${target} already exists. Choose another name.`);
  // The copy holds password hashes, so only its owner may read it.
  closeSync(openSync(target, 'wx', 0o600));
  const db = openDatabase(databasePath);
  try {
    await backup(db, target);
  } catch (error) {
    rmSync(target, { force: true });
    throw error;
  } finally {
    db.close();
  }
}

/**
 * Replaces the database with a backup; the server must be stopped. The old database is kept beside
 * it as `<name>.before-restore`. Everyone has to sign in again and open links end, because sessions
 * and links that ended after the backup was made would otherwise work again.
 */
export function restoreDatabase(databasePath: string, source: string): void {
  if (!existsSync(source)) throw new Error(`There is no file at ${source}.`);
  // Check a copy in the same folder, so that putting it in place cannot stop halfway.
  const copy = `${databasePath}.restoring`;
  mkdirSync(dirname(databasePath), { recursive: true });
  removeDatabase(copy);
  try {
    for (const suffix of ['', '-wal']) {
      if (!existsSync(source + suffix)) continue;
      copyFileSync(source + suffix, copy + suffix);
      chmodSync(copy + suffix, 0o600);
    }
    checkAndClean(copy);
    const old = `${databasePath}.before-restore`;
    if (existsSync(databasePath)) {
      removeDatabase(old);
      // Changes that are not in the main file yet are in the -wal file.
      if (existsSync(`${databasePath}-wal`)) renameSync(`${databasePath}-wal`, `${old}-wal`);
      renameSync(databasePath, old);
    }
    removeDatabase(databasePath);
    renameSync(copy, databasePath);
  } finally {
    removeDatabase(copy);
  }
}

function checkAndClean(path: string): void {
  const db = new DatabaseSync(path);
  try {
    let tables: unknown[];
    try {
      const { integrity_check } = db.prepare('PRAGMA integrity_check').get()!;
      if (integrity_check !== 'ok') throw new Error();
      tables = db
        .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
        .all()
        .map((row) => row.name);
    } catch {
      throw new Error('This file is damaged or is not a database.');
    }
    if (!TABLES.every((name) => tables.includes(name))) {
      throw new Error('This file is not a backup of Kwek.');
    }
    if (schemaVersion(db) !== SCHEMA_VERSION) {
      throw new Error('This backup was made by another version of Kwek.');
    }
    // Without a -wal file, everything is in the one file that is put in place.
    db.exec('DELETE FROM sessions; DELETE FROM links; PRAGMA journal_mode = DELETE;');
  } finally {
    db.close();
  }
}

function removeDatabase(path: string): void {
  for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
}
