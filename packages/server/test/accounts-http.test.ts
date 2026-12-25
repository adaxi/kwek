import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import type { Desk, Invitation, Me, NewLink, Role } from '@kwek/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAccounts,
  createClaimStore,
  createInvitation,
  openDatabase,
} from '../src/accounts/index.ts';
import type { Accounts } from '../src/contracts.ts';

// Hashing is slow on purpose, and slower on a busy computer.
vi.setConfig({ testTimeout: 30_000 });

const ORIGIN = 'https://kwek.example.com';
const PASSWORD = 'correct horse battery';
const NEXT = 'another good password';
const DAY = 24 * 60 * 60_000;

let db: DatabaseSync;
let server: Server;
let base: string;
let accounts: Accounts;
let clock: number;
let addresses: number;
const events = {
  profileChanged: vi.fn(),
  sessionsEnded: vi.fn(),
  accessRemoved: vi.fn(),
  claimsChanged: vi.fn(),
  desksAssigned: vi.fn(),
  settingsChanged: vi.fn(),
};

/** One browser: keeps its cookie and has its own address. */
class Browser {
  cookie = '';
  setCookie = '';
  address = `198.51.100.${++addresses}`;

  async call(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = { origin: ORIGIN },
  ) {
    const response = await fetch(base + path, {
      method,
      headers: { cookie: this.cookie, 'x-forwarded-for': `1.1.1.1, ${this.address}`, ...headers },
      body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
    });
    this.setCookie = response.headers.get('set-cookie') ?? '';
    if (this.setCookie) this.cookie = this.setCookie.split(';')[0]!;
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body: (text ? JSON.parse(text) : null) as unknown,
    };
  }
}

const tokenOf = (link: NewLink) => link.url.split('=')[1]!;
const invite = (role: Role = 'member') =>
  tokenOf(createInvitation(db, { publicOrigin: ORIGIN, role, createdBy: null, now: clock }));

async function join(username: string, role: Role = 'member') {
  const browser = new Browser();
  const body = { token: invite(role), username, password: PASSWORD };
  const answer = await browser.call('POST', '/api/links/accept-invitation', body);
  expect(answer.status).toBe(200);
  return { browser, me: answer.body as Me };
}

const signIn = (browser: Browser, username: string, password = PASSWORD) =>
  browser.call('POST', '/api/sign-in', { username, password });

beforeEach(async () => {
  clock = Date.UTC(2026, 11, 24);
  addresses = 0;
  vi.resetAllMocks();
  db = openDatabase(':memory:');
  accounts = createAccounts({
    db,
    events,
    publicOrigin: ORIGIN,
    desks: [1, 2, 3].map((n) => ({ id: `desk-${n}`, name: `Desk ${n}` })),
    now: () => clock,
  });
  server = createServer((request, response) => void accounts.handle(request, response));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
  db.close();
});

