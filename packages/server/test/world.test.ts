import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BLOCK_MS,
  DANCE_MS,
  GONE_AFTER_MS,
  RESUME_MS,
  seatAt,
  SPEED,
  STEP_MS,
  WAVE_PAUSE_MS,
  type Axis,
  type Decoration,
  type DeskSetup,
  type GameMap,
  type Me,
  type Point,
  type ToClient,
  type ToServer,
  zoneAt,
} from '@kwek/shared';
import { asciiMap, withSeats } from '../../shared/test/ascii-map.ts';
import type { Claim, ClaimStore, ObjectStore } from '../src/contracts.ts';
import { TICK_MS, World, type Connection } from '../src/world/world.ts';

type Message<T extends ToClient['type']> = Extract<ToClient, { type: T }>;

class FakeClaims implements ClaimStore {
  claims: Claim[] = [];
  all() {
    return [...this.claims];
  }
  claim(areaId: string, userId: string) {
    if (this.claims.some((claim) => claim.userId === userId)) return 'already-own-one';
    if (this.claims.some((claim) => claim.areaId === areaId)) return 'taken';
    this.claims.push({ areaId, userId, ownerName: userId });
    return 'ok';
  }
  release(areaId: string, userId: string) {
    const before = this.claims.length;
    this.claims = this.claims.filter((claim) => claim.areaId !== areaId || claim.userId !== userId);
    return this.claims.length < before;
  }
  assign() {
    return false;
  }
  keepOnly() {}
}

