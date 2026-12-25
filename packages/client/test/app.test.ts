// @vitest-environment happy-dom
import type { Me, ToClient, ToServer } from '@kwek/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/app/app.ts';

const calls = vi.hoisted(() => ({
  media: [] as { open: boolean; connected: number; on: string[]; url: string }[],
  game: 0,
  hud: 0,
  refuseDevices: false,
  connection: null as null | ((state: string) => void),
}));

vi.mock('../src/media/media-session.ts', () => ({
  MediaSession: class {
    canPlay = true;
    connection = 'disconnected';
    #call = { open: true, connected: 0, on: [] as string[], url: '' };
    onConnection = { on: (listener: () => void) => ((calls.connection = listener), () => {}) };
    onPlayback = { on: () => () => {} };
    local = {
      turnOn: (kind: string) => {
        if (calls.refuseDevices) return Promise.reject(new DOMException('', 'NotAllowedError'));
        this.#call.on.push(kind);
        return Promise.resolve();
      },
    };
    constructor() {
      calls.media.push(this.#call);
    }
    startAudio = () => Promise.resolve();
    setPeers = () => Promise.resolve();
    connect = (url: string) => {
      this.#call.connected++;
      this.#call.url = url;
      return Promise.resolve();
    };
    close = () => {
      this.#call.open = false;
      return Promise.resolve();
    };
  },
}));
vi.mock('../src/game/game.ts', () => ({
  createGame: () => {
    calls.game++;
    return Promise.resolve({ setSpeaking() {}, destroy: () => calls.game-- });
  },
}));
vi.mock('../src/ui/hud.ts', () => ({
  createHud: () => {
    calls.hud++;
    return { destroy: () => calls.hud-- };
  },
}));
vi.mock('../src/ui/device-selector.ts', () => ({
  createDeviceSelector: () => ({ element: document.createElement('p'), destroy() {} }),
}));

const ME: Me = { id: 'me', username: 'an', displayName: 'An', avatar: 0, role: 'admin' };

/** The server's side of the newest connection. */
class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  static get last(): FakeSocket {
    return FakeSocket.all.at(-1)!;
  }
  readyState = 1;
  sent: ToServer[] = [];
  onopen = () => {};
  onmessage: (event: { data: string }) => void = () => {};
  onclose = () => {};
  constructor() {
    FakeSocket.all.push(this);
    queueMicrotask(() => this.onopen());
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as ToServer);
  }
  close() {
    this.readyState = 3;
  }
  tell(message: ToClient) {
    this.onmessage({ data: JSON.stringify(message) });
  }
}
const WELCOME: ToClient = {
  type: 'welcome',
  id: 'me',
  players: [],
  areas: [],
  decorations: [],
  timeZone: 'Europe/Brussels',
  closedAreas: [],
  livekit: { url: null, token: 'token' },
};

let root: HTMLElement;
let me: Me | null;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const title = () => root.querySelector('h1')?.textContent;
const press = async (text: string) => {
  const found = [...root.querySelectorAll('button')].find((button) => button.textContent === text);
  expect(found, text).toBeDefined();
  found!.click();
  await settle();
};
const open = async () => {
  new App(root).start();
  await settle();
};
const enterFromJoin = async () => {
  await open();
  await press('Enter the office');
};

beforeEach(() => {
  Object.assign(calls, { media: [], game: 0, hud: 0, refuseDevices: false });
  FakeSocket.all = [];
  me = ME;
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, '', '/');
  document.body.replaceChildren((root = document.createElement('div')));
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const json = (body: unknown, status = 200) =>
      Promise.resolve(new Response(JSON.stringify(body), { status }));
    if (url === '/api/links/inspect') {
      return (init.body as string).includes('good')
        ? json({ kind: 'invitation' })
        : json({ error: 'link-invalid' }, 410);
    }
    if (url === '/api/sign-out') {
      me = null;
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return me ? json(me) : json({ error: 'signed-out' }, 401);
  });
});
afterEach(() => vi.unstubAllGlobals());

test('asks to sign in, and opens nothing before that (FR-1)', async () => {
  me = null;
  await open();
  expect(title()).toBe('Come on in');
  expect(FakeSocket.all).toHaveLength(0);
});

test('takes the token of a link out of the address at once (FR-22, AC-10)', async () => {
  me = null;
  // Called directly, because the apps of the other tests still listen to the window.
  const listen = vi.spyOn(window, 'addEventListener');
  history.replaceState(null, '', '/#invite=good');
  new App(root).start();
  expect(location.hash).toBe('');
  await settle();
  expect(title()).toBe('Welcome to the team');

  history.replaceState(null, '', '/#invite=used');
  const [, hashChanged] = listen.mock.calls.find(([type]) => type === 'hashchange')!;
  listen.mockRestore();
  (hashChanged as () => void)();
  await settle();
  expect(title()).toBe('This link does not work');
});

