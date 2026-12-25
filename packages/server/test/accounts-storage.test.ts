import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clientAddress } from '../src/accounts/client-address.ts';
import {
  createObjectStore,
  createClaimStore,
  createSettingsStore,
  openDatabase,
} from '../src/accounts/index.ts';
import { SignInLimiter } from '../src/accounts/limiter.ts';

const CLI = fileURLToPath(new URL('../src/admin-cli.ts', import.meta.url));

let folder: string;
let path: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'kwek-'));
  path = join(folder, 'data', 'kwek.db');
});
afterEach(() => rmSync(folder, { recursive: true }));

function addUser(db: DatabaseSync, id: string): void {
  db.prepare(
    `INSERT INTO users (id, username, password_hash, display_name, avatar, role, created_at)
     VALUES (?, ?, 'hash', ?, 0, 'admin', 1)`,
  ).run(id, id, `Name of ${id}`);
}
const names = (db: DatabaseSync) =>
  db
    .prepare('SELECT username FROM users ORDER BY username')
    .all()
    .map((row) => row.username);

describe('claims (FR-28, FR-32, AC-18)', () => {
  it('gives an area one owner and a person one area', () => {
    const db = openDatabase(':memory:');
    addUser(db, 'a');
    addUser(db, 'b');
    const claims = createClaimStore(db);
    expect(claims.claim('desk-1', 'a')).toBe('ok');
    expect(claims.claim('desk-1', 'b')).toBe('taken');
    expect(claims.claim('desk-2', 'a')).toBe('already-own-one');
    expect(claims.all()).toEqual([{ areaId: 'desk-1', userId: 'a', ownerName: 'Name of a' }]);
    expect(claims.release('desk-1', 'b')).toBe(false);
    expect(claims.release('desk-1', 'a')).toBe(true);
    expect(claims.release('desk-1', 'a')).toBe(false);

    claims.claim('desk-1', 'a');
    claims.claim('desk-2', 'b');
    claims.keepOnly(['desk-2', 'desk-3']);
    expect(claims.all().map(({ areaId }) => areaId)).toEqual(['desk-2']);
  });

  it('keeps them after a restart (NFR-8)', () => {
    let db = openDatabase(path);
    addUser(db, 'a');
    createClaimStore(db).claim('desk-1', 'a');
    db.close();
    db = openDatabase(path);
    expect(createClaimStore(db).all()).toHaveLength(1);
    db.close();
  });
});

describe('settings (FR-60)', () => {
  it('start in Brussels and are kept after a restart', () => {
    let db = openDatabase(path);
    expect(createSettingsStore(db).read()).toEqual({ timeZone: 'Europe/Brussels' });
    createSettingsStore(db).write({ timeZone: 'Asia/Tokyo' });
    db.close();
    db = openDatabase(path);
    expect(createSettingsStore(db).read()).toEqual({ timeZone: 'Asia/Tokyo' });
    db.close();
  });

  it('refuses a database of an older version, and leaves it alone', () => {
    const db = openDatabase(path);
    db.exec('PRAGMA user_version = 1');
    db.close();
    expect(() => openDatabase(path)).toThrow('another version');
    const same = new DatabaseSync(path);
    expect(same.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 });
    same.close();
  });
});