class FakeObjects implements ObjectStore {
  placed: Decoration[] = [];
  bySomeone = new Map<string, DeskSetup>();
  #id = 0;
  decorations() {
    return [...this.placed];
  }
  add(kind: string, x: number, y: number, userId: string) {
    if (this.placed.some((item) => item.x === x && item.y === y)) return false;
    this.placed.push({ id: ++this.#id, kind, x, y, by: { id: userId, displayName: userId } });
    return true;
  }
  remove(ids: readonly number[]) {
    this.placed = this.placed.filter(({ id }) => !ids.includes(id));
  }
  setups() {
    return new Map(this.bySomeone);
  }
  setUp(userId: string, setup: DeskSetup) {
    this.bySomeone.set(userId, setup);
  }
}

const me = (id: string, change: Partial<Me> = {}): Me => ({
  id,
  username: id,
  displayName: id,
  avatar: 0,
  role: 'member',
  ...change,
});

// Zones: A and B are desks, m is a meeting room.
const OFFICE = asciiMap(
  '####################',
  '#S.................#',
  '#..................#',
  '#....AAA....mmm....#',
  '#....AAA....mmm....#',
  '#....AAA....mmm....#',
  '#..................#',
  '#....BBB...........#',
  '#....BBB...........#',
  '#..................#',
  '####################',
);

let time: number;
let claims: FakeClaims;
let objects: FakeObjects;
let timeZone: string;
let media: { createToken: ReturnType<typeof vi.fn>; removePerson: ReturnType<typeof vi.fn> };
let world: World;
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function start(map: GameMap = OFFICE) {
  world = new World({
    map,
    claims,
    objects,
    settings: { read: () => ({ timeZone }) },
    media: media as never,
    livekitUrl: 'ws://media',
    now: () => time,
  });
}
beforeEach(() => {
  time = 1_000_000;
  claims = new FakeClaims();
  objects = new FakeObjects();
  timeZone = 'Europe/Brussels';
  media = {
    createToken: vi.fn(({ id }: { id: string }) => Promise.resolve(`token of ${id}`)),
    removePerson: vi.fn(() => Promise.resolve()),
  };
  start();
});

/** Lets time pass, with ticks as on the server. */
function pass(ms: number) {
  for (const end = time + ms; time < end;) {
    time = Math.min(end, time + TICK_MS);
    world.tick();
  }
}

class Page implements Connection {
  messages: ToClient[] = [];
  closed: number | null = null;
  seq = 0;
  readonly id: string;
  readonly #link: ReturnType<World['connect']>;

  constructor(id: string, { session = `session of ${id}`, change = {} } = {}) {
    this.id = id;
    this.#link = world.connect(this, { me: me(id, change), sessionId: session });
  }
  send(data: string) {
    this.messages.push(JSON.parse(data) as ToClient);
  }
  close(code: number) {
    this.closed = code;
    this.#link.closed();
  }
  /** The connection ends without us asking for it. */
  lose(lastSeen?: number) {
    this.#link.closed(lastSeen);
  }
  say(message: ToServer) {
    this.#link.receive(JSON.stringify(message));
  }
  async hello(instanceId = `page of ${this.id}`, browserId = 'browser') {
    this.say({ type: 'hello', browserId, instanceId });
    await flush();
    return this;
  }
  all<T extends ToClient['type']>(type: T): Message<T>[] {
    return this.messages.filter((message): message is Message<T> => message.type === type);
  }
  last<T extends ToClient['type']>(type: T): Message<T> | undefined {
    return this.all(type).at(-1);
  }
  get peers() {
    return this.last('peers')?.peers;
  }
  /** Where this page last heard that someone is. */
  sees(id: string): Point | undefined {
    let at: Point | undefined;
    for (const message of this.messages) {
      if (message.type === 'welcome') at = message.players.find((player) => player.id === id);
      if (message.type === 'joined' && message.player.id === id) at = message.player;
      if (message.type === 'player' && message.player.id === id) at = message.player;
      if (message.type === 'state') {
        const place = message.players.find(([other]) => other === id);
        if (place) at = { x: place[1], y: place[2] };
      }
      if (message.type === 'left' && message.id === id) at = undefined;
    }
    return at && { x: at.x, y: at.y };
  }
  input(dx: Axis, dy: Axis, run = false) {
    this.say({ type: 'input', seq: ++this.seq, dx, dy, run });
  }
  /** Walks horizontally first, then vertically, as fast as allowed. */
  walkTo(x: number, y: number) {
    for (const axis of ['x', 'y'] as const) {
      for (let steps = 0; steps < 200; steps++) {
        const delta = { x, y }[axis] - this.sees(this.id)![axis];
        if (Math.abs(delta) < 0.11) break;
        const direction = Math.sign(delta) as Axis;
        this.input(axis === 'x' ? direction : 0, axis === 'y' ? direction : 0);
        time += STEP_MS;
        world.tick();
      }
    }
  }
}

/** One step of walking, in tiles. */
const STEP = (SPEED * STEP_MS) / 1000;

const enter = (id: string, options?: ConstructorParameters<typeof Page>[1]) =>
  new Page(id, options).hello();

describe('joining (FR-5, FR-7)', () => {
  it('welcomes someone with everyone, the areas and a token', async () => {
    const a = await enter('a');
    const b = await enter('b');
    const welcome = b.last('welcome')!;
    expect(welcome.players.map((player) => player.id)).toEqual(['a', 'b']);
    expect(welcome.livekit).toEqual({ url: 'ws://media', token: 'token of b' });
    expect(welcome.areas).toEqual([
      { id: 'A', ownerId: null, ownerName: null },
      { id: 'B', ownerId: null, ownerName: null },
    ]);
    expect(a.last('joined')?.player).toMatchObject({ id: 'b', online: true });
    expect(b.messages[1]).toMatchObject({ type: 'peers', peers: ['a'], zone: null });
  });

  it('lets 30 people in and tells the next one that it is full (NFR-1)', async () => {
    for (let i = 0; i < 30; i++) await enter(`p${i}`);
    const late = await enter('late');
    expect(late.last('welcome')).toBeUndefined();
    expect(late.last('full')).toBeDefined();
    expect(late.closed).toBe(4429);
  });

  it('spreads people over free spawn points', async () => {
    start(asciiMap('S.S.S.S'));
    const pages = [await enter('a'), await enter('b'), await enter('c'), await enter('d')];
    expect(new Set(pages.map((page) => page.sees(page.id)!.x)).size).toBe(4);
  });

  it('lets a page try again when LiveKit gives no token', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    media.createToken.mockRejectedValueOnce(new Error('no'));
    const a = await enter('a');
    expect(a.closed).toBe(1011);
    expect((await enter('a')).last('welcome')).toBeDefined();
  });
});

describe('moving (FR-6, P-2)', () => {
  it('moves by steps, tells everyone and acknowledges', async () => {
    const a = await enter('a');
    const b = await enter('b');
    pass(100);
    a.input(1, 0);
    a.input(1, 0);
    pass(TICK_MS);
    expect(b.sees('a')!.x).toBeCloseTo(1.5 + 2 * STEP);
    expect(a.last('state')?.ack).toBe(2);
    expect(b.last('state')?.ack).toBe(0);
  });

  it('sends nothing while nobody moves (NFR-10)', async () => {
    const a = await enter('a');
    pass(1000);
    const count = a.messages.length;
    pass(5000);
    expect(a.messages.length).toBe(count);
  });

  it('acknowledges steps against a wall to the walker only', async () => {
    const a = await enter('a');
    const b = await enter('b');
    // Two tenths of a tile of room are left in the corner.
    for (let i = 0; i < 5; i++) a.input(0, -1);
    pass(1000);
    a.messages = [];
    b.messages = [];
    a.input(0, -1);
    pass(TICK_MS);
    expect(a.last('state')).toMatchObject({
      ack: 6,
      players: [['a', 1.5, expect.any(Number), 'up']],
    });
    expect(b.messages).toEqual([]);
  });

  it('does not let a modified client walk faster', async () => {
    const a = await enter('a');
    for (let second = 0; second < 2; second++) {
      for (let i = 0; i < 500; i++) a.input(1, 0);
      pass(1000);
    }
    // At most 2 seconds of walking at 6 tiles per second, and a burst of 10 steps.
    expect(a.sees('a')!.x - 1.5).toBeLessThanOrEqual(12 + 10 * STEP + 0.01);
    expect(a.last('state')?.ack).toBe(1000);
  });

  it('AC-40: runs at twice the speed, also with a modified client (FR-53)', async () => {
    start(asciiMap('S' + '.'.repeat(60)));
    const a = await enter('a');
    const b = await enter('b');
    for (let i = 0; i < 5; i++) {
      a.input(1, 0, true);
      b.input(1, 0);
    }
    pass(1000);
    expect(a.sees('a')!.x - 0.5).toBeCloseTo(2 * 5 * STEP);
    expect(b.sees('b')!.x - 0.5).toBeCloseTo(5 * STEP);
    const before = a.sees('a')!.x;
    for (let i = 0; i < 500; i++) a.input(1, 0, true);
    pass(1000);
    expect(a.sees('a')!.x - before).toBeLessThanOrEqual(2 * (SPEED + 10 * STEP) + 0.01);
  });

  it('ignores steps that were already done', async () => {
    const a = await enter('a');
    a.say({ type: 'input', seq: 5, dx: 1, dy: 0, run: false });
    a.say({ type: 'input', seq: 5, dx: 1, dy: 0, run: false });
    a.say({ type: 'input', seq: 4, dx: 1, dy: 0, run: false });
    pass(500);
    expect(a.sees('a')!.x).toBeCloseTo(1.5 + STEP);
  });
});

describe('conversations (FR-10 to FR-15)', () => {
  it('AC-2: connects at 3 tiles and disconnects beyond 4', async () => {
    const a = await enter('a');
    const b = await enter('b');
    b.walkTo(6.5, 1.5);
    expect(a.peers).toEqual([]);
    b.walkTo(4.3, 1.5);
    expect(a.peers).toEqual(['b']);
    expect(b.peers).toEqual(['a']);
    b.walkTo(5.3, 1.5);
    expect(a.peers).toEqual(['b']);
    b.walkTo(5.8, 1.5);
    expect(a.peers).toEqual([]);
    expect(b.peers).toEqual([]);
  });

  it('AC-3: does not connect the ends of a line', async () => {
    const [a, b, c] = [await enter('a'), await enter('b'), await enter('c')];
    c.walkTo(7.1, 1.5);
    b.walkTo(4.3, 1.5);
    expect([a.peers, c.peers]).toEqual([['b'], ['b']]);
    expect(b.peers).toEqual(['a', 'c']);
  });

  it('AC-4: a zone is closed to people next to it, and open to everyone in it', async () => {
    const [a, b, c] = [await enter('a'), await enter('b'), await enter('c')];
    a.walkTo(5.2, 4.5);
    expect(a.last('peers')).toEqual({ type: 'peers', peers: [], zone: 'A' });
    b.walkTo(4.5, 4.5);
    expect(a.peers).toEqual([]);
    c.walkTo(7.5, 5.5);
    expect(a.peers).toEqual(['c']);
    expect(b.peers).toEqual([]);
  });

  it('tells the zone and peers before the position', async () => {
    const a = await enter('a');
    a.walkTo(4.9, 4.5);
    a.messages = [];
    a.input(1, 0);
    expect(a.messages).toEqual([{ type: 'peers', peers: [], zone: 'A' }]);
  });

  it('shows what people say they send, and that they stopped when lost (FR-13, FR-37)', async () => {
    const a = await enter('a');
    const b = await enter('b');
    const on = { microphone: true, camera: false, screen: false };
    a.say({ type: 'media', media: on });
    expect(b.last('player')?.player).toMatchObject({ id: 'a', media: on, online: true });
    a.lose();
    expect(b.last('player')?.player).toMatchObject({ media: { microphone: false }, online: false });
    expect(b.peers).toEqual([]);
  });
});

describe('lost connections (FR-8, FR-9, FR-44)', () => {
  it('AC-8, AC-34: brings someone back to the same place', async () => {
    const a = await enter('a');
    const b = await enter('b');
    a.walkTo(3.5, 2.5);
    const place = a.sees('a');
    a.lose();
    pass(5000);
    // A reload has a new instance id.
    const back = await new Page('a').hello('another page');
    expect(back.last('occupied')).toBeUndefined();
    expect(back.sees('a')).toEqual(place);
    expect(back.peers).toEqual(['b']);
    expect(b.all('left')).toEqual([]);
    expect(b.last('player')?.player.online).toBe(true);
  });

  it('makes them disappear after 10 seconds but keeps the place for 30', async () => {
    const a = await enter('a');
    const b = await enter('b');
    a.walkTo(3.5, 2.5);
    const place = a.sees('a');
    a.lose();
    pass(GONE_AFTER_MS - 200);
    expect(b.all('left')).toEqual([]);
    pass(200);
    expect(b.all('left')).toEqual([{ type: 'left', id: 'a' }]);
    pass(RESUME_MS - GONE_AFTER_MS - 500);
    const back = await enter('a');
    expect(back.sees('a')).toEqual(place);
    expect(b.all('joined')).toHaveLength(1);

    back.lose();
    pass(RESUME_MS);
    expect((await enter('a')).sees('a')).toEqual({ x: 1.5, y: 1.5 });
  });

  it('counts the 10 seconds from the last sign of life', async () => {
    const a = await enter('a');
    const b = await enter('b');
    a.lose(time - 9000);
    pass(1000);
    expect(b.all('left')).toHaveLength(1);
  });

  it('lets the same page replace its own old connection', async () => {
    const old = await enter('a');
    const again = await enter('a');
    expect(old.closed).toBe(4000);
    expect(old.last('replaced')).toBeUndefined();
    expect(again.last('welcome')).toBeDefined();
  });

  it('gives no extra speed for reconnecting', async () => {
    let a = await enter('a');
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 10; j++) a.input(1, 0);
      a.lose();
      a = await enter('a');
    }
    expect(a.sees('a')!.x).toBeCloseTo(1.5 + 10 * STEP);
  });
});

