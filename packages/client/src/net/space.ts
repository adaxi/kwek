import type {
  Area,
  Block,
  Decoration,
  DeskSetup,
  Direction,
  Facing,
  Group,
  MediaState,
  Player,
  ToClient,
  ToServer,
} from '@kwek/shared';
import { Emitter } from './emitter.ts';

export type SpaceStatus =
  | { kind: 'connecting' }
  | { kind: 'inside' }
  /** The connection was lost and is being restored. */
  | { kind: 'reconnecting' }
  /** Kwek is open elsewhere (FR-5). `vacant` when the other one has closed. */
  | { kind: 'occupied'; sameBrowser: boolean; vacant: boolean }
  | { kind: 'signed-out' }
  | { kind: 'full' };

/** Someone else's or our own state, as last heard from the server. */
export interface Person extends Player {
  /** `performance.now()` when the position arrived. */
  updatedAt: number;
  /** The `performance.now()` at which they are available again; null when they are. */
  unavailableUntil: number | null;
}

const RETRY_MS = [250, 500, 1000, 2000, 5000];
const BROWSER_ID_KEY = 'kwek.browser';

/**
 * The connection to the world server and everything it told us. The map, the controls and the
 * screens all read from here and listen to its events; none of them talks to the server directly.
 */
export class Space {
  status: SpaceStatus = { kind: 'connecting' };
  /** Our own account id. Empty before the first welcome. */
  selfId = '';
  readonly people = new Map<string, Person>();
  areas: Area[] = [];
  /** Everything that people put in the shared space (FR-104). */
  decorations: Decoration[] = [];
  /** Areas we are kept out of, with the `performance.now()` at which that ends. */
  readonly closedAreas = new Map<string, number>();
  /** Who is kept out of our own area; `until` is a `performance.now()` time. */
  blocks: (Block & { until: number })[] = [];
  peers: readonly string[] = [];
  zone: string | null = null;
  /** The office's time zone (FR-60). Empty before the first welcome. */
  timeZone = '';

  readonly onStatus = new Emitter<[SpaceStatus]>();
  /** We entered: at the start, after a reconnection and after a takeover. State was replaced. */
  readonly onWelcome = new Emitter<[Extract<ToClient, { type: 'welcome' }>]>();
  /** Someone joined, left or changed anything but their position. */
  readonly onPeople = new Emitter();
  /** New positions, with the last own input the server processed. */
  readonly onPositions = new Emitter<[ack: number]>();
  readonly onPeers = new Emitter<[{ peers: string[]; zone: string | null }]>();
  /** Areas, blocks or closed areas changed. */
  readonly onAreas = new Emitter();
  readonly onDecorations = new Emitter();
  readonly onRemoved = new Emitter<[Extract<ToClient, { type: 'removed' }>]>();
  readonly onRefused = new Emitter<[Extract<ToClient, { type: 'refused' }>['reason']]>();

  /** An administrator gave us this desk, or left us without one (FR-97). */
  readonly onDeskAssigned = new Emitter<[area: string | null]>();
  readonly onEmoji = new Emitter<[id: string, emoji: string]>();
  readonly onTimeZone = new Emitter();
  /** We stand beside this person now, as we asked (FR-119). */
  readonly onArrived = new Emitter<[person: string]>();
  /** Someone wants our attention (FR-128). */
  readonly onWavedAt = new Emitter<[by: string]>();
  /** Our own wave reached this person. */
  readonly onWaved = new Emitter<[person: string]>();
  /** The owner of the chair we sat on took it (FR-56). */
  readonly onUnseated = new Emitter<[ownerName: string]>();

  readonly #url: string;
  readonly #instanceId = crypto.randomUUID();
  #socket: WebSocket | null = null;
  #attempt = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #seq = 0;
  #media: MediaState = { microphone: false, camera: false, screen: false };
  #entered = false;
  /** Take over as soon as the server says that Kwek is open elsewhere. */
  #takeOver = false;

  constructor(url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) {
    this.#url = url;
  }

  get self(): Person | undefined {
    return this.people.get(this.selfId);
  }

  /** Our own claimed area. */
  get ownArea(): Area | undefined {
    return this.areas.find((area) => area.ownerId === this.selfId);
  }

