import {
  BLOCK_MS,
  canDecorate,
  computePeers,
  DANCE_MS,
  DECORATIONS,
  facing,
  GONE_AFTER_MS,
  MAX_DECORATIONS,
  MAX_PEOPLE,
  nearestBeside,
  nearestOutside,
  parseToServer,
  placeBeside,
  RESUME_MS,
  seatAt,
  step,
  STEP_MS,
  takenSeats,
  zoneAt,
  WAVE_PAUSE_MS,
  type Area,
  type Block,
  type Decoration,
  type DeskSetup,
  type Direction,
  type Facing,
  type GameMap,
  type Me,
  type MediaState,
  type Peers,
  type Player,
  type Point,
  type ToClient,
  type ToServer,
} from '@kwek/shared';
import { Allowance } from '../allowance.ts';
import type {
  AccountEvents,
  ClaimStore,
  MediaServer,
  ObjectStore,
  SettingsStore,
  SignedIn,
} from '../contracts.ts';

/** How often `tick` should be called: 15 updates per second (P-2). */
export const TICK_MS = 1000 / 15;
/** Steps that may arrive at once after a network hiccup. More of them wait for their time. */
const STEP_BURST = 10;
const MAX_WAITING_STEPS = 10;
/** How long someone may take to reload before their other tabs hear that the place is free. */
const VACANT_AFTER_MS = 5000;
/** People do not appear on top of each other if another spawn point is free. */
const SPAWN_ROOM = 1;

/** Shorter than anyone picks two emojis, so a modified client cannot flood the others. */
const EMOJI_PAUSE_MS = 250;

/**
 * What one person can send (NFR-12). Walking takes 30 steps per second, and after a network hiccup
 * the steps of many seconds arrive at once. Anything else goes to everyone or into the database.
 */
const MESSAGES = { most: 1500, perSecond: 60 };
const STEP_COST = 1;
const OTHER_COST = 6;

const SILENT: MediaState = { microphone: false, camera: false, screen: false };

/** The part of a WebSocket the world needs, so tests can use a plain object. */
export interface Connection {
  send(data: string): void;
  close(code: number, reason: string): void;
}

export interface WorldOptions {
  map: GameMap;
  claims: ClaimStore;
  objects: ObjectStore;
  settings: Pick<SettingsStore, 'read'>;
  media: MediaServer;
  livekitUrl: string | null;
  /** Milliseconds on a clock that never goes back. */
  now: () => number;
}

/** One open page. Of all pages of a person, at most one is `entering` or `inside` (FR-5). */
interface Client {
  connection: Connection;
  signedIn: SignedIn;
  state: 'new' | 'waiting' | 'entering' | 'inside' | 'closed';
  browserId: string;
  instanceId: string;
  /** While waiting: when to say that the other one has closed. */
  vacantAt: number;
  toldVacant: boolean;
}

/** Someone with a place on the map, also for a while after their connection was lost. */
interface Person {
  me: Me;
  client: Client | null;
  at: Point;
  zone: string | null;
  seat: string | null;
  facing: Facing;
  media: MediaState;
  /** Whether others see them: from entering until GONE_AFTER_MS after a loss (FR-8). */
  visible: boolean;
  moved: boolean;
  /** When their dance ends (FR-46). */
  danceUntil: number | null;
  /** When they showed their last emoji. */
  emojiAt: number;
  /** When they last waved at each person. */
  wavedAt: Map<string, number>;
  /** Steps that are allowed right now. Grows with time, so nobody walks faster than others. */
  credit: number;
  creditAt: number;
  waitingSteps: { seq: number; direction: Direction }[];
  receivedSeq: number;
  ack: number;
  sentAck: number;
  goneAt: number;
  forgetAt: number;
}

interface AreaBlocks {
  ownerId: string;
  people: Map<string, { displayName: string; until: number }>;
}

