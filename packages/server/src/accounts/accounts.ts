import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import {
  MAX_DISPLAY_NAME,
  MAX_PASSWORD,
  MIN_PASSWORD,
  USERNAME_PATTERN,
  type Account,
  type Invitation,
  type LinkInfo,
  type Desk,
  type DeskChange,
  type Me,
  type NewLink,
  type Settings,
  lookFromNumber,
} from '@kwek/shared';
import { Allowance } from '../allowance.ts';
import type { AccountEvents, Accounts, SignedIn } from '../contracts.ts';
import { createClaimStore } from './claims.ts';
import { clientAddress } from './client-address.ts';
import { transaction } from './database.ts';
import { readBody, readCookie, Refusal, send, sendRefusal, type Body } from './http.ts';
import { SignInLimiter } from './limiter.ts';
import {
  createInvitation,
  createResetLink,
  createToken,
  findLink,
  hashToken,
  markUsed,
} from './links.ts';
import { BusyError, hashPassword, verifyPassword } from './passwords.ts';
import { createSettingsStore, isTimeZone } from './settings.ts';

const SESSION_MS = 30 * 24 * 60 * 60_000;
const BUSY_RETRY_MS = 5000;
/** Everyone in the office hears about a changed profile, so nobody can change theirs all the time. */
const PROFILE_CHANGES = { most: 20, perSecond: 0.5 };
const PROFILE_RETRY_MS = 2000;

export interface AccountsOptions {
  db: DatabaseSync;
  events: AccountEvents;
  /** Where browsers open Kwek, such as `https://kwek.example.com`. */
  publicOrigin: string;
  /** The areas on the map that people can claim. */
  desks: readonly { id: string; name: string }[];
  now?: () => number;
}

interface User extends Me {
  passwordHash: string;
  disabled: number;
  createdAt: number;
}
const USER = `users.id, username, display_name AS displayName, avatar, role,
  password_hash AS passwordHash, disabled, created_at AS createdAt`;

interface Call {
  request: IncomingMessage;
  response: ServerResponse;
  body: Body;
  /** The variable part of the path, or an empty text. */
  id: string;
}
/** Returns the answer; nothing means 204. */
type Handler<T> = (call: Call) => T | Promise<T>;
type SignedInHandler<T> = (call: Call, signedIn: SignedIn) => T | Promise<T>;