describe('one open page (FR-5, FR-43)', () => {
  it('AC-32: keeps a second page out and the first undisturbed', async () => {
    const first = await new Page('a').hello('1', 'browser');
    first.messages = [];
    const second = await new Page('a').hello('2', 'browser');
    const phone = await new Page('a').hello('3', 'phone');
    expect(second.messages).toEqual([{ type: 'occupied', sameBrowser: true }]);
    expect(phone.messages).toEqual([{ type: 'occupied', sameBrowser: false }]);
    expect(first.messages).toEqual([]);
    second.input(1, 0);
    pass(100);
    expect(first.sees('a')).toBeUndefined();
    expect(media.createToken).toHaveBeenCalledTimes(1);
  });

  it('AC-33: moves the person to the page that takes over, at the same place', async () => {
    const first = await new Page('a').hello('1', 'browser');
    first.walkTo(3.5, 2.5);
    first.say({ type: 'media', media: { microphone: true, camera: true, screen: false } });
    const place = first.sees('a');
    const second = await new Page('a').hello('2', 'phone');
    second.say({ type: 'takeover' });
    await flush();
    expect(first.last('replaced')).toEqual({ type: 'replaced', sameBrowser: false });
    expect(first.closed).toBeNull();
    expect(media.removePerson).toHaveBeenCalledWith('a');
    expect(media.removePerson.mock.invocationCallOrder[0]).toBeLessThan(
      media.createToken.mock.invocationCallOrder[1]!,
    );
    expect(second.sees('a')).toEqual(place);
    expect(second.last('welcome')!.players[0]!.media).toEqual({
      microphone: false,
      camera: false,
      screen: false,
    });
    // The first one no longer controls anything, also not after a network loss.
    first.input(1, 0);
    pass(500);
    expect(second.sees('a')).toEqual(place);
    first.lose();
    const again = await new Page('a').hello('1', 'browser');
    expect(again.last('occupied')).toBeDefined();
    expect(second.last('replaced')).toBeUndefined();
  });

  it('says when the other page has closed, but not for a reload', async () => {
    const first = await new Page('a').hello('1');
    const second = await new Page('a').hello('2');
    first.lose();
    pass(2000);
    const reloaded = await new Page('a').hello('1b');
    pass(10_000);
    expect(second.last('vacant')).toBeUndefined();
    reloaded.lose();
    pass(5100);
    expect(second.all('vacant')).toHaveLength(1);
    pass(10_000);
    expect(second.all('vacant')).toHaveLength(1);

    // Someone else was faster.
    const third = await new Page('a').hello('3');
    expect(third.last('welcome')).toBeDefined();
    expect(second.messages.at(-1)).toMatchObject({ type: 'occupied' });
  });

  it('gives the place to only one of two pages that take over together', async () => {
    const first = await new Page('a').hello('1');
    const [second, third] = [await new Page('a').hello('2'), await new Page('a').hello('3')];
    second.say({ type: 'takeover' });
    third.say({ type: 'takeover' });
    await flush();
    expect(second.last('welcome')).toBeUndefined();
    expect(second.last('replaced')).toBeDefined();
    expect(third.last('welcome')).toBeDefined();
    expect(first.all('replaced')).toHaveLength(1);
  });

  it('does not let someone in who closed while entering', async () => {
    const b = await enter('b');
    const a = new Page('a');
    const entering = a.hello();
    a.lose();
    await entering;
    expect(b.last('joined')).toBeUndefined();
    expect(a.messages).toEqual([]);
  });
});

