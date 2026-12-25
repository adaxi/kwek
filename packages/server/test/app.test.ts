import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { ToClient } from '@kwek/shared';
import { asciiMap } from '../../shared/test/ascii-map.ts';
import { createInvitation, openDatabase } from '../src/accounts/index.ts';
import { createApp, type App } from '../src/app.ts';
import { readConfig, type Config } from '../src/config.ts';

const ORIGIN = 'https://kwek.example.com';
const PASSWORD = 'a long enough password';
const map = asciiMap('SAA', '...', '...');

describe('the server as a whole', () => {
  let folder: string;
  let config: Config;
  let app: App;
  let port: number;
  const media = {
    createToken: () => Promise.resolve('token'),
    removePerson: vi.fn(() => Promise.resolve()),
  };

  async function start(onPort = 0) {
    app = createApp(config, { map, media });
    await new Promise<void>((resolve) => app.server.listen(onPort, resolve));
    port = (app.server.address() as AddressInfo).port;
  }
  async function stop() {
    const closed = new Promise((resolve) => app.server.on('close', resolve));
    app.close();
    await closed;
  }

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'kwek-'));
    config = readConfig({
      LIVEKIT_API_KEY: 'kwek',
      LIVEKIT_API_SECRET: 's'.repeat(32),
      LIVEKIT_PUBLIC_URL: 'ws://localhost:7880',
      PUBLIC_ORIGIN: ORIGIN,
      DATABASE_PATH: join(folder, 'kwek.db'),
    });
    await start();
  });
  afterEach(async () => {
    await stop();
    rmSync(folder, { recursive: true });
  });

  const api = (path: string, body?: object, cookie = '', method = body ? 'POST' : 'GET') =>
    fetch(`http://localhost:${port}/api/${path}`, {
      method,
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: cookie },
      body: body ? JSON.stringify(body) : null,
    });

  /** Creates an account and returns its cookie. */
  async function account(username: string, role: 'member' | 'admin' = 'member') {
    const db = openDatabase(config.databasePath);
    const { url } = createInvitation(db, {
      role,
      createdBy: null,
      publicOrigin: ORIGIN,
      now: Date.now(),
    });
    db.close();
    const token = url.split('=')[1];
    const answer = await api('links/accept-invitation', { token, username, password: PASSWORD });
    expect(answer.status).toBe(200);
    return answer.headers.get('set-cookie')!.split(';')[0]!;
  }

  function connect(cookie: string, { origin = ORIGIN, path = '/ws' } = {}) {
    const socket = new WebSocket(`ws://localhost:${port}${path}`, {
      headers: { Origin: origin, Cookie: cookie },
    });
    const messages: ToClient[] = [];
    let end: number | null = null;
    socket.on('message', (data: Buffer) => {
      messages.push(JSON.parse(data.toString('utf8')) as ToClient);
    });
    socket.on('open', () => {
      socket.send(
        JSON.stringify({ type: 'hello', browserId: 'b', instanceId: String(Math.random()) }),
      );
    });
    socket.on('unexpected-response', (_, response) => (end = response.statusCode!));
    socket.on('close', (code) => (end ??= code));
    socket.on('error', () => {});
    return {
      socket,
      say: (message: object) => socket.send(JSON.stringify(message)),
      waitFor: <T extends ToClient['type']>(type: T) =>
        vi.waitFor(() => {
          const found = messages.find((message) => message.type === type);
          expect(found, type).toBeDefined();
          return found as Extract<ToClient, { type: T }>;
        }),
      waitForEnd: () =>
        vi.waitFor(() => {
          expect(end).not.toBeNull();
          return end;
        }),
    };
  }

  it('sends strict headers and answers the health check', async () => {
    const response = await fetch(`http://localhost:${port}/healthz`);
    expect(await response.text()).toBe('ok');
    const policy = response.headers.get('content-security-policy')!;
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain(
      "connect-src 'self' wss://kwek.example.com ws://localhost:7880 http://localhost:7880",
    );
    expect(policy).not.toContain('unsafe');
    expect(response.headers.get('permissions-policy')).toContain('microphone=(self)');
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  it('lets only signed-in people from our own pages into the space (FR-1)', async () => {
    const cookie = await account('ann');
    const stranger = connect('');
    await stranger.waitFor('signed-out');
    expect(await stranger.waitForEnd()).toBe(4401);
    expect(await connect(cookie, { origin: 'https://evil.example' }).waitForEnd()).toBe(403);
    expect(await connect(cookie, { path: '/other' }).waitForEnd()).toBe(404);
    expect(await connect(cookie, { path: '/ws/test' }).waitForEnd()).toBe(404);
    expect((await connect(cookie).waitFor('welcome')).livekit.url).toBe('ws://localhost:7880');
  });

  it('AC-11: puts a disabled person out and keeps them out (FR-25)', async () => {
    const admin = await account('admin', 'admin');
    const cookie = await account('bob');
    const [watching, bob] = [connect(admin), connect(cookie)];
    const { id } = await bob.waitFor('welcome');
    await watching.waitFor('welcome');
    const answer = await api(`admin/accounts/${id}`, { disabled: true }, admin, 'PATCH');
    expect(answer.status).toBe(200);
    await bob.waitFor('signed-out');
    expect(await bob.waitForEnd()).toBe(4401);
    expect((await watching.waitFor('left')).id).toBe(id);
    expect(media.removePerson).toHaveBeenCalledWith(id);
    await connect(cookie).waitFor('signed-out');
  });

  it('AC-84: puts out a page that floods the office, and only that one (NFR-12)', async () => {
    const [flood, other] = [connect(await account('ann')), connect(await account('bob'))];
    await flood.waitFor('welcome');
    await other.waitFor('welcome');
    for (let i = 0; i < 2000; i++) flood.say({ type: 'dance', on: i % 2 === 0 });
    expect(await flood.waitForEnd()).toBe(1008);
    other.say({ type: 'emoji', emoji: '👋' });
    await other.waitFor('emoji');
  });

  it('AC-84: ends a connection that does not read its messages (NFR-12)', async () => {
    const page = connect(await account('ann'));
    await page.waitFor('welcome');
    let closed = false;
    app.server.getConnections((_, before) => {
      page.socket.pause();
      const payload = Buffer.alloc(125);
      const timer = setInterval(() => {
        if (page.socket.bufferedAmount < 1e6) {
          for (let i = 0; i < 20_000; i++) page.socket.ping(payload);
        }
        app.server.getConnections((_, now) => (closed ||= now < before));
        if (closed || page.socket.readyState !== WebSocket.OPEN) clearInterval(timer);
      }, 5);
    });
    await vi.waitFor(() => expect(closed).toBe(true), 15_000);
    page.socket.terminate();
  }, 20_000);

  it('ends the space on sign-out (FR-23)', async () => {
    const cookie = await account('ann');
    const page = connect(cookie);
    await page.waitFor('welcome');
    await api('sign-out', {}, cookie);
    await page.waitFor('signed-out');
  });

  it('AC-18: keeps sessions and claims over a restart (NFR-7, FR-32)', async () => {
    const cookie = await account('ann');
    const page = connect(cookie);
    const { id } = await page.waitFor('welcome');
    for (let seq = 1; seq <= 5; seq++) page.say({ type: 'input', seq, dx: 1, dy: 0 });
    page.say({ type: 'claim', area: 'A' });
    expect((await page.waitFor('areas')).areas[0]!.ownerId).toBe(id);

    const oldPort = port;
    await stop();
    expect(await page.waitForEnd()).toBe(1012);
    await start(oldPort);
    const back = await connect(cookie).waitFor('welcome');
    expect(back.id).toBe(id);
    expect(back.areas).toEqual([{ id: 'A', ownerId: id, ownerName: 'ann' }]);
  });
});
