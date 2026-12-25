import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NewLink, Role } from '@kwek/shared';

const DAY_MS = 24 * 60 * 60_000;
const INVITATION_MS = 7 * DAY_MS;
const RESET_MS = DAY_MS;

export const createToken = () => randomBytes(32).toString('base64url');
/** Tokens are long and random, so a fast hash is enough. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export type Link =
  | { id: string; kind: 'invitation'; role: Role }
  | { id: string; kind: 'reset'; userId: string; username: string };

interface Origin {
  publicOrigin: string;
  /** The administrator, or null for the command on the server. */
  createdBy: string | null;
  now: number;
}

export function createInvitation(db: DatabaseSync, options: Origin & { role: Role }): NewLink {
  const token = createToken();
  const expiresAt = options.now + INVITATION_MS;
  db.prepare(
    `INSERT INTO links (id, token_hash, kind, role, created_by, created_at, expires_at)
     VALUES (?, ?, 'invitation', ?, ?, ?, ?)`,
  ).run(randomUUID(), hashToken(token), options.role, options.createdBy, options.now, expiresAt);
  return { url: `${options.publicOrigin}/#invite=${token}`, expiresAt };
}

/** Call this in a transaction: it also ends the person's older reset links. */
export function createResetLink(db: DatabaseSync, options: Origin & { userId: string }): NewLink {
  const token = createToken();
  const expiresAt = options.now + RESET_MS;
  db.prepare('DELETE FROM links WHERE user_id = ?').run(options.userId);
  db.prepare(
    `INSERT INTO links (id, token_hash, kind, user_id, created_by, created_at, expires_at)
     VALUES (?, ?, 'reset', ?, ?, ?, ?)`,
  ).run(randomUUID(), hashToken(token), options.userId, options.createdBy, options.now, expiresAt);
  return { url: `${options.publicOrigin}/#reset=${token}`, expiresAt };
}

/** Finds a link that can still be used. A reset link does nothing for a disabled account. */
export function findLink(db: DatabaseSync, token: string, now: number): Link | null {
  const row = db
    .prepare(
      `SELECT links.id, kind, links.role, user_id AS userId, username
       FROM links LEFT JOIN users ON users.id = user_id
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? AND coalesce(disabled, 0) = 0`,
    )
    .get(hashToken(token), now);
  return (row as Link | undefined) ?? null;
}

/** Call this in the transaction that also does what the link is for. */
export function markUsed(db: DatabaseSync, link: Link, now: number): void {
  db.prepare('UPDATE links SET used_at = ? WHERE id = ?').run(now, link.id);
}