describe('claimed areas (FR-27 to FR-32)', () => {
  /** Two people in desk A, which belongs to the first. */
  async function owned() {
    const [a, b] = [await enter('a'), await enter('b')];
    a.walkTo(5.5, 4.5);
    a.say({ type: 'claim', area: 'A' });
    b.walkTo(6.5, 4.5);
    expect(a.peers).toEqual(['b']);
    return { a, b };
  }
  const inA = ({ x, y }: Point) => x >= 5 && x < 8 && y >= 3 && y < 6;

  it('AC-15: one owner for an area and one area for a person, never a meeting room', async () => {
    const { a, b } = await owned();
    expect(b.last('areas')?.areas[0]).toEqual({ id: 'A', ownerId: 'a', ownerName: 'a' });
    b.say({ type: 'claim', area: 'A' });
    expect(b.last('refused')?.reason).toBe('taken');
    a.say({ type: 'claim', area: 'B' });
    expect(a.last('refused')?.reason).toBe('not-inside');
    a.walkTo(8.5, 4.5);
    a.walkTo(8.5, 8.5);
    a.walkTo(7.5, 8.5);
    a.say({ type: 'claim', area: 'B' });
    expect(a.last('refused')?.reason).toBe('already-own-one');
    b.walkTo(12.5, 4.5);
    expect(b.last('peers')?.zone).toBe('m');
    b.say({ type: 'claim', area: 'm' });
    expect(b.last('refused')?.reason).toBe('not-yours');
    expect(claims.claims).toEqual([{ areaId: 'A', userId: 'a', ownerName: 'a' }]);
  });

  it('AC-16: puts someone out at once and keeps them out for 10 minutes', async () => {
    const { a, b } = await owned();
    b.messages = [];
    a.say({ type: 'remove', area: 'A', person: 'b' });
    expect(b.messages).toEqual([
      { type: 'removed', area: 'A', ownerName: 'a', remainingMs: BLOCK_MS },
      { type: 'peers', peers: [], zone: null },
    ]);
    expect(a.peers).toEqual([]);
    expect(a.last('blocks')?.blocks).toEqual([
      { personId: 'b', displayName: 'b', remainingMs: expect.closeTo(BLOCK_MS) as number },
    ]);
    pass(100);
    const outside = b.sees('b')!;
    expect(inA(outside)).toBe(false);

    b.walkTo(6.5, 4.5);
    expect(inA(b.sees('b')!)).toBe(false);
    b.lose();
    const back = await enter('b');
    expect(back.last('welcome')?.closedAreas).toMatchObject([{ area: 'A' }]);
    back.walkTo(6.5, 4.5);
    expect(inA(back.sees('b')!)).toBe(false);

    pass(BLOCK_MS);
    expect(back.last('readmitted')).toEqual({ type: 'readmitted', area: 'A' });
    expect(a.last('blocks')?.blocks).toEqual([]);
    back.walkTo(6.5, 4.5);
    expect(back.peers).toEqual(['a']);
  });

  it('keeps out someone whose connection was lost while they were removed', async () => {
    const { a, b } = await owned();
    b.lose();
    a.say({ type: 'remove', area: 'A', person: 'b' });
    expect(inA((await enter('b')).sees('b')!)).toBe(false);
  });

  it('lets the owner readmit someone', async () => {
    const { a, b } = await owned();
    a.say({ type: 'remove', area: 'A', person: 'b' });
    a.say({ type: 'readmit', area: 'A', person: 'b' });
    expect(b.last('readmitted')).toBeDefined();
    expect(a.last('blocks')?.blocks).toEqual([]);
    pass(100);
    b.walkTo(6.5, 4.5);
    expect(b.peers).toEqual(['a']);
  });

  it('tells the owner again who is kept out after a reload', async () => {
    const { a } = await owned();
    a.say({ type: 'remove', area: 'A', person: 'b' });
    a.lose();
    expect((await enter('a')).last('blocks')?.blocks).toMatchObject([{ personId: 'b' }]);
  });

  it('AC-17: refuses removal by others, and of people who are not inside', async () => {
    const { a, b } = await owned();
    const c = await enter('c');
    for (const page of [b, c]) {
      page.say({ type: 'remove', area: 'A', person: 'a' });
      page.say({ type: 'readmit', area: 'A', person: 'a' });
      page.say({ type: 'release', area: 'A' });
      expect(page.all('refused').map((message) => message.reason)).toEqual([
        'not-yours',
        'not-yours',
        'not-yours',
      ]);
    }
    a.say({ type: 'remove', area: 'A', person: 'c' });
    a.say({ type: 'remove', area: 'A', person: 'a' });
    expect(a.all('refused').map((message) => message.reason)).toEqual(['not-inside', 'not-inside']);
    expect(a.peers).toEqual(['b']);
  });

  it('tells people about a desk that an administrator gave or took (FR-97, AC-61, AC-65)', async () => {
    const { a, b } = await owned();
    const c = await enter('c');
    a.say({ type: 'remove', area: 'A', person: 'b' });
    claims.claims = [{ areaId: 'A', userId: 'c', ownerName: 'c' }];
    world.desksAssigned(['a', 'c', 'away']);
    expect(a.last('desk-assigned')?.area).toBeNull();
    expect(c.last('desk-assigned')?.area).toBe('A');
    expect(b.last('desk-assigned')).toBeUndefined();
    expect(b.last('areas')?.areas[0]).toMatchObject({ ownerId: 'c', ownerName: 'c' });
    expect(b.last('readmitted')?.area).toBe('A');
  });

  it('ends blocks when the area is given up or released by an administrator', async () => {
    const { a, b } = await owned();
    a.say({ type: 'remove', area: 'A', person: 'b' });
    a.say({ type: 'release', area: 'A' });
    expect(b.last('readmitted')).toBeDefined();
    expect(a.last('blocks')?.blocks).toEqual([]);
    expect(b.last('areas')?.areas[0]?.ownerId).toBeNull();

    a.say({ type: 'claim', area: 'A' });
    b.messages = [];
    claims.claims = [];
    world.claimsChanged();
    expect(b.last('areas')?.areas[0]?.ownerId).toBeNull();
  });

  it('AC-18: shows stored claims after a restart, also of people who are away (FR-29)', async () => {
    await owned();
    start();
    const c = await enter('c');
    expect(c.last('welcome')?.areas[0]).toEqual({ id: 'A', ownerId: 'a', ownerName: 'a' });
  });
});