/** Everyone's position, conversations and claimed areas. The server decides all of it. */
export class World implements AccountEvents {
  readonly #options: WorldOptions;
  readonly #clients = new Set<Client>();
  /** The one page of each person that is in the space or about to enter it. */
  readonly #live = new Map<string, Client>();
  readonly #people = new Map<string, Person>();
  readonly #blocks = new Map<string, AreaBlocks>();
  /** Until when people are unavailable, also while they are away (FR-51). */
  readonly #unavailable = new Map<string, number>();
  readonly #allowance: Allowance;
  #peers: Peers = new Map();
  /** The zone in the last `peers` message to each person. */
  readonly #sentZones = new Map<string, string | null>();
  #areas: Area[] = [];
  #decorations: Decoration[] = [];

  constructor(options: WorldOptions) {
    this.#options = options;
    this.#allowance = new Allowance({ ...MESSAGES, now: options.now });
    this.#areas = this.#readAreas();
    this.#decorations = options.objects.decorations();
  }

  /** A signed-in page connected. Returns what to do with its messages and its end. */
  connect(connection: Connection, signedIn: SignedIn) {
    const client: Client = {
      connection,
      signedIn,
      state: 'new',
      browserId: '',
      instanceId: '',
      vacantAt: Infinity,
      toldVacant: false,
    };
    this.#clients.add(client);
    return {
      receive: (raw: string) => {
        if (client.state === 'closed') return;
        const message = parseToServer(raw);
        const cost = message?.type === 'input' ? STEP_COST : OTHER_COST;
        // By person, so that connecting again does not help.
        if (!this.#allowance.use(signedIn.me.id, cost))
          this.#end(client, 1008, 'Too many messages');
        else if (message) this.#receive(client, message);
      },
      /** `lastSeen` is when we last heard from it, which can be before we noticed the loss. */
      closed: (lastSeen = this.#options.now()) => this.#closed(client, lastSeen),
    };
  }

  /** Runs everything that depends on time. Call it every TICK_MS. */
  tick(): void {
    const now = this.#options.now();
    for (const person of this.#people.values()) this.#walk(person);
    this.#endBlocks(now);
    for (const [id, until] of this.#unavailable) if (now >= until) this.#setUnavailable(id, null);
    for (const person of this.#people.values()) {
      if (person.danceUntil !== null && now >= person.danceUntil) this.#dance(person, false);
    }
    for (const [id, person] of this.#people) {
      if (person.client) continue;
      if (person.visible && now >= person.goneAt) this.#disappear(person);
      if (now >= person.forgetAt) this.#people.delete(id);
    }
    for (const client of this.#clients) {
      if (client.state === 'waiting' && now >= client.vacantAt) {
        client.vacantAt = Infinity;
        client.toldVacant = true;
        this.#send(client, { type: 'vacant' });
      }
    }
    this.#sendPositions();
  }

  // --- Account changes ---

  profileChanged(me: Me): void {
    for (const client of this.#clientsOf(me.id)) client.signedIn = { ...client.signedIn, me };
    const person = this.#people.get(me.id);
    if (person) {
      person.me = me;
      if (person.visible) this.#broadcastPlayer(person);
    }
    for (const blocks of this.#blocks.values()) {
      const block = blocks.people.get(me.id);
      if (!block) continue;
      block.displayName = me.displayName;
      this.#sendBlocks(blocks.ownerId);
    }
    this.claimsChanged();
    this.#decorationsChanged();
  }

  sessionsEnded(userId: string, sessionIds: readonly string[]): void {
    const ended = this.#clientsOf(userId).filter((client) =>
      sessionIds.includes(client.signedIn.sessionId),
    );
    const live = this.#live.get(userId);
    for (const client of ended) this.#signOut(client);
    if (!live || !ended.includes(live)) return;
    const person = this.#people.get(userId);
    if (person?.visible) this.#disappear(person);
    this.#removeFromMedia(userId);
  }

  accessRemoved(userId: string): void {
    for (const client of this.#clientsOf(userId)) this.#signOut(client);
    const person = this.#people.get(userId);
    if (person?.visible) this.#disappear(person);
    this.#people.delete(userId);
    this.#unavailable.delete(userId);
    this.#allowance.forget(userId);
    // Also when they are not here: a token they got earlier must not work any more (FR-25).
    this.#removeFromMedia(userId);
    this.#decorationsChanged();
  }

  claimsChanged(): void {
    const areas = this.#readAreas();
    if (JSON.stringify(areas) === JSON.stringify(this.#areas)) return;
    this.#areas = areas;
    this.#broadcast({ type: 'areas', areas });
    for (const [areaId, blocks] of this.#blocks) {
      if (areas.some((area) => area.id === areaId && area.ownerId === blocks.ownerId)) continue;
      this.#blocks.delete(areaId);
      for (const id of blocks.people.keys()) {
        this.#sendTo(id, { type: 'readmitted', area: areaId });
      }
      this.#sendBlocks(blocks.ownerId);
    }
  }

  desksAssigned(userIds: readonly string[]): void {
    this.claimsChanged();
    for (const id of userIds) {
      const area = this.#areas.find(({ ownerId }) => ownerId === id)?.id ?? null;
      this.#sendTo(id, { type: 'desk-assigned', area });
    }
  }

  settingsChanged(): void {
    this.#broadcast({ type: 'time-zone', timeZone: this.#options.settings.read().timeZone });
  }

  // --- Pages: one per person (FR-5, FR-43, FR-44) ---

  #receive(client: Client, message: ToServer): void {
    const id = client.signedIn.me.id;
    if (message.type === 'hello') {
      if (client.state !== 'new') return;
      client.browserId = message.browserId;
      client.instanceId = message.instanceId;
      const live = this.#live.get(id);
      if (live && live.instanceId !== client.instanceId) {
        client.state = 'waiting';
        this.#send(client, { type: 'occupied', sameBrowser: live.browserId === client.browserId });
        return;
      }
      // The same page again, before we noticed that its old connection was lost.
      if (live) this.#end(live, 4000, 'Reconnected');
      void this.#enter(client);
    } else if (message.type === 'takeover') {
      if (client.state !== 'waiting') return;
      const live = this.#live.get(id);
      if (live) {
        this.#loseLive(live);
        live.state = 'waiting';
        this.#send(live, { type: 'replaced', sameBrowser: live.browserId === client.browserId });
      }
      // The other page may still be in LiveKit, even if we lost it.
      this.#removeFromMedia(id);
      void this.#enter(client);
    } else if (client.state === 'inside') {
      const person = this.#people.get(id);
      if (person) this.#act(person, message);
    }
  }

  async #enter(client: Client): Promise<void> {
    const { id } = client.signedIn.me;
    client.state = 'entering';
    client.vacantAt = Infinity;
    client.toldVacant = false;
    this.#live.set(id, client);
    for (const other of this.#clientsOf(id)) {
      if (other.state !== 'waiting') continue;
      other.vacantAt = Infinity;
      if (!other.toldVacant) continue;
      other.toldVacant = false;
      this.#send(other, { type: 'occupied', sameBrowser: other.browserId === client.browserId });
    }

    let token: string;
    try {
      const { displayName: name } = client.signedIn.me;
      token = await this.#options.media.createToken({ id, name });
    } catch (error) {
      console.error('Creating a LiveKit token failed:', error);
      this.#end(client, 1011, 'Server error');
      return;
    }
    // It may have closed, or lost its place to another page, in the meantime.
    if (this.#live.get(id) !== client) return;

    const known = this.#people.get(id);
    const visible = [...this.#people.values()].filter((person) => person.visible).length;
    if (!known?.visible && visible >= MAX_PEOPLE) {
      this.#send(client, { type: 'full' });
      this.#end(client, 4429, 'Full');
      return;
    }
    this.#place(client, known, token);
  }

  #place(client: Client, known: Person | undefined, token: string): void {
    const now = this.#options.now();
    const { me } = client.signedIn;
    client.state = 'inside';
    const person: Person = {
      me,
      client,
      at: known?.at ?? this.#spawnPoint(),
      zone: null,
      seat: null,
      facing: known?.facing ?? 'down',
      media: SILENT,
      visible: true,
      moved: false,
      danceUntil: null,
      emojiAt: -Infinity,
      wavedAt: known?.wavedAt ?? new Map<string, number>(),
      credit: known?.credit ?? STEP_BURST,
      creditAt: known?.creditAt ?? now,
      waitingSteps: [],
      receivedSeq: 0,
      ack: 0,
      sentAck: 0,
      goneAt: Infinity,
      forgetAt: Infinity,
    };
    // They may have been removed from an area while they were away (FR-30).
    const closed = this.#closedAreasFor(me.id);
    const zone = zoneAt(this.#options.map, person.at);
    if (zone && closed.has(zone.id)) {
      person.at = nearestOutside(this.#options.map, zone, person.at, closed);
    }
    // Somebody can have taken their seat while they were away.
    const seat = seatAt(this.#options.map, person.at)?.id;
    if (seat && this.#closedFor(me.id).has(seat)) {
      person.at = nearestBeside(this.#options.map, person.at, closed);
    }
    person.zone = zoneAt(this.#options.map, person.at)?.id ?? null;
    person.seat = seatAt(this.#options.map, person.at)?.id ?? null;
    this.#people.set(me.id, person);

    const player = this.#toPlayer(person);
    const type = known?.visible ? 'player' : 'joined';
    this.#broadcast({ type, player }, client);
    this.#send(client, {
      type: 'welcome',
      id: me.id,
      players: [...this.#people.values()]
        .filter((other) => other.visible)
        .map((other) => this.#toPlayer(other)),
      areas: this.#areas,
      timeZone: this.#options.settings.read().timeZone,
      decorations: this.#decorations,
      closedAreas: [...this.#closedAreasFor(me.id)].map((area) => ({
        area,
        remainingMs: this.#blocks.get(area)!.people.get(me.id)!.until - now,
      })),
      livekit: { url: this.#options.livekitUrl, token },
    });
    this.#updatePeers(me.id);
    // Someone else can have sat down at their own desk while they were away (FR-56).
    if (person.seat !== null) this.#unseat(person);
    if ([...this.#blocks.values()].some((blocks) => blocks.ownerId === me.id)) {
      this.#sendBlocks(me.id);
    }
  }

  #spawnPoint(): Point {
    const { spawns } = this.#options.map;
    const people = [...this.#people.values()].filter((person) => person.visible);
    const free = spawns.filter((spawn) =>
      people.every(({ at }) => Math.hypot(at.x - spawn.x, at.y - spawn.y) >= SPAWN_ROOM),
    );
    const choice = free.length > 0 ? free : spawns;
    return choice[Math.floor(Math.random() * choice.length)]!;
  }

  #closed(client: Client, lastSeen: number): void {
    if (client.state === 'closed') return;
    client.state = 'closed';
    this.#clients.delete(client);
    this.#loseLive(client, lastSeen);
  }

  /** Closes a connection from our side. */
  #end(client: Client, code: number, reason: string): void {
    this.#closed(client, this.#options.now());
    client.connection.close(code, reason);
  }

  #signOut(client: Client): void {
    this.#send(client, { type: 'signed-out' });
    this.#end(client, 4401, 'Signed out');
  }

  /** Nobody hears a person any more once their page is gone, but they keep their place. */
  #loseLive(client: Client, lastSeen = this.#options.now()): void {
    const { id } = client.signedIn.me;
    if (this.#live.get(id) !== client) return;
    const now = this.#options.now();
    this.#live.delete(id);
    for (const other of this.#clientsOf(id)) {
      if (other.state === 'waiting') other.vacantAt = now + VACANT_AFTER_MS;
    }
    const person = this.#people.get(id);
    if (person?.client !== client) return;
    person.client = null;
    person.media = SILENT;
    person.waitingSteps = [];
    person.danceUntil = null;
    person.goneAt = lastSeen + GONE_AFTER_MS;
    person.forgetAt = now + RESUME_MS;
    this.#broadcastPlayer(person);
    this.#updatePeers();
  }

  #disappear(person: Person): void {
    person.visible = false;
    this.#broadcast({ type: 'left', id: person.me.id });
  }

  #removeFromMedia(id: string): void {
    this.#options.media.removePerson(id).catch((error: unknown) => {
      console.error('Removing someone from LiveKit failed:', error);
    });
  }

  // --- What people do ---

  #act(person: Person, message: ToServer): void {
    switch (message.type) {
      case 'input': {
        if (message.seq <= person.receivedSeq) return;
        person.receivedSeq = message.seq;
        const { seq, dx, dy, run } = message;
        // When too many wait, the oldest is skipped, so stopping and turning are never lost.
        if (person.waitingSteps.push({ seq, direction: { dx, dy, run } }) > MAX_WAITING_STEPS) {
          person.ack = person.waitingSteps.shift()!.seq;
        }
        this.#walk(person);
        break;
      }
      case 'media': {
        if (JSON.stringify(message.media) === JSON.stringify(person.media)) return;
        person.media = message.media;
        this.#broadcastPlayer(person);
        break;
      }
      case 'dance':
        // Someone who sits cannot start, and walking ends it.
        if (message.on && person.seat !== null) break;
        if (message.on !== (person.danceUntil !== null)) this.#dance(person, message.on);
        break;
      case 'emoji': {
        const now = this.#options.now();
        if (now - person.emojiAt < EMOJI_PAUSE_MS) break;
        person.emojiAt = now;
        this.#broadcast({ type: 'emoji', id: person.me.id, emoji: message.emoji });
        break;
      }
      case 'unavailable':
        this.#setUnavailable(person.me.id, message.minutes || null);
        break;
      case 'claim':
        this.#claim(person, message.area);
        break;
      case 'release':
        if (this.#options.claims.release(message.area, person.me.id)) this.claimsChanged();
        else this.#sendTo(person.me.id, { type: 'refused', reason: 'not-yours' });
        break;
      case 'remove':
        this.#remove(person, message.area, message.person);
        break;
      case 'readmit':
        this.#readmit(person, message.area, message.person);
        break;
      case 'go-to':
        this.#goTo(person, message.person);
        break;
      case 'wave':
        this.#wave(person, message.person);
        break;
      case 'decorate':
        this.#decorate(person, message.kind, message.x, message.y);
        break;
      case 'take-away':
        this.#options.objects.remove([message.id]);
        this.#decorationsChanged();
        break;
      case 'clear-decorations':
        if (person.me.role !== 'admin') break;
        this.#options.objects.remove(
          this.#decorations
            .filter(({ kind, by }) =>
              'group' in message
                ? DECORATIONS[kind]!.group === message.group
                : (by?.id ?? null) === message.person,
            )
            .map(({ id }) => id),
        );
        this.#decorationsChanged();
        break;
      case 'set-up-desk':
        if (this.#areas.some(({ ownerId }) => ownerId === person.me.id)) {
          this.#setUpDesk(person.me.id, message.setup);
        } else {
          this.#sendTo(person.me.id, { type: 'refused', reason: 'not-yours' });
        }
        break;
      case 'take-from-desk': {
        if (person.me.role !== 'admin') break;
        const area = this.#areas.find(({ id }) => id === message.area);
        if (!area?.ownerId || !area.setup) break;
        const things = area.setup.things.filter((thing) => thing !== message.thing);
        this.#setUpDesk(area.ownerId, { ...area.setup, things });
        break;
      }
    }
  }

  /** Takes the waiting steps for which enough time has passed. */
  #walk(person: Person): void {
    if (person.waitingSteps.length === 0) return;
    const { map, now } = this.#options;
    const time = now();
    person.credit = Math.min(STEP_BURST, person.credit + (time - person.creditAt) / STEP_MS);
    person.creditAt = time;
    const closed = this.#closedFor(person.me.id);
    let walked = false;
    while (person.waitingSteps.length > 0) {
      const { seq, direction } = person.waitingSteps[0]!;
      const walks = direction.dx !== 0 || direction.dy !== 0;
      if (walks && person.credit < 1) break;
      if (walks) person.credit--;
      walked ||= walks;
      person.waitingSteps.shift();
      person.ack = seq;
      const look = facing(direction, person.facing);
      if (look !== person.facing) {
        person.facing = look;
        person.moved = true;
      }
      const at = step(map, person.at, direction, closed);
      if (at.x !== person.at.x || at.y !== person.at.y) this.#moveTo(person, at);
    }
    if (walked && person.danceUntil !== null) this.#dance(person, false);
  }

  #moveTo(person: Person, at: Point): void {
    const before = person.zone;
    person.at = at;
    person.zone = zoneAt(this.#options.map, at)?.id ?? null;
    person.moved = true;
    const seat = seatAt(this.#options.map, at)?.id ?? null;
    if (seat !== person.seat) {
      person.seat = seat;
      if (seat !== null) this.#unseat(person);
    }
    // Inside one zone everyone stays connected, wherever they walk.
    if (person.zone === null || person.zone !== before) this.#updatePeers();
  }

  /** Someone else can only be on this seat if the owner of the desk came to take it (FR-56). */
  #unseat(owner: Person): void {
    for (const person of this.#people.values()) {
      if (person === owner || !person.visible || person.seat !== owner.seat) continue;
      forgetSteps(person);
      const { map } = this.#options;
      this.#moveTo(person, nearestBeside(map, person.at, this.#closedAreasFor(person.me.id)));
      this.#sendTo(person.me.id, { type: 'unseated', ownerName: owner.me.displayName });
    }
  }

  /** Puts someone beside another person, where they could also have walked to (FR-119 to FR-121). */
  #goTo(person: Person, targetId: string): void {
    const { map } = this.#options;
    const { id } = person.me;
    const target = this.#people.get(targetId);
    if (target === person) return;
    if (!target?.visible) return this.#sendTo(id, { type: 'refused', reason: 'gone' });
    const others = [...this.#people.values()].filter((other) => other.visible && other !== person);
    const closed = target.zone !== null && this.#closedAreasFor(id).has(target.zone);
    const taken = others.map((other) => other.at);
    const at = closed ? null : placeBeside(map, target.at, taken);
    if (!at) return this.#sendTo(id, { type: 'refused', reason: 'kept-out' });
    forgetSteps(person);
    const [dx, dy] = [target.at.x - at.x, target.at.y - at.y];
    if (Math.abs(dx) >= Math.abs(dy)) person.facing = dx < 0 ? 'left' : 'right';
    else person.facing = dy < 0 ? 'up' : 'down';
    this.#moveTo(person, at);
    if (person.danceUntil !== null) this.#dance(person, false);
    this.#sendTo(id, { type: 'arrived', person: targetId });
  }

  #wave(person: Person, targetId: string): void {
    const now = this.#options.now();
    const { id } = person.me;
    if (targetId === id) return;
    const refuse = (reason: Extract<ToClient, { type: 'refused' }>['reason']) =>
      this.#sendTo(id, { type: 'refused', reason });
    if (!this.#people.get(targetId)?.client) return refuse('gone');
    if (this.#unavailable.has(targetId)) return refuse('unavailable');
    if (now - (person.wavedAt.get(targetId) ?? -Infinity) < WAVE_PAUSE_MS) {
      return refuse('just-waved');
    }
    person.wavedAt.set(targetId, now);
    this.#sendTo(targetId, { type: 'waved-at', by: id });
    this.#sendTo(id, { type: 'waved', person: targetId });
  }

  #dance(person: Person, on: boolean): void {
    person.danceUntil = on ? this.#options.now() + DANCE_MS : null;
    this.#broadcastPlayer(person);
  }

  /** Nobody hears or sees an unavailable person, and the other way round (FR-48). */
  #setUnavailable(id: string, minutes: number | null): void {
    if (minutes === null) {
      if (!this.#unavailable.delete(id)) return;
    } else {
      this.#unavailable.set(id, this.#options.now() + minutes * 60_000);
    }
    const person = this.#people.get(id);
    if (!person?.visible) return;
    this.#broadcastPlayer(person);
    this.#updatePeers();
  }

  /** Tells everyone at once whose connections or zone changed; `newcomer` is always told. */
  #updatePeers(newcomer?: string): void {
    const present = [...this.#people.values()].filter((person) => person.client);
    const previous = this.#peers;
    this.#peers = computePeers(
      present.map(({ me, at, zone }) => ({
        id: me.id,
        x: at.x,
        y: at.y,
        zone,
        unavailable: this.#unavailable.has(me.id),
      })),
      previous,
    );
    for (const person of present) {
      const { id } = person.me;
      const peers = this.#peers.get(id)!;
      const zoneChanged = person.zone !== this.#sentZones.get(id);
      if (id !== newcomer && !zoneChanged && sameSet(peers, previous.get(id))) continue;
      this.#sentZones.set(id, person.zone);
      this.#send(person.client!, { type: 'peers', peers: [...peers], zone: person.zone });
    }
  }

  #sendPositions(): void {
    const present = [...this.#people.values()].filter((person) => person.client);
    const moved = present.filter((person) => person.moved);
    const positions = moved.map(toPosition);
    for (const person of present) {
      if (moved.length === 0 && person.ack === person.sentAck) continue;
      // Someone who walks against a wall still hears where they are, to correct their own guess.
      const players =
        person.moved || person.ack === person.sentAck
          ? positions
          : [...positions, toPosition(person)];
      person.sentAck = person.ack;
      this.#send(person.client!, { type: 'state', ack: person.ack, players });
    }
    for (const person of moved) person.moved = false;
  }

  // --- Areas (FR-27 to FR-32) ---

  #claim(person: Person, areaId: string): void {
    const { map, claims } = this.#options;
    const refuse = (reason: Extract<ToClient, { type: 'refused' }>['reason']) =>
      this.#sendTo(person.me.id, { type: 'refused', reason });
    if (!map.zones.get(areaId)?.claimable) return refuse('not-yours');
    if (person.zone !== areaId) return refuse('not-inside');
    const result = claims.claim(areaId, person.me.id);
    if (result === 'ok') this.claimsChanged();
    else refuse(result);
  }

  // --- Objects (FR-100 to FR-116) ---

  #decorate({ me }: Person, kind: string, x: number, y: number): void {
    const refuse = (reason: 'no-room' | 'too-many') =>
      this.#sendTo(me.id, { type: 'refused', reason });
    const own = this.#decorations.filter(({ by }) => by?.id === me.id).length;
    if (me.role !== 'admin' && own >= MAX_DECORATIONS) return refuse('too-many');
    const { map, objects } = this.#options;
    if (!canDecorate(map, x, y) || !objects.add(kind, x, y, me.id)) return refuse('no-room');
    this.#decorationsChanged();
  }