describe('signing in (FR-1, FR-23, AC-1)', () => {
  it('uses a protected cookie that lasts 30 days and stores only its hash', async () => {
    const { me } = await join('Anna');
    const browser = new Browser();
    const answer = await signIn(browser, ' anna ');
    expect(answer.body).toEqual(me);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(browser.setCookie).toMatch(
      /^__Host-kwek=\S{43}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax; Secure$/,
    );
    const token = browser.cookie.split('=')[1]!;
    expect(JSON.stringify(db.prepare('SELECT * FROM sessions').all())).not.toContain(token);

    clock += 30 * DAY - 1;
    expect((await browser.call('GET', '/api/me')).body).toEqual(me);
    clock += 1;
    expect((await browser.call('GET', '/api/me')).status).toBe(401);
  });

  it('gives the same answer for a wrong password, an unknown name and a disabled account', async () => {
    const { me } = await join('anna');
    await join('bert');
    db.prepare("UPDATE users SET disabled = 1 WHERE username = 'bert'").run();
    const answers = [
      await signIn(new Browser(), 'anna', 'wrong password!'),
      await signIn(new Browser(), 'nobody'),
      await signIn(new Browser(), 'bert'),
    ];
    for (const { status, body, headers } of answers) {
      expect(status).toBe(401);
      expect(body).toEqual({ error: 'wrong-credentials' });
      expect(headers.has('set-cookie')).toBe(false);
    }
    expect(me.role).toBe('member');
  });

  it('takes about as long for an unknown name', async () => {
    await join('anna');
    const time = async (username: string) => {
      const start = performance.now();
      await signIn(new Browser(), username, 'wrong password!');
      return performance.now() - start;
    };
    const known = Math.min(await time('anna'), await time('anna'), await time('anna'));
    const unknown = Math.min(await time('nobody'), await time('nobody'), await time('nobody'));
    expect(unknown).toBeGreaterThan(known * 0.5);
    expect(unknown).toBeLessThan(known * 2);
  });

  it('slows down failures by username, known or not, without locking the account', async () => {
    const { browser } = await join('anna');
    await signIn(browser, 'anna');
    for (const name of ['anna', 'nobody']) {
      for (let i = 0; i < 5; i++) {
        expect((await signIn(new Browser(), name, 'wrong password!')).status).toBe(401);
      }
      const refused = await signIn(new Browser(), name);
      expect(refused.status).toBe(429);
      expect(refused.body).toEqual({ error: 'too-many-attempts' });
      expect(refused.headers.get('retry-after')).toBe('1');
    }
    // Anna's usual address is not held up by someone else's guesses.
    expect((await signIn(browser, 'anna')).status).toBe(200);
  });

  it('counts by the address that the proxy added, and refuses many attempts at once', async () => {
    const attempts = Array.from({ length: 14 }, (_, i) => {
      const browser = new Browser();
      browser.address = '203.0.113.9';
      const body = { username: `guess${i}`, password: PASSWORD };
      return browser.call('POST', '/api/sign-in', body, {
        origin: ORIGIN,
        'x-forwarded-for': `10.0.0.${i}, 203.0.113.9`,
      });
    });
    const statuses = (await Promise.all(attempts)).map(({ status }) => status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(10);
    expect(statuses.filter((status) => status === 429)).toHaveLength(4);
  });

  it('signs out', async () => {
    const { browser, me } = await join('anna');
    const cookie = browser.cookie;
    expect((await browser.call('POST', '/api/sign-out')).status).toBe(204);
    expect(browser.setCookie).toContain('Max-Age=0');
    expect(events.sessionsEnded).toHaveBeenCalledWith(me.id, [expect.any(String)]);
    browser.cookie = cookie;
    expect((await browser.call('GET', '/api/me')).status).toBe(401);
  });

  it('replaces the session when a browser signs in again', async () => {
    const { browser } = await join('anna');
    await signIn(browser, 'anna');
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()?.n).toBe(1);
  });
});

describe('own account (FR-2, FR-23)', () => {
  it('saves the display name and avatar, and refuses wrong ones', async () => {
    const { browser, me } = await join('anna');
    const changed = { ...me, displayName: 'Anna B 🌻', avatar: 7 };
    const answer = await browser.call('PATCH', '/api/me', {
      displayName: ' Anna  B 🌻',
      avatar: 7,
    });
    expect(answer.body).toEqual(changed);
    expect(events.profileChanged).toHaveBeenCalledWith(changed);
    for (const body of [
      { displayName: '' },
      { displayName: ' \u200b ' },
      { displayName: 'x'.repeat(25) },
      { displayName: 'a\u202eb' },
      { displayName: 5 },
      { avatar: 8 },
      { avatar: -1 },
      { avatar: 999_999_999_999 },
      { avatar: 1.5 },
      { avatar: '1' },
    ]) {
      expect((await browser.call('PATCH', '/api/me', body)).status).toBe(400);
    }
    expect((await browser.call('GET', '/api/me')).body).toEqual(changed);
    // A role cannot be smuggled in.
    await browser.call('PATCH', '/api/me', { role: 'admin' });
    expect((await browser.call('GET', '/api/me')).body).toEqual(changed);
  });

  it('changes the password and signs out only the other browsers (FR-24)', async () => {
    const { browser, me } = await join('anna');
    const other = new Browser();
    await signIn(other, 'anna');
    const change = (current: string, next: string) =>
      browser.call('POST', '/api/me/password', { current, next });

    expect((await change('wrong password!', NEXT)).body).toEqual({ error: 'wrong-credentials' });
    expect((await change(PASSWORD, 'short')).status).toBe(400);
    expect(events.sessionsEnded).not.toHaveBeenCalled();
    expect((await change(PASSWORD, NEXT)).status).toBe(204);

    expect((await browser.call('GET', '/api/me')).status).toBe(200);
    expect((await other.call('GET', '/api/me')).status).toBe(401);
    expect(events.sessionsEnded).toHaveBeenCalledExactlyOnceWith(me.id, [expect.any(String)]);
    expect((await signIn(new Browser(), 'anna')).status).toBe(401);
    expect((await signIn(new Browser(), 'anna', NEXT)).status).toBe(200);
  });
});

