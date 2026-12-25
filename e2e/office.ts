import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import {
  findRoute,
  GROUPS,
  parseMap,
  placeInZone,
  TILE_SIZE,
  type DeskSetup,
  type Facing,
  type Me,
  type NewLink,
  type Point,
  type ToClient,
} from '@kwek/shared';
import office from '@kwek/shared/office.json' with { type: 'json' };
import { chooseZoom, viewStart } from '../packages/client/src/game/view.ts';
import { countReceivedMedia, type Bytes } from './person.ts';

declare global {
  interface Window {
    /** See packages/client/src/game/game.ts. */
    kwekGame?: {
      frames(): number;
      walkTo(point: Point, run?: boolean): void;
      /** Of ourselves without an id. */
      pose(id?: string): { sitting: Facing | null; dancing: boolean; avatar: number } | null;
      litScreens(): number;
      onScreen(point: Point): Point;
      decorations(): { kind: string; x: number; y: number }[];
      setups(): Record<string, DeskSetup>;
      daylight(): number;
    };
  }
}

export const MAP = parseMap(office);
export const PASSWORD = 'correct horse battery';
export type Kind = 'microphone' | 'camera' | 'screen';

export interface MemberOptions {
  context?: BrowserContextOptions;
  /** What to turn on before entering. */
  start?: ('Microphone' | 'Camera')[];
}

/** Makes accounts for the tests, and deletes them again. */
export class Team {
  readonly #browser: Browser;
  readonly #page: Page;
  readonly #members: Member[] = [];

  private constructor(browser: Browser, page: Page) {
    this.#browser = browser;
    this.#page = page;
  }

  static async create(browser: Browser): Promise<Team> {
    const { stdout } = await promisify(execFile)(process.execPath, [
      '--disable-warning=ExperimentalWarning',
      'packages/server/src/admin-cli.ts',
      'create-admin',
    ]);
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/');
    const team = new Team(browser, page);
    await accept(page, tokenOf(stdout.trim()), `admin-${unique()}`);
    return team;
  }

  /** Calls the API as the administrator. */
  api<T>(method: string, path: string, body?: unknown): Promise<T> {
    return callApi<T>(this.#page, method, path, body);
  }

  invite(): Promise<NewLink> {
    return this.api('POST', '/api/admin/invitations');
  }

  /** Someone with an account, signed in on the join page. */
  async member(name: string, options: MemberOptions = {}): Promise<Member> {
    const context = await this.#browser.newContext(options.context);
    const page = await context.newPage();
    const member = new Member(name, page);
    this.#members.push(member);
    await page.goto('/');
    const { url } = await this.invite();
    member.me = await accept(page, tokenOf(url), `${name}-${unique()}`);
    await callApi(page, 'PATCH', '/api/me', { displayName: name });
    await page.reload();
    return member;
  }

  /** Someone who is in the office. */
  async enter(name: string, options: MemberOptions = {}): Promise<Member> {
    const member = await this.member(name, options);
    await member.enter(options.start);
    return member;
  }

  /** Takes away all decorations, which stay when the people who placed them are gone. */
  async clearDecorations(): Promise<void> {
    await this.#page.evaluate(
      (groups) =>
        new Promise<void>((resolve) => {
          const socket = new WebSocket(`ws://${location.host}/ws`);
          const say = (message: object) => socket.send(JSON.stringify(message));
          socket.onopen = () => say({ type: 'hello', browserId: 'team', instanceId: 'team' });
          socket.onclose = () => resolve();
          socket.onmessage = ({ data }) => {
            const message = JSON.parse(data as string) as { type: string };
            if (message.type !== 'welcome') return;
            for (const group of groups) say({ type: 'clear-decorations', group });
            socket.close();
          };
        }),
      Object.keys(GROUPS),
    );
  }

  /** Everybody leaves, and their desks become free. */
  async clear(): Promise<void> {
    await Promise.all(
      this.#members.splice(0).map(async (member) => {
        await this.api('DELETE', `/api/admin/accounts/${member.me.id}`).catch(() => {});
        await member.page.context().close();
      }),
    );
  }
}

/** One person with a browser, in the real office. */
export class Member {
  readonly name: string;
  page: Page;
  me!: Me;
  at: Point = { x: 0, y: 0 };
  peers: string[] = [];
  zone: string | null = null;

  constructor(name: string, page: Page) {
    this.name = name;
    this.page = page;
    this.follow(page);
  }