test('enters with everything off unless chosen (FR-3)', async () => {
  await enterFromJoin();
  expect(title()).toBe('Entering the office…');
  expect(calls.game).toBe(0);
  FakeSocket.last.tell(WELCOME);
  await settle();
  expect(calls).toMatchObject({ game: 1, hud: 1 });
  expect(calls.media).toMatchObject([{ open: true, connected: 1, on: [] }]);
  expect(calls.media[0]!.url).toMatch(/^ws:/);
});

test('a blocked microphone does not keep anyone out (FR-4, AC-9)', async () => {
  calls.refuseDevices = true;
  await open();
  root.querySelector<HTMLInputElement>('input[name=microphone]')!.click();
  await press('Enter the office');
  FakeSocket.last.tell(WELCOME);
  await settle();
  expect(calls.game).toBe(1);
  expect(root.querySelector('.office-notices')!.textContent).toContain('microphone');
});

test('a second instance opens no map, call or device until taken over (AC-32, AC-33)', async () => {
  await open();
  root.querySelector<HTMLInputElement>('input[name=camera]')!.click();
  await press('Enter the office');
  FakeSocket.last.tell({ type: 'occupied', sameBrowser: false });
  expect(title()).toBe('Kwek is already open');
  expect(root.textContent).toContain('on another device');
  expect(calls).toMatchObject({ game: 0, hud: 0 });
  expect(calls.media.every((media) => !media.open && media.connected === 0)).toBe(true);

  await press('Use Kwek here');
  expect(FakeSocket.last.sent.at(-1)).toEqual({ type: 'takeover' });
  FakeSocket.last.tell(WELCOME);
  await settle();
  // The camera chosen before stays off.
  expect(calls.media.at(-1)).toMatchObject({ open: true, connected: 1, on: [] });
});

test('a new tab beside an open one skips the join screen (FR-5)', async () => {
  const held = [{ name: 'kwek.open' }];
  vi.stubGlobal('navigator', { locks: { query: () => Promise.resolve({ held }) } });
  await open();
  FakeSocket.last.tell({ type: 'occupied', sameBrowser: true });
  expect(title()).toBe('Kwek is already open');
  expect(root.textContent).toContain('in another tab');
});

test('being replaced ends the call and the map, also while they load (FR-43)', async () => {
  await enterFromJoin();
  FakeSocket.last.tell(WELCOME);
  FakeSocket.last.tell({ type: 'replaced', sameBrowser: true });
  await settle();
  expect(title()).toBe('Kwek is already open');
  expect(calls).toMatchObject({ game: 0, hud: 0 });
  expect(calls.media.some((media) => media.open)).toBe(false);

  FakeSocket.last.tell({ type: 'vacant' });
  expect(title()).toBe('The other Kwek has closed');
  // A lost network does not bring it back by itself.
  FakeSocket.last.onclose();
  await settle();
  expect(FakeSocket.all).toHaveLength(1);
});

test('a reload goes straight back in with everything off (FR-44, AC-34)', async () => {
  sessionStorage.setItem('kwek.entered', '1');
  await open();
  expect(FakeSocket.all).toHaveLength(1);
  FakeSocket.last.tell(WELCOME);
  await settle();
  expect(calls.game).toBe(1);
  expect(calls.media[0]!.on).toEqual([]);
});

test('keeps the office during a network loss and says so (FR-9)', async () => {
  await enterFromJoin();
  FakeSocket.last.tell(WELCOME);
  await settle();
  FakeSocket.last.onclose();
  expect(root.textContent).toContain('Bringing you back');
  expect(calls).toMatchObject({ game: 1, hud: 1 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  FakeSocket.last.tell(WELCOME);
  await settle();
  expect(root.textContent).not.toContain('Bringing you back');
  expect(calls).toMatchObject({ game: 1, hud: 1 });
  expect(calls.media).toMatchObject([{ connected: 2 }]);
});

test('asks for a new way into the call when that gave up', async () => {
  await enterFromJoin();
  FakeSocket.last.tell(WELCOME);
  await settle();
  vi.useFakeTimers();
  calls.connection!('disconnected');
  expect(root.textContent).toContain('You can still walk around');
  vi.advanceTimersByTime(5000);
  vi.useRealTimers();
  expect(FakeSocket.all).toHaveLength(2);
  calls.connection!('connected');
  expect(root.textContent).not.toContain('You can still walk around');
});

test('a disabled or signed-out person leaves everything (FR-25, AC-11)', async () => {
  await enterFromJoin();
  FakeSocket.last.tell(WELCOME);
  await settle();
  me = null;
  FakeSocket.last.tell({ type: 'signed-out' });
  expect(title()).toBe('You are signed out');
  expect(calls).toMatchObject({ game: 0, hud: 0 });
  expect(calls.media.some((media) => media.open)).toBe(false);
  await press('Sign in');
  expect(title()).toBe('Come on in');
});
