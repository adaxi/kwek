import { step, type Direction, type GameMap, type Point } from '@kwek/shared';

/** Beyond this many tiles a correction is a jump, for example being put outside an area. */
const SNAP = 1.5;
/** Time in which about two thirds of a smaller correction is worked away. */
const SETTLE_MS = 80;
/** Keeps memory bounded if the server stops confirming; more than any real delay needs. */
const MAX_PENDING = 300;

/**
 * Our own position. Steps apply at once, and the same steps run on the server (P-2). Each answer
 * from the server is taken as the truth, with the steps it had not seen yet applied again on top.
 */
export class Prediction {
  readonly #map: GameMap;
  #position: Point = { x: 0, y: 0 };
  /** Where we were one step ago, to draw the movement between two steps. */
  #previous: Point = { x: 0, y: 0 };
  /** What is still visible of past corrections. */
  #offset: Point = { x: 0, y: 0 };
  #pending: { seq: number; direction: Direction }[] = [];

  constructor(map: GameMap) {
    this.#map = map;
  }

  get position(): Point {
    return this.#position;
  }

  reset(at: Point): void {
    this.#position = this.#previous = { x: at.x, y: at.y };
    this.#offset = { x: 0, y: 0 };
    this.#pending = [];
  }

  /** One step that was sent to the server as `seq`. */
  move(seq: number, direction: Direction, closed: ReadonlySet<string>): void {
    this.#previous = this.#position;
    this.#position = step(this.#map, this.#position, direction, closed);
    this.#pending.push({ seq, direction });
    if (this.#pending.length > MAX_PENDING) this.#pending.shift();
  }

  /** One step of time in which we stood still. */
  rest(): void {
    this.#previous = this.#position;
  }

  /** Takes over the server's position after our step `ack`. Returns whether that was a jump. */
  reconcile(server: Point, ack: number, closed: ReadonlySet<string>): boolean {
    this.#pending = this.#pending.filter(({ seq }) => seq > ack);
    let at: Point = { x: server.x, y: server.y };
    for (const { direction } of this.#pending) at = step(this.#map, at, direction, closed);

    const dx = at.x - this.#position.x;
    const dy = at.y - this.#position.y;
    if (dx === 0 && dy === 0) return false;
    this.#position = at;
    if (Math.hypot(dx, dy) > SNAP) {
      this.#previous = at;
      this.#offset = { x: 0, y: 0 };
      return true;
    }
    this.#previous = { x: this.#previous.x + dx, y: this.#previous.y + dy };
    this.#offset = { x: this.#offset.x - dx, y: this.#offset.y - dy };
    return false;
  }

  /** Lets corrections fade. */
  settle(elapsed: number): void {
    const keep = Math.exp(-elapsed / SETTLE_MS);
    const x = this.#offset.x * keep;
    const y = this.#offset.y * keep;
    this.#offset = Math.hypot(x, y) < 0.01 ? { x: 0, y: 0 } : { x, y };
  }

  /** Where to draw us; `progress` runs from 0 to 1 between two steps. */
  shown(progress: number): Point {
    const { x, y } = this.#previous;
    return {
      x: x + (this.#position.x - x) * progress + this.#offset.x,
      y: y + (this.#position.y - y) * progress + this.#offset.y,
    };
  }

  /** Whether the drawn position can still change by itself. */
  get settled(): boolean {
    const same = this.#previous.x === this.#position.x && this.#previous.y === this.#position.y;
    return same && this.#offset.x === 0 && this.#offset.y === 0;
  }
}
