import {
  daylight,
  facing,
  parseMap,
  seatAt,
  STEP_MS,
  STILL,
  takenSeats,
  TILE_SIZE,
  zoneAt,
  type Decoration,
  type DeskSetup,
  type Direction,
  type Facing,
  type Point,
  type TiledMap,
} from '@kwek/shared';
import office from '@kwek/shared/office.json';
import * as Phaser from 'phaser';
import type { CreateGame, Decorating, DecorationPoint, Game, GameOptions } from '../contracts.ts';
import type { Space } from '../net/space.ts';
import { h } from '../ui/dom.ts';
import { Avatar, type Pose } from './avatar.ts';
import './game.css';
import { Keys } from './keys.ts';
import { Labels } from './labels.ts';
import { Office } from './office.ts';
import { Prediction } from './prediction.ts';
import { Track } from './track.ts';
import { chooseZoom, rememberedZoom, rememberZoom, viewStart, Zoom } from './view.ts';
import { Walker } from './walker.ts';

const TILED = office as unknown as TiledMap;
const MAP = parseMap(TILED);
/** The object with the computer of each desk, by the id of its area. */
const DESKS = new Map(
  [...MAP.seats.values()].flatMap(({ x, y, screens }) => {
    const zone = zoneAt(MAP, { x: x + 0.5, y: y + 0.5 });
    return zone?.claimable && screens !== null ? [[zone.id, screens] as const] : [];
  }),
);
/** After a pause this long, time that passed is skipped instead of walked. */
const MAX_FRAME_MS = 250;
/** A touch that moves farther, in CSS pixels, or stays longer is not a tap. */
const TAP = { distance: 12, time: 600 };
/** A second tap this soon and this near makes us run (FR-53). */
const DOUBLE_TAP = { distance: 40, time: 350 };
/** How often the names show the time that is left, and the office the time of day. */
const MINUTES_MS = 5000;
const DAYLIGHT_MS = 60_000;
/** For browsers that count what is scrolled in lines, in CSS pixels. */
const LINE_HEIGHT = 33;
/** Frames per second (P-8). Zooming lasts a moment, and shows every frame the screen can. */
const FPS = { normal: 30, zooming: 120 };
/** The middle of the body, from the feet, in pixels of art. */
const BODY_HEIGHT = 12;

declare global {
  interface Window {
    /** For the end-to-end tests. */
    kwekGame?: {
      frames(): number;
      position(): Point;
      walkTo(point: Point, run?: boolean): void;
      /** How someone is drawn; ourselves without an id. */
      pose(id?: string): { sitting: Facing | null; dancing: boolean; avatar: number } | null;
      litScreens(): number;
      /** Where a place in tiles is in the window, in CSS pixels. */
      onScreen(point: Point): Point;
      decorations(): { kind: string; x: number; y: number }[];
      /** What is on the desks that people changed, by the id of the desk. */
      setups(): Record<string, DeskSetup>;
      /** From 0, night, to 1, day. */
      daylight(): number;
    };
  }
}

export const createGame: CreateGame = async ({ parent, space }: GameOptions) => {
  const root = h('div', { class: 'game' });
  parent.append(root);
  let phaser: Phaser.Game | undefined;
  try {
    const ready = new Promise<Office>((resolve, reject) => {
      phaser = startPhaser(root, new Office(TILED, { resolve, reject }));
    });
    return new KwekGame(phaser!, await ready, root, space);
  } catch (error) {
    if (phaser) destroyPhaser(phaser);
    root.remove();
    throw error;
  }
};

class KwekGame implements Game {
  readonly #phaser: Phaser.Game;
  readonly #office: Office;
  readonly #root: HTMLElement;
  readonly #space: Space;
  readonly #labels = new Labels(MAP.zones.values());
  readonly #keys = new Keys(() => this.#wake());
  readonly #walker = new Walker(MAP);
  readonly #prediction = new Prediction(MAP);
  readonly #avatars = new Map<string, { avatar: Avatar; track: Track; updatedAt: number }>();
  readonly #poses = new Map<string, Pose>();
  readonly #cleanup: (() => void)[] = [];
  readonly #handle: NonNullable<Window['kwekGame']>;

