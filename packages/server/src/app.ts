import { existsSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseMap, type GameMap, type TiledMap, type ToClient } from '@kwek/shared';
import sirv from 'sirv';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import {
  createAccounts,
  createClaimStore,
  createObjectStore,
  createSettingsStore,
  openDatabase,
} from './accounts/index.ts';
import type { Config } from './config.ts';
import type { MediaServer, SignedIn } from './contracts.ts';
import { TestBench } from './test-bench.ts';
import { createToken } from './tokens.ts';
import { LiveKit } from './world/livekit.ts';
import { TICK_MS, World } from './world/world.ts';

const CLIENT_DIR = fileURLToPath(new URL('../../client/dist', import.meta.url));
const MAP_FILE = new URL('../../shared/assets/office.json', import.meta.url);
const HEARTBEAT_MS = 5000;
const HELLO_TIMEOUT_MS = 5000;
/** More than a page that still reads its messages ever has waiting (NFR-12). */
const MAX_WAITING_BYTES = 1_000_000;

const text = (data: RawData) => (data as Buffer).toString('utf8');

export interface App {
  server: Server;
  /** Closes all connections. Open pages reconnect by themselves when the server is back (NFR-7). */
  close(): void;
}

/** Tests can replace the map and LiveKit. */
export function createApp(
  config: Config,
  { map = readMap(), media = new LiveKit(config) }: { map?: GameMap; media?: MediaServer } = {},
): App {
  const db = openDatabase(config.databasePath);
  const claims = createClaimStore(db);
  claims.keepOnly([...map.zones.values()].filter((zone) => zone.claimable).map(({ id }) => id));
  const world = new World({
    map,
    claims,
    objects: createObjectStore(db),
    settings: createSettingsStore(db),
    media,
    livekitUrl: config.livekitPublicUrl,
    now: () => performance.now(),
  });
  const ticks = setInterval(() => world.tick(), TICK_MS);
  const accounts = createAccounts({
    db,
    events: world,
    publicOrigin: config.allowedOrigins[0],
    desks: [...map.zones.values()].filter((zone) => zone.claimable),
  });

  const pageHeaders = { ...securityHeaders(config), 'Cache-Control': 'no-cache' };
  const files = existsSync(CLIENT_DIR)
    ? sirv(CLIENT_DIR, { etag: true, setHeaders: cacheAssets })
    : null;
  const server = createServer((request, response) => {
    for (const [name, value] of Object.entries(pageHeaders)) response.setHeader(name, value);
    const notFound = () => {
      response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    };
    if (request.url === '/healthz') {
      response.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    } else if (request.url?.startsWith('/api/')) {
      response.setHeader('Cache-Control', 'no-store');
      accounts.handle(request, response).catch((error: unknown) => {
        console.error('A request failed:', error);
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
    } else if (files) {
      files(request, response, notFound);
    } else {
      notFound();
    }
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const bench = config.testPageKey
    ? new TestBench({
        key: config.testPageKey,
        livekitUrl: config.livekitPublicUrl,
        createToken: (person) => createToken(config, person),
      })
    : null;

  server.on('upgrade', (request: IncomingMessage, socket, head) => {
    const serve =
      request.url === '/ws'
        ? (ws: WebSocket) => serveWorld(world, ws, accounts.authenticate(request))
        : request.url === '/ws/test' && bench
          ? (ws: WebSocket) => serveBench(bench, ws)
          : null;
    // Browsers send the cookie from any page, so only our own pages may connect.
    const allowed = config.allowedOrigins.includes(request.headers.origin ?? '');
    if (!serve || !allowed) {
      socket.on('error', () => socket.destroy());
      socket.end(`HTTP/1.1 ${allowed ? '404 Not Found' : '403 Forbidden'}\r\n\r\n`);
      return;
    }
    sockets.handleUpgrade(request, socket, head, serve);
  });

  server.on('close', () => db.close());

  return {
    server,
    close() {
      clearInterval(ticks);
      server.close();
      for (const ws of sockets.clients) ws.close(1012, 'Restarting');
      sockets.close();
      server.closeIdleConnections();
    },
  };
}

function readMap(): GameMap {
  return parseMap(JSON.parse(readFileSync(MAP_FILE, 'utf8')) as TiledMap);
}

function securityHeaders(config: Config): Record<string, string> {
  // Safari did not always count WebSockets as part of 'self'. LiveKit also asks over HTTP why a
  // connection was refused.
  const own = config.allowedOrigins.map(toWebSocket);
  const livekit = config.livekitPublicUrl ? new URL(config.livekitPublicUrl).origin : null;
  const connect = [...own, ...(livekit ? [toWebSocket(livekit), toHttp(livekit)] : [])];
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      `connect-src 'self' ${connect.join(' ')}`,
      "img-src 'self' blob: data:",
      "media-src 'self' blob: data:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'Permissions-Policy': [
      'camera',
      'microphone',
      'display-capture',
      'speaker-selection',
      'screen-wake-lock',
    ]
      .map((feature) => `${feature}=(self)`)
      .join(', '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
  };
}

const toWebSocket = (origin: string) => origin.replace(/^http/, 'ws');
const toHttp = (origin: string) => origin.replace(/^ws/, 'http');

/** Vite puts a hash of the content in these names, so they never change. */
function cacheAssets(response: ServerResponse, path: string): void {
  if (path.startsWith('/assets/')) {
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}

/** Ends connections that vanished without closing, within two heartbeats (FR-44). */
function watch(ws: WebSocket): { lastSeen: number } {
  const seen = { lastSeen: performance.now() };
  let alive = true;
  const heartbeat = setInterval(() => {
    if (!alive) {
      ws.terminate();
      return;
    }
    alive = false;
    ws.ping();
  }, HEARTBEAT_MS);
  ws.on('pong', () => {
    alive = true;
    seen.lastSeen = performance.now();
  });
  // The answers to these wait too, if the other side does not read them.
  ws.on('ping', () => endIfStuck(ws));
  ws.on('error', () => ws.terminate());
  ws.on('close', () => clearInterval(heartbeat));
  return seen;
}

/** Ends a connection that does not read what we send, before it fills our memory (NFR-12). */
function endIfStuck(ws: WebSocket): boolean {
  if (ws.bufferedAmount <= MAX_WAITING_BYTES) return false;
  ws.terminate();
  return true;
}

const guarded = (ws: WebSocket) => ({
  send(data: string) {
    if (!endIfStuck(ws)) ws.send(data);
  },
  close: (code: number, reason: string) => ws.close(code, reason),
});

/** Closes connections that do not say hello. */
function expectHello(ws: WebSocket): void {
  const timeout = setTimeout(() => ws.close(4408, 'No hello'), HELLO_TIMEOUT_MS);
  ws.once('message', () => clearTimeout(timeout));
  ws.once('close', () => clearTimeout(timeout));
}

function serveWorld(world: World, ws: WebSocket, signedIn: SignedIn | null): void {
  const seen = watch(ws);
  if (!signedIn) {
    // Refusing the upgrade would look like a network failure to the browser.
    ws.send(JSON.stringify({ type: 'signed-out' } satisfies ToClient));
    ws.close(4401, 'Signed out');
    return;
  }
  expectHello(ws);
  const client = world.connect(guarded(ws), signedIn);
  ws.on('message', (data) => client.receive(text(data)));
  // 1006 means that it vanished, which can be some time ago.
  ws.on('close', (code) => client.closed(code === 1006 ? seen.lastSeen : undefined));
}

function serveBench(bench: TestBench, ws: WebSocket): void {
  let id: string | null = null;
  let closed = false;

  watch(ws);
  expectHello(ws);
  ws.once('message', (hello) => {
    bench
      .join(guarded(ws), text(hello))
      .then((joined) => {
        if (!joined) return;
        id = joined;
        if (closed) bench.leave(joined);
        else ws.on('message', (data) => bench.handle(text(data)));
      })
      .catch((error: unknown) => {
        console.error('Joining the test page failed:', error);
        ws.close(1011, 'Server error');
      });
  });
  ws.on('close', () => {
    closed = true;
    if (id) bench.leave(id);
  });
}