  /** Areas that are closed for us right now. */
  closedNow(): Set<string> {
    const now = performance.now();
    return new Set([...this.closedAreas].filter(([, until]) => until > now).map(([id]) => id));
  }

  open(): void {
    clearTimeout(this.#retry);
    const socket = new WebSocket(this.#url);
    this.#socket = socket;
    socket.onopen = () =>
      this.#send({ type: 'hello', browserId: browserId(), instanceId: this.#instanceId });
    socket.onmessage = (event) => {
      if (socket === this.#socket) this.#receive(JSON.parse(event.data as string) as ToClient);
    };
    socket.onclose = () => {
      if (socket === this.#socket) this.#lost();
    };
  }

  close(): void {
    clearTimeout(this.#retry);
    const socket = this.#socket;
    this.#socket = null;
    socket?.close();
  }

  /** Enter here although Kwek is open elsewhere (FR-43). */
  takeover(): void {
    if (this.#socket) {
      this.#send({ type: 'takeover' });
    } else {
      this.#takeOver = true;
      this.open();
    }
  }

  /** Sends one movement step and returns its number, or null when it could not be sent. */
  move(direction: Direction): number | null {
    if (this.status.kind !== 'inside') return null;
    const { dx, dy, run = false } = direction;
    this.#send({ type: 'input', seq: ++this.#seq, dx, dy, run });
    return this.#seq;
  }

  setMedia(media: MediaState): void {
    this.#media = media;
    if (this.status.kind === 'inside') this.#send({ type: 'media', media });
  }

  dance(on: boolean): void {
    this.#send({ type: 'dance', on });
  }
  showEmoji(emoji: string): void {
    this.#send({ type: 'emoji', emoji });
  }
  /** For a number of minutes; 0 is available again (FR-47). */
  setUnavailable(minutes: number): void {
    this.#send({ type: 'unavailable', minutes });
  }

  claim(area: string): void {
    this.#send({ type: 'claim', area });
  }
  release(area: string): void {
    this.#send({ type: 'release', area });
  }
  remove(area: string, person: string): void {
    this.#send({ type: 'remove', area, person });
  }
  readmit(area: string, person: string): void {
    this.#send({ type: 'readmit', area, person });
  }

  /** Beside someone, wherever they are (FR-119). */
  goTo(person: string): void {
    this.#send({ type: 'go-to', person });
  }

  /** Asks for someone's attention (FR-127). */
  wave(person: string): void {
    this.#send({ type: 'wave', person });
  }

  decorate(kind: string, x: number, y: number): void {
    this.#send({ type: 'decorate', kind, x, y });
  }
  takeAway(id: number): void {
    this.#send({ type: 'take-away', id });
  }
  setUpDesk(setup: DeskSetup): void {
    this.#send({ type: 'set-up-desk', setup });
  }
  /** These three are for administrators (FR-115). */
  takeFromDesk(area: string, thing: string): void {
    this.#send({ type: 'take-from-desk', area, thing });
  }
  clearGroup(group: Group): void {
    this.#send({ type: 'clear-decorations', group });
  }
  clearPerson(person: string | null): void {
    this.#send({ type: 'clear-decorations', person });
  }

  #send(message: ToServer): void {
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
  }

  #setStatus(status: SpaceStatus): void {
    this.status = status;
    this.onStatus.emit(status);
  }

  #lost(): void {
    this.#socket = null;
    if (this.status.kind === 'signed-out' || this.status.kind === 'full') return;
    const waiting = this.status.kind === 'occupied';
    // After a takeover the other instance stays away; it only watches for the place to come free.
    if (!waiting) this.#setStatus({ kind: this.#entered ? 'reconnecting' : 'connecting' });
    const delay = RETRY_MS[Math.min(this.#attempt++, RETRY_MS.length - 1)]!;
    if (!waiting) this.#retry = setTimeout(() => this.open(), delay);
  }

  #receive(message: ToClient): void {
    const now = performance.now();
    switch (message.type) {
      case 'occupied':
        this.#attempt = 0;
        if (this.#takeOver) {
          this.#takeOver = false;
          this.#send({ type: 'takeover' });
          break;
        }
        this.#leave();
        this.#setStatus({ kind: 'occupied', sameBrowser: message.sameBrowser, vacant: false });
        break;
      case 'vacant':
        if (this.status.kind === 'occupied') this.#setStatus({ ...this.status, vacant: true });
        break;
      case 'replaced':
        this.#leave();
        this.#setStatus({ kind: 'occupied', sameBrowser: message.sameBrowser, vacant: false });
        break;
      case 'signed-out':
        this.#leave();
        this.#setStatus({ kind: 'signed-out' });
        break;
      case 'full':
        this.#setStatus({ kind: 'full' });
        break;
      case 'welcome':
        this.#attempt = 0;
        this.#takeOver = false;
        this.#entered = true;
        this.#seq = 0;
        this.selfId = message.id;
        this.people.clear();
        for (const player of message.players) {
          this.people.set(player.id, toPerson(player, now));
        }
        this.timeZone = message.timeZone;
        this.areas = message.areas;
        this.decorations = message.decorations;
        this.blocks = [];
        this.closedAreas.clear();
        for (const { area, remainingMs } of message.closedAreas) {
          this.closedAreas.set(area, now + remainingMs);
        }
        this.#setStatus({ kind: 'inside' });
        this.#send({ type: 'media', media: this.#media });
        this.onWelcome.emit(message);
        this.onPeople.emit();
        this.onAreas.emit();
        this.onDecorations.emit();
        break;
      case 'joined':
      case 'player': {
        this.people.set(message.player.id, toPerson(message.player, now));
        this.onPeople.emit();
        break;
      }
      case 'left':
        this.people.delete(message.id);
        this.onPeople.emit();
        break;
      case 'state':
        for (const [id, x, y, facing] of message.players) this.#place(id, x, y, facing, now);
        this.onPositions.emit(message.ack);
        break;
      case 'peers':
        this.peers = message.peers;
        this.zone = message.zone;
        this.onPeers.emit(message);
        break;
      case 'areas':
        this.areas = message.areas;
        this.onAreas.emit();
        break;
      case 'decorations':
        this.decorations = message.decorations;
        this.onDecorations.emit();
        break;
      case 'blocks':
        this.blocks = message.blocks.map((block) => ({ ...block, until: now + block.remainingMs }));
        this.onAreas.emit();
        break;
      case 'removed':
        this.closedAreas.set(message.area, now + message.remainingMs);
        this.onRemoved.emit(message);
        this.onAreas.emit();
        break;
      case 'readmitted':
        this.closedAreas.delete(message.area);
        this.onAreas.emit();
        break;
      case 'emoji':
        this.onEmoji.emit(message.id, message.emoji);
        break;
      case 'time-zone':
        this.timeZone = message.timeZone;
        this.onTimeZone.emit();
        break;
      case 'desk-assigned':
        this.onDeskAssigned.emit(message.area);
        break;
      case 'arrived':
        this.onArrived.emit(message.person);
        break;
      case 'waved-at':
        this.onWavedAt.emit(message.by);
        break;
      case 'waved':
        this.onWaved.emit(message.person);
        break;
      case 'unseated':
        this.onUnseated.emit(message.ownerName);
        break;
      case 'refused':
        this.onRefused.emit(message.reason);
        break;
    }
  }

  #place(id: string, x: number, y: number, facing: Facing, now: number): void {
    const person = this.people.get(id);
    if (person) Object.assign(person, { x, y, facing, updatedAt: now });
  }

  #leave(): void {
    this.people.clear();
    this.peers = [];
    this.zone = null;
  }
}

const toPerson = (player: Player, now: number): Person => ({
  ...player,
  updatedAt: now,
  unavailableUntil: player.unavailableMs === null ? null : now + player.unavailableMs,
});

/** Tells this browser apart from others, for the wording of the "already open" screen. */
function browserId(): string {
  try {
    let id = localStorage.getItem(BROWSER_ID_KEY);
    if (!id) localStorage.setItem(BROWSER_ID_KEY, (id = crypto.randomUUID()));
    return id;
  } catch {
    return 'private';
  }
}