  /** Reads what the server tells this page, which is more exact than looking at the map. */
  follow(page: Page): void {
    this.page = page;
    page.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        if (page !== this.page || typeof payload !== 'string') return;
        const message = safeParse(payload);
        if (message?.type === 'welcome') {
          const self = message.players.find(({ id }) => id === message.id)!;
          this.at = { x: self.x, y: self.y };
        } else if (message?.type === 'state') {
          for (const [id, x, y] of message.players) if (id === this.me.id) this.at = { x, y };
        } else if (message?.type === 'peers') {
          this.peers = message.peers;
          this.zone = message.zone;
        }
      }),
    );
  }

  async enter(start: MemberOptions['start'] = []): Promise<void> {
    await this.page.addInitScript(countReceivedMedia);
    await this.page.reload();
    for (const label of start) await this.page.getByText(label, { exact: true }).click();
    await this.page.getByRole('button', { name: 'Enter the office' }).click();
    await this.isInside();
  }

  /** Goes straight back into the office, without the join page. */
  async reload(): Promise<void> {
    await this.page.reload();
    await this.isInside();
  }

  async isInside(): Promise<void> {
    await expect(this.page.getByRole('toolbar', { name: 'Controls' })).toBeVisible();
    await expect(this.page.locator('.office-map canvas')).toBeVisible();
  }

  control(kind: Kind) {
    return this.page.locator(`.hud-bar [data-kind=${kind}]`);
  }

  async turnOn(...kinds: Kind[]): Promise<void> {
    for (const kind of kinds) {
      await this.control(kind).click();
      await this.expectOn(kind, true);
    }
  }

  async expectOn(kind: Kind, on: boolean): Promise<void> {
    await expect(this.control(kind)).toHaveAttribute('aria-pressed', String(on));
  }

  async hasTouch(): Promise<boolean> {
    return this.page.evaluate(() => navigator.maxTouchPoints > 0);
  }

  /** Taps on a place on the map that is in view. */
  async tap(place: Point): Promise<void> {
    const { x, y } = await this.#onScreen(place);
    await this.page.touchscreen.tap(x, y);
  }

  /** Starts walking, by the way that a tap would take. A mouse does nothing on the map. */
  async setOff(place: Point): Promise<void> {
    await this.page.waitForFunction(() => window.kwekGame);
    await this.page.evaluate((place) => window.kwekGame!.walkTo(place), place);
  }

  /** Walks to a place. On a touch screen by tapping, in stages when it is far away. */
  async walkTo(place: Point): Promise<void> {
    if (!(await this.hasTouch())) {
      await this.setOff(place);
      await expect.poll(() => distance(this.at, place), { timeout: 20_000 }).toBeLessThan(0.3);
      return;
    }
    const { width, height } = this.page.viewportSize()!;
    for (let stage = 0; stage < 15; stage++) {
      if (distance(this.at, place) < 0.3) return;
      let goal = this.at;
      for (const point of [...findRoute(MAP, this.at, place), place]) {
        const { x, y } = await this.#onScreen(point);
        // Controls and notices cover the edges.
        if (x < 30 || x > width - 30 || y < 90 || y > height - 150) continue;
        goal = point;
      }
      await this.tap(goal);
      await expect.poll(() => distance(this.at, goal), { timeout: 15_000 }).toBeLessThan(0.3);
    }
    throw new Error(`Did not arrive at (${place.x}, ${place.y})`);
  }

  /** Into a zone, at its free place closest to the middle. */
  async walkInto(zoneId: string): Promise<void> {
    await this.walkTo(placeIn(zoneId));
    await expect.poll(() => this.zone).toBe(zoneId);
  }

  received(): Promise<Bytes> {
    return this.page.evaluate(() =>
      (window as unknown as { receivedMedia(): Promise<Bytes> }).receivedMedia(),
    );
  }

  async receivedDuring(ms: number): Promise<Bytes> {
    const before = await this.received();
    await this.page.waitForTimeout(ms);
    const after = await this.received();
    return { audio: after.audio - before.audio, video: after.video - before.video };
  }

  /** Audio or video is arriving right now. */
  async receives(kind: 'audio' | 'video', timeout = 5000): Promise<void> {
    await expect
      .poll(async () => (await this.receivedDuring(200))[kind], { timeout })
      .toBeGreaterThan(0);
  }

  async receivesNothing(ms = 1500): Promise<void> {
    expect(await this.receivedDuring(ms)).toEqual({ audio: 0, video: 0 });
  }

  async #onScreen(place: Point): Promise<Point> {
    const { width, height, ratio } = await this.page.evaluate(() => {
      const map = document.querySelector('.office-map')!;
      return { width: map.clientWidth, height: map.clientHeight, ratio: devicePixelRatio };
    });
    const zoom = chooseZoom(width, height, ratio);
    const size = TILE_SIZE * zoom;
    // The view follows the middle of the body, half an avatar above the feet.
    const left = viewStart(this.at.x * size, width * ratio, MAP.width * size);
    const top = viewStart(this.at.y * size - 12 * zoom, height * ratio, MAP.height * size);
    return { x: (place.x * size - left) / ratio, y: (place.y * size - top) / ratio };
  }
}

export const placeIn = (zoneId: string): Point => placeInZone(MAP, MAP.zones.get(zoneId)!)!;

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export async function callApi<T>(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const { status, text } = await page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(path, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, text: await response.text() };
    },
    { method, path, body },
  );
  if (status >= 400) throw new Error(`${method} ${path}: ${status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

const accept = (page: Page, token: string, username: string) =>
  callApi<Me>(page, 'POST', '/api/links/accept-invitation', {
    token,
    username,
    password: PASSWORD,
  });

const tokenOf = (text: string) => text.split('#invite=')[1]!;
const unique = () => randomBytes(4).toString('hex');

function safeParse(payload: string): ToClient | null {
  try {
    return JSON.parse(payload) as ToClient;
  } catch {
    return null; // Not ours: LiveKit has a WebSocket too.
  }
}