  #decorationsChanged(): void {
    const decorations = this.#options.objects.decorations();
    if (JSON.stringify(decorations) === JSON.stringify(this.#decorations)) return;
    this.#decorations = decorations;
    this.#broadcast({ type: 'decorations', decorations });
  }

  #setUpDesk(ownerId: string, setup: DeskSetup): void {
    this.#options.objects.setUp(ownerId, setup);
    this.claimsChanged();
  }

  #owns(person: Person, areaId: string): boolean {
    return this.#areas.some((area) => area.id === areaId && area.ownerId === person.me.id);
  }

  #remove(owner: Person, areaId: string, personId: string): void {
    const ownerId = owner.me.id;
    if (!this.#owns(owner, areaId)) {
      this.#sendTo(ownerId, { type: 'refused', reason: 'not-yours' });
      return;
    }
    const person = this.#people.get(personId);
    if (!person?.visible || person === owner || person.zone !== areaId) {
      this.#sendTo(ownerId, { type: 'refused', reason: 'not-inside' });
      return;
    }
    const { map, now } = this.#options;
    const blocks = this.#blocks.get(areaId) ?? { ownerId, people: new Map() };
    this.#blocks.set(areaId, blocks);
    blocks.people.set(personId, {
      displayName: person.me.displayName,
      until: now() + BLOCK_MS,
    });
    forgetSteps(person);
    this.#sendTo(personId, {
      type: 'removed',
      area: areaId,
      ownerName: owner.me.displayName,
      remainingMs: BLOCK_MS,
    });
    const closed = this.#closedFor(personId);
    this.#moveTo(person, nearestOutside(map, map.zones.get(areaId)!, person.at, closed));
    this.#sendBlocks(ownerId);
  }

  #readmit(owner: Person, areaId: string, personId: string): void {
    if (!this.#owns(owner, areaId)) {
      this.#sendTo(owner.me.id, { type: 'refused', reason: 'not-yours' });
      return;
    }
    if (this.#blocks.get(areaId)?.people.delete(personId)) {
      this.#sendTo(personId, { type: 'readmitted', area: areaId });
    }
    this.#sendBlocks(owner.me.id);
  }

  #endBlocks(now: number): void {
    for (const [areaId, blocks] of this.#blocks) {
      let ended = false;
      for (const [personId, { until }] of blocks.people) {
        if (now < until) continue;
        blocks.people.delete(personId);
        ended = true;
        this.#sendTo(personId, { type: 'readmitted', area: areaId });
      }
      if (ended) this.#sendBlocks(blocks.ownerId);
      if (blocks.people.size === 0) this.#blocks.delete(areaId);
    }
  }

  /** The areas and seats that someone cannot walk into now. */
  #closedFor(personId: string): Set<string> {
    const others = [...this.#people.values()]
      .filter(({ me, visible, seat }) => visible && seat !== null && me.id !== personId)
      .map(({ at }) => at);
    const own = this.#areas.find((area) => area.ownerId === personId)?.id ?? null;
    return new Set([
      ...this.#closedAreasFor(personId),
      ...takenSeats(this.#options.map, others, own),
    ]);
  }

  #closedAreasFor(personId: string): Set<string> {
    const closed = new Set<string>();
    for (const [areaId, { people }] of this.#blocks) if (people.has(personId)) closed.add(areaId);
    return closed;
  }

  /** Tells an owner who is kept out of their area. */
  #sendBlocks(ownerId: string): void {
    const now = this.#options.now();
    const blocks: Block[] = [];
    for (const area of this.#blocks.values()) {
      if (area.ownerId !== ownerId) continue;
      for (const [personId, { displayName, until }] of area.people) {
        blocks.push({ personId, displayName, remainingMs: until - now });
      }
    }
    this.#sendTo(ownerId, { type: 'blocks', blocks });
  }

  #readAreas(): Area[] {
    const claims = new Map(this.#options.claims.all().map((claim) => [claim.areaId, claim]));
    const setups = this.#options.objects.setups();
    return [...this.#options.map.zones.values()]
      .filter((zone) => zone.claimable)
      .map(({ id }) => {
        const claim = claims.get(id);
        const setup = claim && setups.get(claim.userId);
        return {
          id,
          ownerId: claim?.userId ?? null,
          ownerName: claim?.ownerName ?? null,
          ...(setup && { setup }),
        };
      });
  }

  // --- Sending ---

  #clientsOf(userId: string): Client[] {
    return [...this.#clients].filter((client) => client.signedIn.me.id === userId);
  }

  #broadcast(message: ToClient, except?: Client): void {
    const data = JSON.stringify(message);
    for (const { client } of this.#people.values()) {
      if (client && client !== except) client.connection.send(data);
    }
  }

  #broadcastPlayer(person: Person): void {
    this.#broadcast({ type: 'player', player: this.#toPlayer(person) });
  }

  #toPlayer(person: Person): Player {
    const { me, at, facing, media, client } = person;
    const until = this.#unavailable.get(me.id);
    return {
      id: me.id,
      displayName: me.displayName,
      avatar: me.avatar,
      x: at.x,
      y: at.y,
      facing,
      media,
      online: client !== null,
      dancing: person.danceUntil !== null,
      unavailableMs: until === undefined ? null : Math.max(0, until - this.#options.now()),
    };
  }

  /** To someone who is in the space; others learn it from their next welcome. */
  #sendTo(personId: string, message: ToClient): void {
    const client = this.#people.get(personId)?.client;
    if (client) this.#send(client, message);
  }

  #send(client: Client, message: ToClient): void {
    client.connection.send(JSON.stringify(message));
  }
}

/** Steps they sent before knowing that we moved them would walk them somewhere they did not choose. */
function forgetSteps(person: Person): void {
  person.ack = person.receivedSeq;
  person.waitingSteps = [];
}

const toPosition = ({ me, at, facing }: Person): [string, number, number, Facing] => [
  me.id,
  at.x,
  at.y,
  facing,
];

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string> | undefined): boolean =>
  a.size === b?.size && [...a].every((item) => b.has(item));