describe('commands on the server', () => {
  const env = { ...process.env, PUBLIC_ORIGIN: 'https://kwek.example.com/' };
  const run = (...args: string[]) =>
    execFileSync('node', [CLI, ...args], {
      env: { ...env, DATABASE_PATH: path },
      encoding: 'utf8',
      stdio: 'pipe',
    });
  const fail = (...args: string[]) => {
    const { status, stderr } = spawnSync('node', [CLI, ...args], {
      env: { ...env, DATABASE_PATH: path },
      encoding: 'utf8',
    });
    expect(status).toBe(1);
    return stderr;
  };

  it('prints an administrator invitation while the server runs (FR-26)', () => {
    const db = openDatabase(path);
    expect(run('create-admin')).toMatch(/https:\/\/kwek\.example\.com\/#invite=\S{43}\n$/);
    expect(db.prepare('SELECT kind, role FROM links').all()).toEqual([
      { kind: 'invitation', role: 'admin' },
    ]);
    db.close();
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  it('backs up while the server runs, and restores (NFR-8)', () => {
    const copy = join(folder, 'copy.db');
    const db = openDatabase(path);
    addUser(db, 'a');
    createClaimStore(db).claim('desk-1', 'a');
    db.exec("INSERT INTO sessions VALUES ('s', 'a', 9999999999999)");
    run('backup', copy);
    expect(statSync(copy).mode & 0o777).toBe(0o600);
    expect(fail('backup', copy)).toContain('already exists');
    // As after a crash: `b` is only in the -wal file, because the database was not closed.
    addUser(db, 'b');
    run('restore', copy);
    db.close();

    let restored = openDatabase(path);
    expect(names(restored)).toEqual(['a']);
    expect(createClaimStore(restored).all()).toHaveLength(1);
    expect(restored.prepare('SELECT * FROM sessions').all()).toEqual([]);
    restored.close();
    expect(statSync(path).mode & 0o777).toBe(0o600);

    // The old accounts are kept, and can be put back.
    run('restore', `${path}.before-restore`);
    restored = openDatabase(path);
    expect(names(restored)).toEqual(['a', 'b']);
    restored.close();
  });

  it('restores on a fresh install', () => {
    const db = openDatabase(path);
    addUser(db, 'a');
    db.close();
    const copy = join(folder, 'copy.db');
    run('backup', copy);
    rmSync(join(folder, 'data'), { recursive: true });
    run('restore', copy);
    const restored = openDatabase(path);
    expect(names(restored)).toEqual(['a']);
    restored.close();
  });

  it('refuses files that are not a good backup and leaves the accounts alone', () => {
    const db = openDatabase(path);
    addUser(db, 'a');
    db.close();
    const bad = join(folder, 'bad.db');
    writeFileSync(bad, 'not a database'.repeat(1000));
    expect(fail('restore', bad)).toContain('damaged');
    rmSync(bad);
    const other = new DatabaseSync(bad);
    other.exec('CREATE TABLE things (id)');
    other.close();
    expect(fail('restore', bad)).toContain('not a backup of Kwek');
    rmSync(bad);
    run('backup', bad);
    const newer = new DatabaseSync(bad);
    newer.exec('PRAGMA user_version = 99');
    newer.close();
    expect(fail('restore', bad)).toContain('another version');
    expect(() => openDatabase(bad)).toThrow('another version');
    expect(fail('restore', join(folder, 'missing.db'))).toContain('no file');
    expect(fail('something')).toContain('Usage');

    expect(existsSync(`${path}.restoring`)).toBe(false);
    const same = openDatabase(path);
    expect(names(same)).toEqual(['a']);
    same.close();
  });
});

describe('objects (FR-104, FR-109)', () => {
  it('keeps them after a restart, and without the account of who placed them', () => {
    let db = openDatabase(path);
    addUser(db, 'a');
    addUser(db, 'b');
    let objects = createObjectStore(db);
    expect(objects.add('cake', 3, 4, 'a')).toBe(true);
    expect(objects.add('snowman', 3, 4, 'b')).toBe(false);
    expect(objects.add('snowman', 4, 4, 'b')).toBe(true);
    objects.setUp('a', { computer: 'laptop', things: ['mug'] });
    objects.setUp('a', { computer: 'laptop', things: ['mug', 'phone'] });
    db.close();

    db = openDatabase(path);
    objects = createObjectStore(db);
    expect(objects.setups().get('a')).toEqual({ computer: 'laptop', things: ['mug', 'phone'] });
    db.exec("DELETE FROM users WHERE id = 'a'");
    expect(objects.setups().size).toBe(0);
    expect(objects.decorations()).toMatchObject([
      { kind: 'cake', x: 3, y: 4, by: null },
      { kind: 'snowman', by: { id: 'b', displayName: 'Name of b' } },
    ]);
    objects.remove(objects.decorations().map(({ id }) => id));
    expect(objects.decorations()).toEqual([]);
    db.close();
  });

  it('adds what is missing to a database from before, and keeps its accounts (D-49)', () => {
    let db = openDatabase(path);
    addUser(db, 'a');
    createClaimStore(db).claim('desk-1', 'a');
    db.exec('DROP TABLE decorations; DROP TABLE desk_setups');
    db.close();
    const copy = join(folder, 'old.db');
    copyFileSync(path, copy);

    db = openDatabase(path);
    expect(names(db)).toEqual(['a']);
    expect(createClaimStore(db).all()).toHaveLength(1);
    expect(createObjectStore(db).add('cake', 1, 1, 'a')).toBe(true);
    db.close();
    execFileSync(process.execPath, [CLI, 'restore', copy], {
      env: { ...process.env, DATABASE_PATH: path },
      stdio: 'ignore',
    });
    db = openDatabase(path);
    expect(names(db)).toEqual(['a']);
    expect(createObjectStore(db).decorations()).toEqual([]);
    db.close();
  });
});

describe('slowing down failed sign-ins (AC-1)', () => {
  it('waits longer after each failure, up to a limit, and forgets', () => {
    let clock = 0;
    const byAddress = new SignInLimiter(() => clock);
    const delays = Array.from({ length: 18 }, (_, i) => {
      expect(byAddress.attempt('address', `name${i}`)).toBe(0);
      const wait = i < 9 ? 0 : byAddress.attempt('address', 'other');
      clock += wait;
      return wait / 1000;
    });
    expect(delays.slice(8)).toEqual([0, 1, 2, 4, 8, 16, 32, 60, 60, 60]);
    clock += 15 * 60_000;
    expect(byAddress.attempt('address', 'x')).toBe(0);
    expect(byAddress.attempt('address', 'x')).toBe(0);
  });
});

describe('the address of a client', () => {
  const address = (remoteAddress: string, forwarded?: string) =>
    clientAddress({
      socket: { remoteAddress },
      headers: { 'x-forwarded-for': forwarded },
    } as unknown as IncomingMessage);

  it('believes only the last entry, and only from our own proxy', () => {
    expect(address('172.18.0.3', '1.1.1.1, 203.0.113.5')).toBe('203.0.113.5');
    expect(address('::ffff:127.0.0.1', '203.0.113.5')).toBe('203.0.113.5');
    expect(address('::1', '203.0.113.5')).toBe('203.0.113.5');
    expect(address('198.51.100.7', '203.0.113.5')).toBe('198.51.100.7');
    expect(address('10.0.0.1', 'nonsense')).toBe('10.0.0.1');
    expect(address('10.0.0.1')).toBe('10.0.0.1');
  });

  it('counts an IPv6 network as one address', () => {
    expect(address('2001:db8:0:1::5')).toBe('2001:db8:0:1');
    expect(address('2001:db8::1:2:3:4:5')).toBe('2001:db8:0:1');
    expect(address('fe80::1%eth0')).toBe('fe80:0:0:0');
  });
});