describe('account changes (FR-25)', () => {
  it('AC-11: takes someone out at once when access is removed', async () => {
    const a = await enter('a');
    const waiting = await new Page('a').hello('2');
    const b = await enter('b');
    expect(b.peers).toEqual(['a']);
    world.accessRemoved('a');
    expect(a.last('signed-out')).toBeDefined();
    expect([a.closed, waiting.closed]).toEqual([4401, 4401]);
    expect(b.peers).toEqual([]);
    expect(b.all('left')).toEqual([{ type: 'left', id: 'a' }]);
    expect(media.removePerson).toHaveBeenCalledWith('a');
    a.input(1, 0);
    a.say({ type: 'takeover' });
    await flush();
    expect(b.sees('a')).toBeUndefined();
  });

  it('gives nothing to someone who lost access while entering', async () => {
    const a = new Page('a');
    const entering = a.hello();
    world.accessRemoved('a');
    await entering;
    expect(a.messages).toEqual([{ type: 'signed-out' }]);
  });

  it('closes only the pages of the sessions that ended', async () => {
    const a = await new Page('a', { session: '1' }).hello('1');
    const other = await new Page('a', { session: '2' }).hello('2');
    world.sessionsEnded('a', ['2']);
    expect(other.closed).toBe(4401);
    expect(a.closed).toBeNull();
    expect(media.removePerson).not.toHaveBeenCalled();
    world.sessionsEnded('a', ['1']);
    expect(a.last('signed-out')).toBeDefined();
    expect(media.removePerson).toHaveBeenCalledWith('a');
  });

  it('shows a new name and avatar to everyone (FR-2)', async () => {
    await enter('a');
    const b = await enter('b');
    world.profileChanged(me('a', { displayName: 'Ann', avatar: 3 }));
    expect(b.last('player')?.player).toMatchObject({ displayName: 'Ann', avatar: 3 });
  });
});

describe('dancing (FR-46, AC-36)', () => {
  const dancing = (page: Page) => page.last('player')?.player.dancing;

  it('is seen by everyone, until they stop or walk', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    a.say({ type: 'dance', on: true });
    expect(b.last('player')?.player).toMatchObject({ id: 'a', dancing: true });
    expect((await enter('c')).last('welcome')!.players[0]!.dancing).toBe(true);
    a.say({ type: 'dance', on: false });
    expect(dancing(b)).toBe(false);
    a.say({ type: 'dance', on: true });
    a.input(0, 0);
    expect(dancing(b)).toBe(true);
    a.input(1, 0);
    expect(dancing(b)).toBe(false);
  });

  it('stops by itself after a minute', async () => {
    const a = await enter('a');
    a.say({ type: 'dance', on: true });
    pass(DANCE_MS - 200);
    expect(dancing(a)).toBe(true);
    pass(300);
    expect(dancing(a)).toBe(false);
  });

  it('does not start on a chair', async () => {
    start(withSeats(OFFICE, [3, 1]));
    const a = await enter('a');
    a.walkTo(3.5, 1.5);
    a.say({ type: 'dance', on: true });
    expect(a.last('player')).toBeUndefined();
  });
});