export function createAccounts(options: AccountsOptions): Accounts {
  const { db, events, publicOrigin, now = Date.now } = options;
  const claims = createClaimStore(db);
  const settings = createSettingsStore(db);
  const limiter = new SignInLimiter(now);
  const profileChanges = new Allowance({ ...PROFILE_CHANGES, now });
  const secure = publicOrigin.startsWith('https:');
  // Browsers accept a __Host- cookie only from this exact host, over HTTPS.
  const cookieName = secure ? '__Host-kwek' : 'kwek';

  const userById = (id: string) =>
    db.prepare(`SELECT ${USER} FROM users WHERE id = ?`).get(id) as User | undefined;
  const userByName = (username: string) =>
    db.prepare(`SELECT ${USER} FROM users WHERE username = ?`).get(username) as User | undefined;

  // Sessions

  function authenticate(request: IncomingMessage): SignedIn | null {
    const token = readCookie(request, cookieName);
    if (!token) return null;
    const sessionId = hashToken(token);
    const user = db
      .prepare(
        `SELECT ${USER} FROM sessions JOIN users ON users.id = user_id
         WHERE sessions.id = ? AND expires_at > ? AND disabled = 0`,
      )
      .get(sessionId, now()) as User | undefined;
    return user ? { me: toMe(user), sessionId } : null;
  }

  function setCookie(response: ServerResponse, token: string, maxAgeMs: number): void {
    const attributes = `Path=/; Max-Age=${maxAgeMs / 1000}; HttpOnly; SameSite=Lax`;
    response.setHeader(
      'Set-Cookie',
      `${cookieName}=${token}; ${attributes}${secure ? '; Secure' : ''}`,
    );
  }

  /** Signs this browser in. It replaces the session the browser already had. */
  function startSession({ request, response }: Call, user: User): Me {
    const previous = authenticate(request);
    if (previous) endSessions(previous.me.id, [previous.sessionId]);
    removeExpired();
    const token = createToken();
    db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(
      hashToken(token),
      user.id,
      now() + SESSION_MS,
    );
    setCookie(response, token, SESSION_MS);
    return toMe(user);
  }

  function endSessions(userId: string, sessionIds: string[]): void {
    const remove = db.prepare('DELETE FROM sessions WHERE id = ?');
    for (const id of sessionIds) remove.run(id);
    if (sessionIds.length) events.sessionsEnded(userId, sessionIds);
  }

  const sessionsOf = (userId: string) =>
    db
      .prepare('SELECT id FROM sessions WHERE user_id = ?')
      .all(userId)
      .map((row) => row.id as string);

  function removeExpired(): void {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    db.prepare('DELETE FROM links WHERE expires_at <= ?').run(now());
  }

  // Passwords

  /** Checks a password, slowed down after failures. Null when it is wrong. */
  async function checkPassword(
    request: IncomingMessage,
    username: string,
    password: string,
  ): Promise<User | null> {
    const address = clientAddress(request);
    // Unknown names count too, or the delay would tell which accounts exist. Cut to limit memory.
    const name = username.toLowerCase().slice(0, 64);
    const wait = limiter.attempt(address, name);
    if (wait > 0) throw new Refusal('too-many-attempts', wait);
    const passwordHash = userByName(username)?.passwordHash;
    const correct = await verifyPassword(password, passwordHash);
    // Read it again: the account can be disabled or changed while the password was checked.
    const user = userByName(username);
    if (!correct || !user || user.disabled || user.passwordHash !== passwordHash) return null;
    limiter.succeeded(address, name);
    return user;
  }

  /** Reset links end too: an old one must not replace a newer password. */
  function setPassword(userId: string, passwordHash: string): void {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
    db.prepare('DELETE FROM links WHERE user_id = ? AND used_at IS NULL').run(userId);
  }

  // Everyone

  const signIn: Handler<Me> = async (call) => {
    const username = text(call.body.username).trim();
    const user = await checkPassword(call.request, username, text(call.body.password));
    if (!user) throw new Refusal('wrong-credentials');
    return startSession(call, user);
  };

  const signOut: Handler<void> = ({ request, response }) => {
    const signedIn = authenticate(request);
    if (signedIn) endSessions(signedIn.me.id, [signedIn.sessionId]);
    setCookie(response, '', 0);
  };

  const inspectLink: Handler<LinkInfo> = ({ body }) => {
    const link = usableLink(body);
    return link.kind === 'reset'
      ? { kind: 'reset', username: link.username }
      : { kind: 'invitation' };
  };

  function usableLink(body: Body) {
    const link = findLink(db, text(body.token), now());
    if (!link) throw new Refusal('link-invalid');
    return link;
  }

  const acceptInvitation: Handler<Me> = async (call) => {
    const username = text(call.body.username).trim();
    const password = newPassword(call.body.password);
    if (!USERNAME_PATTERN.test(username)) throw new Refusal('invalid');
    // Checked before the slow hash and again in the transaction, where it counts.
    const check = () => {
      const link = usableLink(call.body);
      if (link.kind !== 'invitation') throw new Refusal('link-invalid');
      if (userByName(username)) throw new Refusal('username-taken');
      return link;
    };
    check();
    const passwordHash = await hashPassword(password);
    const user = transaction(db, () => {
      const link = check();
      markUsed(db, link, now());
      const id = randomUUID();
      db.prepare(
        `INSERT INTO users (id, username, password_hash, display_name, avatar, role, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
      ).run(id, username, passwordHash, username.slice(0, MAX_DISPLAY_NAME), link.role, now());
      return userById(id)!;
    });
    return startSession(call, user);
  };

  const acceptReset: Handler<Me> = async (call) => {
    const password = newPassword(call.body.password);
    const check = () => {
      const link = usableLink(call.body);
      if (link.kind !== 'reset') throw new Refusal('link-invalid');
      return link;
    };
    check();
    const passwordHash = await hashPassword(password);
    const user = transaction(db, () => {
      const link = check();
      markUsed(db, link, now());
      setPassword(link.userId, passwordHash);
      return userById(link.userId)!;
    });
    endSessions(user.id, sessionsOf(user.id));
    return startSession(call, user);
  };

  // Signed in

  const updateMe: SignedInHandler<Me> = ({ body }, { me }) => {
    const displayName =
      body.displayName === undefined ? me.displayName : newDisplayName(body.displayName);
    const avatar = body.avatar === undefined ? me.avatar : body.avatar;
    if (!lookFromNumber(avatar)) throw new Refusal('invalid');
    if (!profileChanges.use(me.id)) throw new Refusal('too-many-attempts', PROFILE_RETRY_MS);
    const changed: Me = { ...me, displayName, avatar: avatar as number };
    db.prepare('UPDATE users SET display_name = ?, avatar = ? WHERE id = ?').run(
      changed.displayName,
      changed.avatar,
      me.id,
    );
    events.profileChanged(changed);
    return changed;
  };

  const changePassword: SignedInHandler<void> = async ({ request, body }, { me }) => {
    const current = text(body.current);
    const next = newPassword(body.next);
    const user = await checkPassword(request, me.username, current);
    if (!user) throw new Refusal('wrong-credentials');
    const passwordHash = await hashPassword(next);
    // Meanwhile this session can have ended, or the password can have been reset.
    const signedIn = authenticate(request);
    if (!signedIn || userById(me.id)?.passwordHash !== user.passwordHash) {
      throw new Refusal('signed-out');
    }
    transaction(db, () => setPassword(me.id, passwordHash));
    endSessions(
      me.id,
      sessionsOf(me.id).filter((id) => id !== signedIn.sessionId),
    );
  };

  // Administrators

  function toAccount(user: User): Account {
    const claim = claims.all().find(({ userId }) => userId === user.id);
    const name = claim && options.desks.find(({ id }) => id === claim.areaId)?.name;
    return {
      ...toMe(user),
      disabled: user.disabled === 1,
      createdAt: user.createdAt,
      area: claim && name ? { id: claim.areaId, name } : null,
    };
  }

  const listAccounts: SignedInHandler<Account[]> = () =>
    (db.prepare(`SELECT ${USER} FROM users ORDER BY username`).all() as unknown as User[]).map(
      toAccount,
    );

  function existingUser(id: string): User {
    const user = userById(id);
    if (!user) throw new Refusal('not-found');
    return user;
  }

  /** Call this in the transaction that takes away someone's rights (FR-26). */
  function keepAnAdmin(user: User): void {
    const other = db
      .prepare("SELECT 1 FROM users WHERE role = 'admin' AND disabled = 0 AND id <> ?")
      .get(user.id);
    if (user.role === 'admin' && !user.disabled && !other) throw new Refusal('last-admin');
  }

  function accessRemoved(userId: string): void {
    profileChanges.forget(userId);
    events.accessRemoved(userId);
    events.claimsChanged();
  }

  const updateAccount: SignedInHandler<Account> = ({ id, body }) => {
    const { disabled, role } = body;
    if (
      (disabled === undefined && role === undefined) ||
      (disabled !== undefined && typeof disabled !== 'boolean') ||
      (role !== undefined && role !== 'member' && role !== 'admin')
    ) {
      throw new Refusal('invalid');
    }
    const { before, after } = transaction(db, () => {
      const before = existingUser(id);
      const after: User = {
        ...before,
        role: role ?? before.role,
        disabled: disabled === undefined ? before.disabled : Number(disabled),
      };
      if (after.role !== 'admin' || after.disabled) keepAnAdmin(before);
      db.prepare('UPDATE users SET role = ?, disabled = ? WHERE id = ?').run(
        after.role,
        after.disabled,
        id,
      );
      if (after.disabled) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
        db.prepare('DELETE FROM claims WHERE user_id = ?').run(id);
      }
      // Or a former administrator could come back, or take over an account, with a link they made.
      if (after.disabled || after.role !== 'admin') {
        db.prepare('DELETE FROM links WHERE created_by = ?').run(id);
      }
      return { before, after };
    });
    if (after.role !== before.role) events.profileChanged(toMe(after));
    if (after.disabled && !before.disabled) accessRemoved(id);
    return toAccount(after);
  };

  const deleteAccount: SignedInHandler<void> = ({ id }) => {
    transaction(db, () => {
      keepAnAdmin(existingUser(id));
      // The database also deletes their sessions, claim and links.
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    });
    accessRemoved(id);
  };

  const newResetLink: SignedInHandler<NewLink> = ({ id }, { me }) =>
    transaction(db, () => {
      const userId = existingUser(id).id;
      return createResetLink(db, { publicOrigin, createdBy: me.id, now: now(), userId });
    });

  const listInvitations: SignedInHandler<Invitation[]> = () =>
    db
      .prepare(
        `SELECT id, created_at AS createdAt, expires_at AS expiresAt FROM links
         WHERE kind = 'invitation' AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC`,
      )
      .all(now()) as unknown as Invitation[];

  const newInvitation: SignedInHandler<NewLink> = (_call, { me }) =>
    createInvitation(db, { publicOrigin, createdBy: me.id, now: now(), role: 'member' });

  const deleteInvitation: SignedInHandler<void> = ({ id }) => {
    const { changes } = db
      .prepare("DELETE FROM links WHERE id = ? AND kind = 'invitation' AND used_at IS NULL")
      .run(id);
    if (!changes) throw new Refusal('not-found');
  };

  const listDesks = (): Desk[] => {
    const owners = new Map(claims.all().map((claim) => [claim.areaId, claim]));
    return options.desks.map(({ id, name }) => {
      const claim = owners.get(id);
      return { id, name, owner: claim ? { id: claim.userId, displayName: claim.ownerName } : null };
    });
  };

  const changeDesks: SignedInHandler<Desk[]> = ({ body }, { me }) => {
    const changes = deskChanges(body.changes);
    const people = changes.flatMap(({ to }) => to ?? []);
    if (new Set(changes.map(({ desk }) => desk)).size < changes.length)
      throw new Refusal('invalid');
    if (new Set(people).size < people.length) throw new Refusal('invalid');
    if (!changes.every(({ desk }) => options.desks.some(({ id }) => id === desk))) {
      throw new Refusal('not-found');
    }
    for (const id of people) if (existingUser(id).disabled) throw new Refusal('not-found');
    if (!claims.assign(changes)) throw new Refusal('desk-changed');
    // The administrator knows already what happens to their own desk.
    const affected = new Set(changes.flatMap(({ from, to }) => (from === to ? [] : [from, to])));
    events.desksAssigned([...affected].filter((id) => id !== null && id !== me.id) as string[]);
    return listDesks();
  };

  const updateSettings: SignedInHandler<Settings> = ({ body }) => {
    const timeZone = text(body.timeZone);
    if (!isTimeZone(timeZone)) throw new Refusal('invalid');
    settings.write({ timeZone });
    events.settingsChanged();
    return settings.read();
  };

  // Routes. `:id` stands for the variable part of a path.

  const open: Record<string, Handler<unknown>> = {
    'POST /api/sign-in': signIn,
    'POST /api/sign-out': signOut,
    'POST /api/links/inspect': inspectLink,
    'POST /api/links/accept-invitation': acceptInvitation,
    'POST /api/links/accept-reset': acceptReset,
  };
  const signedInOnly: Record<string, SignedInHandler<unknown>> = {
    'GET /api/me': (_call, { me }) => me,
    'PATCH /api/me': updateMe,
    'POST /api/me/password': changePassword,
    'GET /api/admin/accounts': listAccounts,
    'PATCH /api/admin/accounts/:id': updateAccount,
    'DELETE /api/admin/accounts/:id': deleteAccount,
    'POST /api/admin/accounts/:id/reset-link': newResetLink,
    'GET /api/admin/invitations': listInvitations,
    'POST /api/admin/invitations': newInvitation,
    'DELETE /api/admin/invitations/:id': deleteInvitation,
    'GET /api/admin/desks': listDesks,
    'PATCH /api/admin/desks': changeDesks,
    'GET /api/admin/settings': () => settings.read(),
    'PATCH /api/admin/settings': updateSettings,
  };

  /** Another website can make a browser send a request, but not with these headers. */
  const isFromKwek = ({ headers }: IncomingMessage) =>
    headers.origin === publicOrigin || headers['sec-fetch-site'] === 'same-origin';

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<unknown> {
    const path = (request.url ?? '').split('?')[0]!;
    if (request.method !== 'GET' && !isFromKwek(request)) throw new Refusal('forbidden');
    const [, start, id = '', end = ''] =
      /^(\/api\/admin\/(?:accounts|invitations|areas)\/)([^/]+)(.*)$/.exec(path) ?? [];
    const route = `${request.method} ${start ? `${start}:id${end}` : path}`;
    const call: Call = {
      request,
      response,
      body: await readBody(request, response),
      id: decode(id),
    };

    if (Object.hasOwn(open, route)) return open[route]!(call);
    // After reading the body, so that rights taken away in the meantime do not count.
    const signedIn = authenticate(request);
    if (!signedIn) throw new Refusal('signed-out');
    if (path.startsWith('/api/admin/') && signedIn.me.role !== 'admin') {
      throw new Refusal('forbidden');
    }
    if (Object.hasOwn(signedInOnly, route)) return signedInOnly[route]!(call, signedIn);
    throw new Refusal('not-found');
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    response.setHeader('Cache-Control', 'no-store');
    try {
      const result = await answer(request, response);
      send(response, result === undefined ? 204 : 200, result);
    } catch (error) {
      if (error instanceof Refusal) {
        sendRefusal(response, error);
      } else if (error instanceof BusyError) {
        sendRefusal(response, new Refusal('too-many-attempts', BUSY_RETRY_MS));
      } else {
        console.error('Answering a request failed:', error);
        send(response, 500);
      }
    }
  }

  removeExpired();
  return { authenticate, handle };
}

const toMe = ({ id, username, displayName, avatar, role }: User): Me => ({
  id,
  username,
  displayName,
  avatar,
  role,
});

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Refusal('invalid');
  return value;
}

function newPassword(value: unknown): string {
  const password = text(value);
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    throw new Refusal('invalid');
  }
  return password;
}

function newDisplayName(value: unknown): string {
  const name = text(value).replace(/\s+/g, ' ').trim();
  // Something must be visible, and nothing may change the direction of the text around it.
  const readable = /[\p{L}\p{N}\p{P}\p{S}]/u.test(name);
  const harmful = /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name);
  if (!readable || harmful || [...name].length > MAX_DISPLAY_NAME) throw new Refusal('invalid');
  return name;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    throw new Refusal('invalid');
  }
}

/** From one desk to all of them. */
function deskChanges(value: unknown): DeskChange[] {
  const person = (id: unknown) => id === null || typeof id === 'string';
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every(
      (item: Partial<Record<keyof DeskChange, unknown>> | null) =>
        typeof item?.desk === 'string' && person(item.from) && person(item.to),
    )
  ) {
    throw new Refusal('invalid');
  }
  return value as DeskChange[];
}