describe('invitations (FR-22, AC-10)', () => {
  const accept = (token: string, username: string, password = PASSWORD) =>
    new Browser().call('POST', '/api/links/accept-invitation', { token, username, password });

  it('creates one account, once', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const made = (await admin.call('POST', '/api/admin/invitations')).body as NewLink;
    expect(made.url).toMatch(/^https:\/\/kwek\.example\.com\/#invite=\S{43}$/);
    expect(made.expiresAt).toBe(clock + 7 * DAY);
    const token = tokenOf(made);
    expect(JSON.stringify(db.prepare('SELECT * FROM links').all())).not.toContain(token);
    const listed = (await admin.call('GET', '/api/admin/invitations')).body as Invitation[];
    expect(listed).toEqual([
      { id: expect.any(String) as string, createdAt: clock, expiresAt: made.expiresAt },
    ]);

    const inspect = () => new Browser().call('POST', '/api/links/inspect', { token });
    expect((await inspect()).body).toEqual({ kind: 'invitation' });
    expect((await accept(token, 'anna')).body).toMatchObject({ username: 'anna', role: 'member' });
    expect(await accept(token, 'second')).toMatchObject({
      status: 410,
      body: { error: 'link-invalid' },
    });
    expect((await inspect()).status).toBe(410);
    expect((await admin.call('GET', '/api/admin/invitations')).body).toEqual([]);
  });

  it('is refused after 7 days, and when withdrawn', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const old = invite();
    clock += 7 * DAY;
    expect((await accept(old, 'anna')).status).toBe(410);

    const token = invite();
    const [invitation] = (await admin.call('GET', '/api/admin/invitations')).body as Invitation[];
    const path = `/api/admin/invitations/${invitation!.id}`;
    expect((await admin.call('DELETE', path)).status).toBe(204);
    expect((await admin.call('DELETE', path)).status).toBe(404);
    expect((await accept(token, 'anna')).status).toBe(410);
  });

  it('creates one account when it is used several times at once', async () => {
    const token = invite();
    const answers = await Promise.all(['a1', 'a2', 'a3', 'a4'].map((name) => accept(token, name)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 410, 410, 410]);
    expect(db.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(1);
  });

  it('stays usable after a taken name or a bad password', async () => {
    await join('Anna');
    const token = invite();
    expect(await accept(token, 'aNNA')).toMatchObject({
      status: 409,
      body: { error: 'username-taken' },
    });
    expect((await accept(token, 'bert', 'eleven char')).status).toBe(400);
    expect((await accept(token, 'no spaces')).status).toBe(400);
    expect((await accept(token, 'bert')).status).toBe(200);
  });

  it('gives a name to one of two people who choose it at once', async () => {
    const answers = await Promise.all([accept(invite(), 'anna'), accept(invite(), 'ANNA')]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
  });
});

describe('reset links (FR-24, AC-12)', () => {
  const reset = (token: string, password = NEXT, browser = new Browser()) =>
    browser.call('POST', '/api/links/accept-reset', { token, password });

  async function setUp() {
    const admin = await join('boss', 'admin');
    const anna = await join('anna');
    const makeLink = async () => {
      const path = `/api/admin/accounts/${anna.me.id}/reset-link`;
      return tokenOf((await admin.browser.call('POST', path)).body as NewLink);
    };
    return { admin: admin.browser, anna, makeLink };
  }

  it('sets a new password and signs out every other browser', async () => {
    const { anna, makeLink } = await setUp();
    const token = await makeLink();
    const inspected = await new Browser().call('POST', '/api/links/inspect', { token });
    expect(inspected.body).toEqual({ kind: 'reset', username: 'anna' });

    const browser = new Browser();
    expect((await reset(token, NEXT, browser)).body).toEqual(anna.me);
    expect((await browser.call('GET', '/api/me')).status).toBe(200);
    expect((await anna.browser.call('GET', '/api/me')).status).toBe(401);
    expect(events.sessionsEnded).toHaveBeenCalledWith(anna.me.id, [expect.any(String)]);
    expect((await signIn(new Browser(), 'anna')).status).toBe(401);
    expect((await signIn(new Browser(), 'anna', NEXT)).status).toBe(200);
    expect((await reset(token, PASSWORD)).status).toBe(410);
  });

  it('ends after 24 hours, after a newer link, and after a password change', async () => {
    const { anna, makeLink } = await setUp();
    const old = await makeLink();
    const newer = await makeLink();
    expect((await reset(old)).status).toBe(410);
    clock += DAY;
    expect((await reset(newer)).status).toBe(410);

    const token = await makeLink();
    const body = { current: PASSWORD, next: NEXT };
    expect((await anna.browser.call('POST', '/api/me/password', body)).status).toBe(204);
    expect((await reset(token, PASSWORD)).status).toBe(410);
  });

  it('works once when used several times at once', async () => {
    const { makeLink } = await setUp();
    const token = await makeLink();
    const answers = await Promise.all([reset(token), reset(token), reset(token)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 410, 410]);
  });

  it('does nothing for a disabled account, and is no invitation', async () => {
    const { admin, anna, makeLink } = await setUp();
    const token = await makeLink();
    const wrongKind = { token, username: 'other', password: PASSWORD };
    const answer = await new Browser().call('POST', '/api/links/accept-invitation', wrongKind);
    expect(answer.status).toBe(410);
    expect((await reset(invite())).status).toBe(410);

    await admin.call('PATCH', `/api/admin/accounts/${anna.me.id}`, { disabled: true });
    expect((await reset(token)).status).toBe(410);
    expect(db.prepare("SELECT disabled FROM users WHERE username = 'anna'").get()).toEqual({
      disabled: 1,
    });
  });
});

describe('administration (FR-25, FR-26, FR-31)', () => {
  it('lists accounts with their area', async () => {
    const { browser, me } = await join('boss', 'admin');
    createClaimStore(db).claim('desk-1', me.id);
    expect((await browser.call('GET', '/api/admin/accounts')).body).toEqual([
      { ...me, disabled: false, createdAt: clock, area: { id: 'desk-1', name: 'Desk 1' } },
    ]);
  });

  it('disabling ends access at once and enabling gives it back (AC-11)', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const { browser, me } = await join('anna');
    const claims = createClaimStore(db);
    claims.claim('desk-1', me.id);
    const path = `/api/admin/accounts/${me.id}`;

    const disabled = await admin.call('PATCH', path, { disabled: true });
    expect(disabled.body).toMatchObject({ disabled: true, area: null });
    expect(events.accessRemoved).toHaveBeenCalledExactlyOnceWith(me.id);
    expect(events.claimsChanged).toHaveBeenCalledOnce();
    expect(claims.all()).toEqual([]);
    expect((await browser.call('GET', '/api/me')).status).toBe(401);
    expect((await signIn(new Browser(), 'anna')).status).toBe(401);

    expect((await admin.call('PATCH', path, { disabled: false })).status).toBe(200);
    expect((await browser.call('GET', '/api/me')).status).toBe(401);
    expect((await signIn(browser, 'anna')).status).toBe(200);
  });

  it('refuses a sign-in that was under way while the account was disabled', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const { me } = await join('anna');
    const signingIn = signIn(new Browser(), 'anna');
    const [answer] = await Promise.all([
      signingIn,
      admin.call('PATCH', `/api/admin/accounts/${me.id}`, { disabled: true }),
    ]);
    expect(answer.status).toBe(401);
  });

  it('deletes an account with its claim', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const { browser, me } = await join('anna');
    const claims = createClaimStore(db);
    claims.claim('desk-1', me.id);
    expect((await admin.call('DELETE', `/api/admin/accounts/${me.id}`)).status).toBe(204);
    expect(events.accessRemoved).toHaveBeenCalledExactlyOnceWith(me.id);
    expect(events.claimsChanged).toHaveBeenCalledOnce();
    expect(claims.all()).toEqual([]);
    expect((await browser.call('GET', '/api/me')).status).toBe(401);
    expect((await admin.call('DELETE', `/api/admin/accounts/${me.id}`)).status).toBe(404);
  });

  it('keeps the last active administrator (AC-13)', async () => {
    const { browser: admin, me } = await join('boss', 'admin');
    const { me: second } = await join('second', 'admin');
    const path = `/api/admin/accounts/${me.id}`;
    // A disabled administrator does not count.
    await admin.call('PATCH', `/api/admin/accounts/${second.id}`, { disabled: true });
    for (const attempt of [
      () => admin.call('PATCH', path, { disabled: true }),
      () => admin.call('PATCH', path, { role: 'member' }),
      () => admin.call('DELETE', path),
    ]) {
      expect(await attempt()).toMatchObject({ status: 409, body: { error: 'last-admin' } });
    }
    expect((await admin.call('GET', '/api/me')).body).toEqual(me);
    expect(events.accessRemoved).not.toHaveBeenCalledWith(me.id);

    await admin.call('PATCH', `/api/admin/accounts/${second.id}`, { disabled: false });
    expect((await admin.call('PATCH', path, { role: 'member' })).status).toBe(200);
    expect(events.profileChanged).toHaveBeenCalledWith({ ...me, role: 'member' });
    expect((await admin.call('GET', '/api/admin/accounts')).status).toBe(403);
  });

  it('ends links made by an administrator who is removed', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const { browser: second, me } = await join('second', 'admin');
    const link = (await second.call('POST', '/api/admin/invitations')).body as NewLink;
    await admin.call('PATCH', `/api/admin/accounts/${me.id}`, { disabled: true });
    const body = { token: tokenOf(link) };
    expect((await new Browser().call('POST', '/api/links/inspect', body)).status).toBe(410);
  });

  it('ends links made by an administrator who becomes a member (AC-83)', async () => {
    const { browser: admin, me: boss } = await join('boss', 'admin');
    const { browser: second, me } = await join('second', 'admin');
    const reset = `/api/admin/accounts/${boss.id}/reset-link`;
    const links = [
      (await second.call('POST', reset)).body as NewLink,
      (await second.call('POST', '/api/admin/invitations')).body as NewLink,
    ];
    const own = (await admin.call('POST', '/api/admin/invitations')).body as NewLink;
    const inspect = async (link: NewLink) =>
      (await new Browser().call('POST', '/api/links/inspect', { token: tokenOf(link) })).status;
    expect(await Promise.all(links.map(inspect))).toEqual([200, 200]);

    await admin.call('PATCH', `/api/admin/accounts/${me.id}`, { role: 'member' });
    expect(await Promise.all(links.map(inspect))).toEqual([410, 410]);
    expect(await inspect(own)).toBe(200);
  });

  it('slows down endless profile changes (NFR-12)', async () => {
    const { browser } = await join('anna');
    const change = async () => (await browser.call('PATCH', '/api/me', { avatar: 0 })).status;
    for (let i = 0; i < 20; i++) expect(await change()).toBe(200);
    expect(await change()).toBe(429);
    clock += 2000;
    expect(await change()).toBe(200);
  });

  describe('desks (FR-90 to FR-99)', () => {
    const change = (admin: Browser, ...changes: [string, string | null, string | null][]) =>
      admin.call('PATCH', '/api/admin/desks', {
        changes: changes.map(([desk, from, to]) => ({ desk, from, to })),
      });
    const owners = async (admin: Browser) =>
      ((await admin.call('GET', '/api/admin/desks')).body as Desk[]).map((desk) => desk.owner?.id);

    it('assigns, moves, swaps and releases them (AC-59 to AC-62)', async () => {
      const { browser: admin, me: boss } = await join('boss', 'admin');
      const { me: a } = await join('anna');
      const { me: b } = await join('bert');
      const first = await change(admin, ['desk-1', null, a.id]);
      expect(first.body).toEqual([
        { id: 'desk-1', name: 'Desk 1', owner: { id: a.id, displayName: 'anna' } },
        { id: 'desk-2', name: 'Desk 2', owner: null },
        { id: 'desk-3', name: 'Desk 3', owner: null },
      ]);
      expect(events.desksAssigned).toHaveBeenLastCalledWith([a.id]);
      // To a free desk.
      await change(admin, ['desk-2', null, a.id], ['desk-1', a.id, null]);
      expect(await owners(admin)).toEqual([undefined, a.id, undefined]);
      // From someone to someone without a desk.
      await change(admin, ['desk-2', a.id, b.id]);
      expect(await owners(admin)).toEqual([undefined, b.id, undefined]);
      expect(events.desksAssigned).toHaveBeenLastCalledWith([a.id, b.id]);
      await change(admin, ['desk-1', null, a.id]);
      await change(admin, ['desk-1', a.id, b.id], ['desk-2', b.id, a.id]);
      expect(await owners(admin)).toEqual([b.id, a.id, undefined]);
      await change(admin, ['desk-1', b.id, null]);
      expect(await owners(admin)).toEqual([undefined, a.id, undefined]);
      await change(admin, ['desk-3', null, boss.id]);
      expect(events.desksAssigned).toHaveBeenLastCalledWith([]);
    });

    it('changes nothing when a desk is not as the administrator saw it (FR-99, AC-64)', async () => {
      const { browser: admin } = await join('boss', 'admin');
      const { me: a } = await join('anna');
      const { me: b } = await join('bert');
      await change(admin, ['desk-1', null, a.id]);
      events.desksAssigned.mockClear();
      for (const changes of [
        [['desk-1', null, b.id]],
        [['desk-1', b.id, null]],
        // Anna has a desk already, which this does not say.
        [['desk-2', null, a.id]],
        [
          ['desk-1', a.id, b.id],
          ['desk-2', b.id, null],
        ],
        [
          ['desk-1', a.id, null],
          ['desk-2', null, b.id],
          ['desk-3', a.id, null],
        ],
      ] as [string, string | null, string | null][][]) {
        expect(await change(admin, ...changes)).toMatchObject({
          status: 409,
          body: { error: 'desk-changed' },
        });
        expect(await owners(admin)).toEqual([a.id, undefined, undefined]);
      }
      expect(events.desksAssigned).not.toHaveBeenCalled();
    });

    it('refuses what cannot be assigned (AC-63)', async () => {
      const { browser: admin } = await join('boss', 'admin');
      const { me: a } = await join('anna');
      const status = async (...changes: [string, string | null, string | null][]) =>
        (await change(admin, ...changes)).status;
      expect(await status(['oak', null, a.id])).toBe(404);
      expect(await status(['desk-1', null, 'nobody'])).toBe(404);
      expect(await status(['desk-1', null, a.id], ['desk-2', null, a.id])).toBe(400);
      expect(await status(['desk-1', null, a.id], ['desk-1', null, null])).toBe(400);
      await admin.call('PATCH', `/api/admin/accounts/${a.id}`, { disabled: true });
      expect(await status(['desk-1', null, a.id])).toBe(404);
      for (const changes of [undefined, [], [null], [{ desk: 'desk-1' }], 'desk-1']) {
        expect((await admin.call('PATCH', '/api/admin/desks', { changes })).status).toBe(400);
      }
      expect(await owners(admin)).toEqual([undefined, undefined, undefined]);
    });
  });

  it('changes the time zone of the office (FR-60, AC-44)', async () => {
    const { browser: admin } = await join('boss', 'admin');
    const path = '/api/admin/settings';
    expect((await admin.call('GET', path)).body).toEqual({ timeZone: 'Europe/Brussels' });
    const answer = await admin.call('PATCH', path, { timeZone: 'Pacific/Auckland' });
    expect(answer).toMatchObject({ status: 200, body: { timeZone: 'Pacific/Auckland' } });
    expect(events.settingsChanged).toHaveBeenCalledTimes(1);
    for (const timeZone of ['Mars/Base', '', 'constructor', 5, undefined]) {
      expect(await admin.call('PATCH', path, { timeZone })).toMatchObject({
        status: 400,
        body: { error: 'invalid' },
      });
    }
    expect((await admin.call('GET', path)).body).toEqual({ timeZone: 'Pacific/Auckland' });
    expect(events.settingsChanged).toHaveBeenCalledTimes(1);
  });

  it('refuses every action to others, also when they call the server directly (AC-14)', async () => {
    const { me: boss } = await join('boss', 'admin');
    const { browser: member, me } = await join('anna');
    createClaimStore(db).claim('desk-1', boss.id);
    invite();
    const before = JSON.stringify([
      db.prepare('SELECT * FROM users').all(),
      db.prepare('SELECT * FROM links').all(),
      db.prepare('SELECT * FROM claims').all(),
    ]);
    const invitationId = db.prepare('SELECT id FROM links WHERE used_at IS NULL').get()!.id;
    const actions: [string, string, unknown?][] = [
      ['GET', '/api/admin/accounts'],
      ['GET', '/api/admin/settings'],
      ['PATCH', '/api/admin/settings', { timeZone: 'Asia/Tokyo' }],
      ['PATCH', `/api/admin/accounts/${me.id}`, { role: 'admin' }],
      ['PATCH', `/api/admin/accounts/${boss.id}`, { disabled: true }],
      ['DELETE', `/api/admin/accounts/${boss.id}`],
      ['POST', `/api/admin/accounts/${boss.id}/reset-link`],
      ['GET', '/api/admin/invitations'],
      ['POST', '/api/admin/invitations'],
      ['DELETE', `/api/admin/invitations/${String(invitationId)}`],
      ['GET', '/api/admin/desks'],
      ['PATCH', '/api/admin/desks', { changes: [{ desk: 'desk-1', from: boss.id, to: me.id }] }],
    ];
    for (const [method, path, body] of actions) {
      expect((await member.call(method, path, body)).status).toBe(403);
      expect((await new Browser().call(method, path, body)).status).toBe(401);
    }
    const after = JSON.stringify([
      db.prepare('SELECT * FROM users').all(),
      db.prepare('SELECT * FROM links').all(),
      db.prepare('SELECT * FROM claims').all(),
    ]);
    expect(after).toBe(before);
  });
});