describe('being unavailable (FR-47 to FR-51)', () => {
  const MINUTE = 60_000;

  it('AC-37: cuts both directions at once and gives them back', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    expect(a.peers).toEqual(['b']);
    a.say({ type: 'unavailable', minutes: 15 });
    expect([a.peers, b.peers]).toEqual([[], []]);
    expect(b.last('player')?.player).toMatchObject({ id: 'a', unavailableMs: 15 * MINUTE });
    a.say({ type: 'unavailable', minutes: 0 });
    expect([a.peers, b.peers]).toEqual([['b'], ['a']]);
    expect(b.last('player')?.player.unavailableMs).toBeNull();
  });

  it('AC-38: also holds in a meeting room', async () => {
    const [a, b, c] = [await enter('a'), await enter('b'), await enter('c')];
    a.walkTo(12.5, 4.5);
    a.say({ type: 'unavailable', minutes: 60 });
    b.walkTo(13.5, 4.5);
    c.walkTo(14.5, 4.5);
    expect([a.peers, b.peers, c.peers]).toEqual([[], ['c'], ['b']]);
    expect(b.last('peers')?.zone).toBe('m');
  });

  it('ends by itself', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    a.say({ type: 'unavailable', minutes: 15 });
    pass(15 * MINUTE - 200);
    expect(b.peers).toEqual([]);
    pass(300);
    expect(b.peers).toEqual(['a']);
    expect(a.last('player')?.player.unavailableMs).toBeNull();
  });

  it('AC-39: survives a reload and a longer absence, with the time that was left', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    a.say({ type: 'unavailable', minutes: 30 });
    pass(10 * MINUTE);
    a.lose();
    pass(1000);
    const back = await new Page('a').hello('another page');
    const left = (page: Page) =>
      page.last('welcome')!.players.find(({ id }) => id === 'a')!.unavailableMs!;
    expect(left(back)).toBeCloseTo(20 * MINUTE - 1000);
    expect(b.peers).toEqual([]);
    back.lose();
    pass(5 * MINUTE);
    expect(left(await enter('a'))).toBeCloseTo(15 * MINUTE - 1000);
    expect(b.peers).toEqual([]);
  });
});

describe('sitting (FR-54 to FR-56)', () => {
  // A chair at desk A, and one in the open.
  const ROOM = withSeats(OFFICE, [6, 4], [3, 1]);
  const seat = (page: Page, id: string) => seatAt(ROOM, page.sees(id)!)?.id;

  it('AC-41: a chair holds one person, also while their connection is lost', async () => {
    start(ROOM);
    const [a, b] = [await enter('a'), await enter('b')];
    a.walkTo(3.5, 1.5);
    b.walkTo(3.5, 1.5);
    expect([seat(b, 'a'), seat(b, 'b')]).toEqual(['seat-1', undefined]);
    a.lose();
    b.walkTo(3.5, 1.5);
    expect(seat(b, 'b')).toBeUndefined();
    const back = await enter('a');
    expect(seat(back, 'a')).toBe('seat-1');
    back.walkTo(5.5, 1.5);
    b.walkTo(3.5, 1.5);
    expect(seat(b, 'b')).toBe('seat-1');
  });

  it('AC-42: the owner takes the chair at their desk back, and nobody else does', async () => {
    start(ROOM);
    const [a, b] = [await enter('a'), await enter('b')];
    a.walkTo(5.5, 3.5);
    a.say({ type: 'claim', area: 'A' });
    b.walkTo(6.5, 4.5);
    b.say({ type: 'media', media: { microphone: true, camera: false, screen: false } });
    expect(seat(a, 'b')).toBe('seat-0');

    a.walkTo(6.5, 3.5);
    b.messages = b.messages.filter(({ type }) => type !== 'peers');
    a.walkTo(6.5, 4.5);
    expect(seat(a, 'a')).toBe('seat-0');
    expect(b.last('unseated')).toEqual({ type: 'unseated', ownerName: 'a' });
    expect(seat(b, 'b')).toBeUndefined();
    expect(zoneAt(ROOM, b.sees('b')!)?.id).toBe('A');
    // They stay connected and keep talking.
    expect(b.all('peers')).toEqual([]);
    expect(a.last('player')?.player.media.microphone).toBe(true);

    b.walkTo(6.5, 4.5);
    expect(seat(b, 'b')).toBeUndefined();
    expect(a.last('unseated')).toBeUndefined();
  });

  it('finds the chair taken after an absence', async () => {
    start(ROOM);
    let a = await enter('a');
    const b = await enter('b');
    a.walkTo(3.5, 1.5);
    a.lose();
    pass(GONE_AFTER_MS + 100);
    b.walkTo(3.5, 1.5);
    a = await enter('a');
    pass(100);
    expect([seat(a, 'a'), seat(a, 'b')]).toEqual([undefined, 'seat-1']);
  });

  it('gives an owner who returns their own chair', async () => {
    start(ROOM);
    let a = await enter('a');
    const b = await enter('b');
    a.walkTo(6.5, 4.5);
    a.say({ type: 'claim', area: 'A' });
    a.lose();
    pass(GONE_AFTER_MS + 100);
    b.walkTo(6.5, 4.5);
    expect(seat(b, 'b')).toBe('seat-0');
    a = await enter('a');
    pass(100);
    expect([seat(a, 'a'), seat(a, 'b')]).toEqual(['seat-0', undefined]);
    expect(b.last('unseated')).toBeDefined();
  });
});