  /** Set while someone decorates; clicks and taps then do not make us walk. */
  #decorating: {
    state: Decorating;
    isFree: (x: number, y: number) => boolean;
    onPoint: (point: DecorationPoint) => void;
  } | null = null;
  /** The decorations for which the closed tiles are marked now, or null when they are not. */
  #marked: readonly Decoration[] | null = null;
  #speaking: ReadonlySet<string> = new Set();
  #daylight = 1;
  #facing: Facing = 'down';
  /** Whether our last message to the server was a step. */
  #moving = false;
  readonly #zooming = new Zoom();
  /** Whether the person chose the zoom; otherwise it follows the size of the window. */
  #zoomed = false;
  #ratio = 1;
  #lastFrame: number | null = null;
  /** Time that has passed but was not walked yet. */
  #saved = 0;
  #active = true;
  #waking = 0;
  #frames = 0;

  constructor(phaser: Phaser.Game, office: Office, root: HTMLElement, space: Space) {
    this.#phaser = phaser;
    this.#office = office;
    this.#root = root;
    this.#space = space;
    for (const place of MAP.places) this.#labels.addPlace(place);
    root.append(this.#labels.element);
    phaser.canvas.setAttribute('role', 'img');
    phaser.canvas.setAttribute('aria-label', 'Map of the office with everyone in it');

    office.onFrame = (now) => this.#frame(now);
    phaser.events.on(Phaser.Core.Events.POST_RENDER, () => {
      this.#frames++;
      if (!this.#active) this.#sleep();
    });
    phaser.renderer.on('restorewebgl', () => this.#wake());

    this.#cleanup.push(
      space.onWelcome.on(() => this.#enter()),
      space.onPeople.on(() => this.#syncPeople()),
      space.onPositions.on((ack) => this.#syncPositions(ack)),
      space.onPeers.on(() => this.#syncPeers()),
      space.onAreas.on(() => this.#syncAreas()),
      space.onDecorations.on(() => this.#syncDecorations()),
      space.onEmoji.on((id, emoji) => this.#avatars.get(id)?.avatar.tag.say(emoji)),
      space.onUnseated.on(() => this.#walker.stop()),
      space.onArrived.on(() => this.#walker.stop()),
      space.onTimeZone.on(() => this.#showDaylight()),
      space.onStatus.on(({ kind }) => {
        if (kind !== 'inside') this.#stop();
      }),
    );
    const timers = [
      setInterval(() => this.#showTags(), MINUTES_MS),
      setInterval(() => this.#showDaylight(), DAYLIGHT_MS),
    ];
    this.#cleanup.push(() => timers.forEach((timer) => clearInterval(timer)));
    this.#listen();
    this.#handle = window.kwekGame = {
      frames: () => this.#frames,
      position: () => this.#prediction.position,
      walkTo: (point, run) => this.#walkTo(point, run),
      pose: (id = space.selfId) => {
        const pose = this.#poses.get(id);
        const avatar = this.#avatars.get(id)?.avatar.look;
        if (!pose || avatar === undefined) return null;
        return { sitting: pose.seat?.facing ?? null, dancing: pose.dancing, avatar };
      },
      litScreens: () => office.lit.size,
      onScreen: (point) => this.#toScreen(point),
      decorations: () => space.decorations.map(({ kind, x, y }) => ({ kind, x, y })),
      setups: () =>
        Object.fromEntries(space.areas.flatMap(({ id, setup }) => (setup ? [[id, setup]] : []))),
      daylight: () => this.#daylight,
    };
    this.#resize();
    this.#enter();
  }

  walkTo(place: Point): void {
    this.#walkTo(place);
  }

  decorate(
    state: Decorating | null,
    isFree: (x: number, y: number) => boolean,
    onPoint: (point: DecorationPoint) => void,
  ): void {
    this.#decorating = state && { state, isFree, onPoint };
    if (state) this.#walker.stop();
    this.#phaser.canvas.style.cursor = state?.kind ? 'crosshair' : '';
    this.#showDecorating();
  }

  #showDecorating(): void {
    const { state, isFree } = this.#decorating ?? {};
    const aim = state?.aim ?? null;
    // Only when it differs, because this looks at every tile and the mouse moves often.
    const marked = state?.kind ? this.#space.decorations : null;
    if (marked !== this.#marked) {
      this.#marked = marked;
      this.#office.showClosedTiles(MAP, marked && isFree!);
    }
    this.#office.showAim(state?.kind ?? null, aim, aim !== null && isFree!(aim.x, aim.y));
    this.#office.showSelected(state?.selected ?? null);
    this.#wake();
  }

  setSpeaking(ids: ReadonlySet<string>): void {
    this.#speaking = ids;
    this.#showTags();
  }

  destroy(): void {
    for (const clean of this.#cleanup) clean();
    cancelAnimationFrame(this.#waking);
    this.#keys.destroy();
    destroyPhaser(this.#phaser);
    this.#root.remove();
    if (window.kwekGame === this.#handle) delete window.kwekGame;
  }

  // Listening

  #listen(): void {
    const listening = new AbortController();
    const { signal } = listening;
    this.#cleanup.push(() => listening.abort());

    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) return this.#wake();
        this.#stop();
        this.#sleep();
      },
      { signal },
    );

    const resizes = new ResizeObserver(() => this.#resize());
    resizes.observe(this.#root);
    this.#cleanup.push(() => resizes.disconnect());
    // The size in CSS pixels can stay the same when the window moves to another screen.
    const watchRatio = () => {
      const screen = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      const changed = () => {
        this.#resize();
        watchRatio();
      };
      screen.addEventListener('change', changed, { once: true, signal });
    };
    watchRatio();

    let down: PointerEvent | null = null;
    let lastTap: PointerEvent | null = null;
    const { canvas } = this.#phaser;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        const used = event.pointerType !== 'mouse' || (this.#decorating && event.button === 0);
        down = event.isPrimary && used ? event : null;
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse') this.#point(event, 'hover');
      },
      { signal },
    );
    canvas.addEventListener(
      'pointerup',
      (event) => {
        const start = down;
        if (!start || !event.isPrimary) return;
        down = null;
        const distance = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);
        if (distance > TAP.distance || event.timeStamp - start.timeStamp > TAP.time) return;
        if (this.#decorating) {
          this.#point(event, event.pointerType === 'mouse' ? 'mouse' : 'touch');
          return;
        }
        if (event.pointerType === 'mouse') return;
        const previous = lastTap;
        lastTap = event;
        if (
          previous &&
          event.timeStamp - previous.timeStamp <= DOUBLE_TAP.time &&
          Math.hypot(event.clientX - previous.clientX, event.clientY - previous.clientY) <=
            DOUBLE_TAP.distance
        ) {
          // The first tap set the way already; since then the view moved with us.
          this.#walker.hurry();
          lastTap = null;
        } else {
          this.#tap(event);
        }
      },
      { signal },
    );
    canvas.addEventListener('pointercancel', () => (down = null), { signal });
    canvas.addEventListener(
      'wheel',
      (event) => {
        // Also with Ctrl, which is how a pinch on a touchpad arrives.
        event.preventDefault();
        // Many browsers turn scrolling with Shift sideways.
        const scrolled = event.deltaY || (event.shiftKey ? event.deltaX : 0);
        if (scrolled === 0) return;
        const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE;
        const distance = scrolled * (lines ? LINE_HEIGHT : 1);
        const by = event.ctrlKey ? 'pinch' : event.shiftKey ? 'fine' : 'wheel';
        this.#zooming.scroll(distance, by, this.#ratio, performance.now());
        this.#zoomed = true;
        this.#limitFrames(FPS.zooming);
        this.#wake();
      },
      { signal, passive: false },
    );
  }

  /** Walks to a tapped place; a tap on ourselves stops (FR-45). */
  #tap(event: PointerEvent): void {
    const { x, y } = this.#toMap(event);
    const self = this.#prediction.position;
    const dx = x - self.x * TILE_SIZE;
    const dy = y - self.y * TILE_SIZE;
    if (Math.abs(dx) <= 10 && dy >= -28 && dy <= 4) this.#stop();
    else this.#walkTo({ x: x / TILE_SIZE, y: y / TILE_SIZE });
  }

  /** The place of an event, in pixels of art. */
  #toMap(event: PointerEvent): Point {
    const bounds = this.#phaser.canvas.getBoundingClientRect();
    const { scrollX, scrollY } = this.#office.cameras.main;
    return {
      x: scrollX + ((event.clientX - bounds.left) * this.#ratio) / this.#zoom,
      y: scrollY + ((event.clientY - bounds.top) * this.#ratio) / this.#zoom,
    };
  }

  #toScreen(point: Point): Point {
    const bounds = this.#phaser.canvas.getBoundingClientRect();
    const { scrollX, scrollY } = this.#office.cameras.main;
    return {
      x: bounds.left + ((point.x * TILE_SIZE - scrollX) * this.#zoom) / this.#ratio,
      y: bounds.top + ((point.y * TILE_SIZE - scrollY) * this.#zoom) / this.#ratio,
    };
  }

  /** Tells who decorates where the mouse is, or where they clicked or tapped (FR-102). */
  #point(event: PointerEvent, by: DecorationPoint['by']): void {
    if (!this.#decorating) return;
    const { state, onPoint } = this.#decorating;
    const at = this.#toMap(event);
    const [x, y] = [Math.floor(at.x / TILE_SIZE), Math.floor(at.y / TILE_SIZE)];
    if (by === 'hover' && (!state.kind || (state.aim?.x === x && state.aim.y === y))) return;
    onPoint({ x, y, on: this.#office.decorationAt(at.x, at.y), by });
  }

  /** Lets the zoom glide on, with ourselves in the middle (FR-71). */
  #glide(elapsed: number): void {
    if (this.#zooming.resting) return;
    const rest = this.#zooming.advance(elapsed, performance.now());
    if (rest !== null) rememberZoom(rest, this.#ratio);
    // After this frame, because it starts the loop of frames again.
    if (this.#zooming.resting) queueMicrotask(() => this.#limitFrames(FPS.normal));
  }

  #limitFrames(limit: number): void {
    const { loop } = this.#phaser;
    if (loop.fpsLimit !== limit) loop.setFPSLimit(limit);
  }

  get #zoom(): number {
    return this.#zooming.value;
  }

  #walkTo(point: Point, run = false): void {
    if (this.#space.status.kind !== 'inside') return;
    this.#walker.goTo(point, this.#prediction.position, this.#closed(), run);
    this.#wake();
  }

  /** The areas and seats that we cannot walk into now. */
  #closed(): Set<string> {
    const { people, selfId, ownArea } = this.#space;
    const others = [...people.values()].filter(({ id }) => id !== selfId);
    return new Set([...this.#space.closedNow(), ...takenSeats(MAP, others, ownArea?.id ?? null)]);
  }

  // What the server tells

  /** Starts from what the server says, forgetting everything before. */
  #enter(): void {
    this.#walker.stop();
    this.#moving = false;
    for (const id of this.#avatars.keys()) this.#removeAvatar(id);
    const { self } = this.#space;
    if (self) {
      this.#prediction.reset(self);
      this.#facing = self.facing;
    }
    this.#syncPeople();
    this.#syncAreas();
    this.#syncDecorations();
    this.#syncPeers();
    this.#showDaylight();
  }

  #syncPeople(): void {
    for (const id of this.#avatars.keys()) if (!this.#space.people.has(id)) this.#removeAvatar(id);
    for (const [id, person] of this.#space.people) {
      if (this.#avatars.has(id)) continue;
      this.#avatars.set(id, {
        avatar: new Avatar(this.#office, this.#labels),
        track: new Track(person, person.facing),
        updatedAt: person.updatedAt,
      });
    }
    this.#syncTracks();
    this.#showTags();
    this.#syncPeers();
  }

  #removeAvatar(id: string): void {
    this.#avatars.get(id)?.avatar.destroy();
    this.#avatars.delete(id);
    this.#poses.delete(id);
  }

  #syncPositions(ack: number): void {
    this.#syncTracks();
    const { self } = this.#space;
    if (self) {
      const jumped = this.#prediction.reconcile(self, ack, this.#closed());
      if (jumped) this.#walker.stop();
      if (!this.#moving) this.#facing = self.facing;
    }
    this.#wake();
  }

  #syncTracks(): void {
    for (const [id, entry] of this.#avatars) {
      const person = this.#space.people.get(id)!;
      if (person.updatedAt === entry.updatedAt) continue;
      entry.updatedAt = person.updatedAt;
      entry.track.push(person, person.facing, person.updatedAt);
    }
  }

  #syncPeers(): void {
    const { peers, selfId, people, zone } = this.#space;
    for (const [id, { avatar }] of this.#avatars) {
      const person = people.get(id)!;
      const connected = id === selfId ? peers.length > 0 : peers.includes(id);
      avatar.show(person.avatar, person.online, connected, person.unavailableUntil !== null);
    }
    // The first one is what everyone starts with, before we know their own.
    this.#office.keepAvatars(new Set([0, ...[...people.values()].map((person) => person.avatar)]));
    this.#office.showZone(zone === null ? undefined : MAP.zones.get(zone));
    this.#wake();
  }

  #syncAreas(): void {
    this.#labels.setAreas(this.#space.areas, this.#space.selfId);
    const setups = new Map<number, DeskSetup>();
    for (const { id, setup } of this.#space.areas) {
      const desk = DESKS.get(id);
      if (setup && desk !== undefined) setups.set(desk, setup);
    }
    this.#office.showSetups(setups);
    this.#walker.replan(this.#prediction.position, this.#closed());
    this.#wake();
  }

  #syncDecorations(): void {
    this.#office.showDecorations(this.#space.decorations);
    this.#showDecorating();
  }

  #showTags(): void {
    const now = performance.now();
    for (const [id, { avatar }] of this.#avatars) {
      const person = this.#space.people.get(id);
      if (!person) continue;
      const { unavailableUntil: until } = person;
      const minutes = until === null ? null : Math.max(1, Math.ceil((until - now) / 60_000));
      avatar.tag.show(person, id === this.#space.selfId, this.#speaking.has(id), minutes);
    }
  }

  #showDaylight(): void {
    // In small steps, so that most minutes need no drawing.
    this.#daylight = Math.round(daylight(this.#space.timeZone, Date.now()) * 50) / 50;
    if (this.#office.showDaylight(this.#daylight)) this.#wake();
  }

  // Drawing

  #wake(): void {
    if (document.hidden || this.#waking || this.#phaser.loop.running) return;
    this.#waking = requestAnimationFrame(() => {
      this.#waking = 0;
      this.#phaser.loop.wake();
    });
  }

  /** Stops drawing until something happens (NFR-10). */
  #sleep(): void {
    cancelAnimationFrame(this.#waking);
    this.#waking = 0;
    this.#phaser.loop.sleep();
    this.#lastFrame = null;
  }

  #resize(): void {
    const { clientWidth, clientHeight } = this.#root;
    if (clientWidth === 0 || clientHeight === 0) return;
    const before = this.#ratio;
    this.#ratio = window.devicePixelRatio;
    if (!this.#zoomed || before !== this.#ratio) {
      this.#zooming.set(
        rememberedZoom(this.#ratio) ?? chooseZoom(clientWidth, clientHeight, this.#ratio),
      );
    }
    const width = Math.round(clientWidth * this.#ratio);
    const height = Math.round(clientHeight * this.#ratio);
    const { scale, canvas } = this.#phaser;
    scale.setZoom(1 / this.#ratio);
    scale.resize(width, height);
    // Phaser leaves the old size in the style when the ratio is 1.
    canvas.style.width = `${width / this.#ratio}px`;
    canvas.style.height = `${height / this.#ratio}px`;
    // A new size empties the canvas, so draw at once instead of at the next frame.
    if (!document.hidden) this.#phaser.loop.wake();
  }

  /** Stands still here, whatever we were doing. */
  #stop(): void {
    this.#walker.stop();
    this.#keys.release();
    if (this.#moving) this.#space.move(STILL);
    this.#moving = false;
    this.#wake();
  }

  #frame(now: number): void {
    // The first frame after a rest takes a step at once, so that keys respond without delay.
    const elapsed =
      this.#lastFrame === null
        ? STEP_MS
        : Math.min(Math.max(0, now - this.#lastFrame), MAX_FRAME_MS);
    if (this.#lastFrame === null) this.#saved = 0;
    this.#lastFrame = now;
    this.#saved += elapsed;
    while (this.#saved >= STEP_MS) {
      this.#saved -= STEP_MS;
      this.#step();
    }
    this.#prediction.settle(elapsed);
    this.#glide(elapsed);
    this.#active = this.#moving || !this.#prediction.settled || !this.#zooming.resting;

    const self = this.#prediction.shown(this.#saved / STEP_MS);
    // Before the avatars, whose name tags need the scale that this sets.
    this.#look(self);
    const screens = new Set<number>();
    for (const [id, { avatar, track }] of this.#avatars) {
      const own = id === this.#space.selfId;
      const other = track.at(now);
      const at = own ? self : other;
      const moving = own ? this.#moving : other.moving;
      // Where they are, not where they are drawn, which is still on its way after a correction.
      const seat = moving ? null : seatAt(MAP, own ? this.#prediction.position : other);
      const dancing = !moving && !seat && this.#space.people.get(id)?.dancing === true;
      const pose = { at, facing: own ? this.#facing : other.facing, moving, dancing, seat };
      this.#poses.set(id, pose);
      avatar.place(pose, now, this.#zoom);
      if (seat?.screens != null) screens.add(seat.screens);
      if ((!own && other.active) || dancing) this.#active = true;
    }
    this.#office.showScreens(screens);
  }

  /** One step of STEP_MS, here and on the server. */
  #step(): void {
    const closed = this.#closed();
    let direction: Direction = this.#keys.direction;
    if (direction.dx !== 0 || direction.dy !== 0) this.#walker.stop();
    else direction = this.#walker.next(this.#prediction.position, closed);

    if (direction.dx === 0 && direction.dy === 0) {
      if (this.#moving) this.#space.move(STILL);
      this.#moving = false;
      this.#prediction.rest();
      return;
    }
    const seq = this.#space.move(direction);
    this.#moving = seq !== null;
    if (seq === null) return this.#prediction.rest();
    this.#facing = facing(direction, this.#facing);
    this.#prediction.move(seq, direction, closed);
  }

  /** Points the view at us, on whole device pixels. */
  #look(self: Point): void {
    const { width, height } = this.#phaser.scale;
    const zoom = this.#zoom;
    const x = Math.round(self.x * TILE_SIZE * zoom);
    const y = Math.round(self.y * TILE_SIZE * zoom) - BODY_HEIGHT * zoom;
    const left = viewStart(x, width, MAP.width * TILE_SIZE * zoom);
    const covered = (this.#decorating?.state.covered ?? 0) * this.#ratio;
    const top = viewStart(y, Math.max(0, height - covered), MAP.height * TILE_SIZE * zoom);
    this.#office.cameras.main.setZoom(zoom).setScroll(left / zoom, top / zoom);
    this.#labels.view(left / this.#ratio, top / this.#ratio, zoom / this.#ratio);
    this.#labels.near(self.x, self.y);
    this.#office.showDestination(this.#walker.destination);
  }
}

function startPhaser(parent: HTMLElement, scene: Office): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    scene,
    scale: { mode: Phaser.Scale.NONE, autoRound: false, expandParent: false },
    // P-8: only the parts we need, and no more frames than that.
    fps: { limit: FPS.normal, smoothStep: false },
    render: { pixelArt: true, powerPreference: 'low-power' },
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    // Loads images as images, which needs no blob: addresses in the security policy.
    loader: { imageLoadType: 'HTMLImageElement' },
    autoFocus: false,
    banner: false,
  });
}

function destroyPhaser(phaser: Phaser.Game): void {
  const { canvas } = phaser;
  const lose =
    phaser.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer
      ? phaser.renderer.gl.getExtension('WEBGL_lose_context')
      : null;
  phaser.destroy(true);
  // Phaser cleans up in its next step, which never comes while its loop sleeps.
  phaser.step(0, 0);
  lose?.loseContext();
  canvas.remove();
}