describe('requests', () => {
  it('refuses changes from another website', async () => {
    const { browser } = await join('anna');
    const refused: Record<string, string>[] = [
      {},
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'same-site' },
    ];
    for (const headers of refused) {
      expect((await browser.call('POST', '/api/sign-out', undefined, headers)).status).toBe(403);
    }
    expect((await browser.call('GET', '/api/me', undefined, {})).status).toBe(200);
    const same = { 'sec-fetch-site': 'same-origin' };
    expect((await browser.call('POST', '/api/sign-out', undefined, same)).status).toBe(204);
  });

  it('refuses unknown routes and bodies that are wrong or too large', async () => {
    const { browser } = await join('anna');
    expect((await browser.call('GET', '/api/nothing')).status).toBe(404);
    expect((await browser.call('PUT', '/api/me')).status).toBe(404);
    for (const body of ['{', '[]', 'null', '{"username":1,"password":"x"}', '{}']) {
      expect((await browser.call('POST', '/api/sign-in', body)).status).toBe(400);
    }
    const large = { username: 'anna', password: 'x'.repeat(10_000) };
    expect((await browser.call('POST', '/api/sign-in', large)).status).toBe(400);
  });

  it('answers a body that is far too large without reading it all', async () => {
    const status = await new Promise((resolve, reject) => {
      const request = httpRequest(`${base}/api/sign-in`, {
        method: 'POST',
        headers: { origin: ORIGIN },
      });
      request.on('response', (response) => {
        resolve(response.statusCode);
        request.destroy();
      });
      request.on('error', reject);
      // Never ended: the answer must come while the client is still sending.
      request.write('x'.repeat(20_000));
    });
    expect(status).toBe(400);
  });

  it('logs no passwords, tokens or bodies (NFR-6)', async () => {
    const lines: unknown[] = [];
    const spies = (['log', 'warn', 'error', 'info'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation((...args) => void lines.push(...args)),
    );
    const { browser } = await join('anna');
    await browser.call('POST', '/api/sign-in', `{"password":"${PASSWORD}`);
    await signIn(browser, 'anna', 'wrong password!');
    expect(lines).toEqual([]);
    for (const spy of spies) spy.mockRestore();
  });
});