describe('emojis (FR-68, AC-47)', () => {
  it('reach everyone, but not faster than anyone picks them', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    for (let i = 0; i < 100; i++) a.say({ type: 'emoji', emoji: '👍' });
    const shown = { type: 'emoji', id: 'a', emoji: '👍' };
    expect(b.all('emoji')).toEqual([shown]);
    expect(a.all('emoji')).toEqual([shown]);
    pass(1000);
    a.say({ type: 'emoji', emoji: '🎉' });
    a.say({ type: 'emoji', emoji: 'hello' });
    expect(b.all('emoji').map(({ emoji }) => emoji)).toEqual(['👍', '🎉']);
  });
});

describe('the time zone (FR-60, AC-44)', () => {
  it('is told on entering, and to everyone when it changes', async () => {
    const a = await enter('a');
    expect(a.last('welcome')?.timeZone).toBe('Europe/Brussels');
    timeZone = 'Pacific/Auckland';
    world.settingsChanged();
    expect(a.last('time-zone')).toEqual({ type: 'time-zone', timeZone: 'Pacific/Auckland' });
  });
});

describe('decorations (FR-100 to FR-116)', () => {
  const kinds = (page: Page) =>
    (page.last('decorations') ?? page.last('welcome'))!.decorations.map(({ kind }) => kind);

  it('shows a decoration to everyone, also to who comes later (FR-104, AC-66)', async () => {
    const a = await enter('a');
    const b = await enter('b');
    a.say({ type: 'decorate', kind: 'balloons', x: 3, y: 1 });
    const [placed] = b.last('decorations')!.decorations;
    expect(placed).toMatchObject({ kind: 'balloons', x: 3, y: 1, by: { id: 'a' } });
    const late = await enter('late');
    expect(late.last('welcome')!.decorations).toEqual([placed]);
    b.say({ type: 'take-away', id: placed!.id });
    expect(a.last('decorations')!.decorations).toEqual([]);
  });

  it('refuses walls, desks, rooms, chairs, doorways, taken and strange places (FR-101, AC-67)', async () => {
    const map = withSeats(OFFICE, [15, 8]);
    start({ ...map, doors: [{ x: 10, y: 9, width: 2, height: 1 }] });
    const a = await enter('a', { change: { role: 'admin' } });
    a.say({ type: 'decorate', kind: 'cake', x: 3, y: 1 });
    const bad: [number, number][] = [
      [0, 0],
      [5, 3],
      [12, 3],
      [15, 8],
      [11, 9],
      [1, 1],
      [3, 1],
      [-1, 4],
      [500, 4],
    ];
    for (const [x, y] of bad) {
      a.messages = a.messages.filter(({ type }) => type !== 'refused');
      a.say({ type: 'decorate', kind: 'cake', x, y });
      expect(a.last('refused')?.reason, `${x}, ${y}`).toBe('no-room');
    }
    expect(kinds(a)).toEqual(['cake']);
  });

  it('allows 5 for each person, and any number for administrators (FR-110, FR-114, AC-69)', async () => {
    const a = await enter('a');
    const b = await enter('b');
    const admin = await enter('admin', { change: { role: 'admin' } });
    for (let x = 2; x < 8; x++) a.say({ type: 'decorate', kind: 'pumpkin', x, y: 1 });
    expect(a.last('refused')?.reason).toBe('too-many');
    expect(kinds(b)).toHaveLength(5);
    b.say({ type: 'take-away', id: 1 });
    a.say({ type: 'decorate', kind: 'cake', x: 8, y: 1 });
    expect(kinds(b)).toHaveLength(5);
    for (let x = 2; x < 10; x++) admin.say({ type: 'decorate', kind: 'spider', x, y: 6 });
    expect(kinds(b)).toHaveLength(13);
  });

  it('lets only administrators clear a group or a person (FR-115, AC-72)', async () => {
    const a = await enter('a');
    const admin = await enter('admin', { change: { role: 'admin' } });
    a.say({ type: 'decorate', kind: 'snowman', x: 2, y: 1 });
    a.say({ type: 'decorate', kind: 'cake', x: 3, y: 1 });
    admin.say({ type: 'decorate', kind: 'presents', x: 4, y: 1 });
    a.say({ type: 'clear-decorations', group: 'christmas' });
    expect(kinds(a)).toHaveLength(3);
    admin.say({ type: 'clear-decorations', group: 'christmas' });
    expect(kinds(a)).toEqual(['cake']);
    admin.say({ type: 'clear-decorations', person: 'a' });
    expect(kinds(a)).toEqual([]);
  });

  it('does not block anyone (FR-103, AC-68)', async () => {
    const a = await enter('a', { change: { role: 'admin' } });
    for (let y = 2; y < 10; y++) a.say({ type: 'decorate', kind: 'pumpkin', x: 3, y });
    a.say({ type: 'decorate', kind: 'pumpkin', x: 3, y: 1 });
    a.walkTo(8.5, 1.5);
    expect(a.sees('a')!.x).toBeCloseTo(8.5, 0);
  });
});

describe('what is on a desk (FR-106 to FR-112)', () => {
  const setup: DeskSetup = { computer: 'old-computer', things: ['teddy-bear', 'mug'] };
  const setupOf = (page: Page, id: string) =>
    page.last('areas')!.areas.find((area) => area.id === id)!.setup;

  it('belongs to its owner and moves along to another desk (FR-109, AC-70)', async () => {
    const a = await enter('a');
    const b = await enter('b');
    a.say({ type: 'set-up-desk', setup });
    expect(a.last('refused')?.reason).toBe('not-yours');
    a.walkTo(6.5, 3.5);
    a.say({ type: 'claim', area: 'A' });
    a.say({ type: 'set-up-desk', setup });
    expect(setupOf(b, 'A')).toEqual(setup);
    a.say({ type: 'release', area: 'A' });
    expect(setupOf(b, 'A')).toBeUndefined();
    a.walkTo(6.5, 8.5);
    a.say({ type: 'claim', area: 'B' });
    expect(setupOf(b, 'B')).toEqual(setup);
  });

  it('is only changed by its owner and by administrators (FR-112, AC-71)', async () => {
    const a = await enter('a');
    const b = await enter('b');
    const admin = await enter('admin', { change: { role: 'admin' } });
    a.walkTo(6.5, 3.5);
    a.say({ type: 'claim', area: 'A' });
    a.say({ type: 'set-up-desk', setup });
    b.say({ type: 'take-from-desk', area: 'A', thing: 'teddy-bear' });
    expect(setupOf(a, 'A')).toEqual(setup);
    admin.say({ type: 'take-from-desk', area: 'A', thing: 'teddy-bear' });
    expect(setupOf(a, 'A')).toEqual({ computer: 'old-computer', things: ['mug'] });
  });
});

describe('going to someone (FR-119 to FR-123)', () => {
  it('AC-75: stands beside them in their room, facing them', async () => {
    const a = await enter('a');
    const b = await enter('b');
    b.walkTo(13.5, 4.5);
    a.say({ type: 'dance', on: true });
    a.input(1, 0);
    a.say({ type: 'go-to', person: 'b' });
    pass(100);
    expect(a.last('arrived')).toEqual({ type: 'arrived', person: 'b' });
    expect(a.last('peers')).toMatchObject({ zone: 'm', peers: ['b'] });
    expect(b.peers).toEqual(['a']);
    const at = b.sees('a')!;
    expect(at).toEqual(a.sees('a'));
    const away = Math.hypot(at.x - b.sees('b')!.x, at.y - b.sees('b')!.y);
    expect(away).toBeGreaterThan(0.8);
    expect(away).toBeLessThan(1.6);
    expect(b.last('state')!.players.find(([id]) => id === 'a')![3]).toBe('left');
    expect(b.last('player')!.player).toMatchObject({ id: 'a', dancing: false });
  });

  it('gives everyone their own place, and no chair', async () => {
    start(withSeats(OFFICE, [12, 4], [14, 4]));
    const target = await enter('target');
    target.walkTo(13.5, 4.5);
    const places = new Set<string>();
    for (const id of ['a', 'b', 'c', 'd']) {
      const page = await enter(id);
      page.say({ type: 'go-to', person: 'target' });
      pass(100);
      const at = page.sees(id)!;
      expect(zoneAt(OFFICE, at)?.id).toBe('m');
      expect([12.5, 14.5].includes(at.x) && at.y === 4.5).toBe(false);
      places.add(`${at.x},${at.y}`);
    }
    expect(places.size).toBe(4);
  });

  it('AC-76: keeps out who was asked to leave, until they may come back', async () => {
    const a = await enter('a');
    const b = await enter('b');
    b.walkTo(6.5, 4.5);
    b.say({ type: 'claim', area: 'A' });
    a.say({ type: 'go-to', person: 'b' });
    pass(100);
    expect(a.last('peers')?.zone).toBe('A');
    b.say({ type: 'remove', area: 'A', person: 'a' });
    pass(100);
    const outside = a.sees('a');
    a.say({ type: 'go-to', person: 'b' });
    pass(100);
    expect(a.last('refused')?.reason).toBe('kept-out');
    expect(a.sees('a')).toEqual(outside);
    b.say({ type: 'readmit', area: 'A', person: 'a' });
    a.say({ type: 'go-to', person: 'b' });
    expect(a.last('peers')?.zone).toBe('A');
  });

  it('does nothing for people who are not there, or for ourselves', async () => {
    const a = await enter('a');
    a.say({ type: 'go-to', person: 'nobody' });
    expect(a.last('refused')?.reason).toBe('gone');
    a.say({ type: 'go-to', person: 'a' });
    expect(a.all('refused')).toHaveLength(1);
    expect(a.last('arrived')).toBeUndefined();
  });
});

describe('waving (FR-127 to FR-131)', () => {
  it('AC-80: reaches only the person it is for, from any distance', async () => {
    const [a, b, c] = [await enter('a'), await enter('b'), await enter('c')];
    b.walkTo(13.5, 4.5);
    a.say({ type: 'wave', person: 'b' });
    expect(b.last('waved-at')).toEqual({ type: 'waved-at', by: 'a' });
    expect(a.last('waved')).toEqual({ type: 'waved', person: 'b' });
    expect(c.last('waved-at')).toBeUndefined();
  });

  it('AC-81: does not disturb someone unavailable', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    b.say({ type: 'unavailable', minutes: 15 });
    a.say({ type: 'wave', person: 'b' });
    expect(a.last('refused')?.reason).toBe('unavailable');
    b.say({ type: 'unavailable', minutes: 0 });
    a.say({ type: 'wave', person: 'b' });
    expect(b.all('waved-at')).toHaveLength(1);
  });

  it('AC-82: waits between two waves at one person, also after a reload', async () => {
    const [a, b, c] = [await enter('a'), await enter('b'), await enter('c')];
    a.say({ type: 'wave', person: 'b' });
    a.say({ type: 'wave', person: 'b' });
    expect(a.last('refused')?.reason).toBe('just-waved');
    a.say({ type: 'wave', person: 'c' });
    expect(c.all('waved-at')).toHaveLength(1);
    a.lose();
    const again = await enter('a');
    again.say({ type: 'wave', person: 'b' });
    expect(b.all('waved-at')).toHaveLength(1);
    pass(WAVE_PAUSE_MS);
    again.say({ type: 'wave', person: 'b' });
    expect(b.all('waved-at')).toHaveLength(2);
  });

  it('refuses people who are not there', async () => {
    const [a, b] = [await enter('a'), await enter('b')];
    b.lose();
    a.say({ type: 'wave', person: 'b' });
    expect(a.last('refused')?.reason).toBe('gone');
    a.say({ type: 'wave', person: 'a' });
    expect(a.all('refused')).toHaveLength(1);
  });
});
