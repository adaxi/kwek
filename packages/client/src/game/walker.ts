import { findRoute, steerTo, STILL, type Direction, type GameMap, type Point } from '@kwek/shared';

/** Steps without getting anywhere before looking for another way. */
const STUCK_STEPS = 10;
/** Nearer than this many tiles to a turn we walk, because a running step would pass it. */
const RUN_ROOM = 0.5;

/** Walks to a tapped place (FR-45) by answering which way to go, one step at a time. */
export class Walker {
  readonly #map: GameMap;
  #goal: Point | null = null;
  #route: Point[] = [];
  #last: Point | null = null;
  #stuckFor = 0;
  #retried = false;
  #run = false;

  constructor(map: GameMap) {
    this.#map = map;
  }

  /** Where the walk ends: the reachable place nearest to what was tapped. */
  get destination(): Point | null {
    return this.#route.at(-1) ?? null;
  }

  goTo(goal: Point, from: Point, closed: ReadonlySet<string>, run = false): void {
    this.#goal = goal;
    this.#run = run;
    this.#retried = false;
    this.#plan(from, closed);
  }

  /** The rest of the way at running speed (FR-53). */
  hurry(): void {
    this.#run = true;
  }

  /** Areas closed or opened: look for the way again. */
  replan(from: Point, closed: ReadonlySet<string>): void {
    if (this.#goal) this.#plan(from, closed);
  }

  stop(): void {
    this.#goal = null;
    this.#route = [];
  }

  next(from: Point, closed: ReadonlySet<string>): Direction {
    if (!this.#goal) return STILL;
    if (this.#last && this.#last.x === from.x && this.#last.y === from.y) this.#stuckFor++;
    else this.#stuckFor = 0;
    this.#last = from;
    if (this.#stuckFor >= STUCK_STEPS) {
      if (this.#retried) this.stop();
      else {
        this.#retried = true;
        this.#plan(from, closed);
        // Get clear of the corner we may be stuck behind first.
        this.#route.unshift({ x: Math.floor(from.x) + 0.5, y: Math.floor(from.y) + 0.5 });
      }
    }
    while (this.#route[0]) {
      const to = this.#route[0];
      const direction = steerTo(from, to);
      if (direction.dx !== 0 || direction.dy !== 0) {
        const room = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
        return { ...direction, run: this.#run && room > RUN_ROOM };
      }
      this.#route.shift();
    }
    this.stop();
    return STILL;
  }

  #plan(from: Point, closed: ReadonlySet<string>): void {
    this.#route = findRoute(this.#map, from, this.#goal!, closed);
    this.#last = null;
    this.#stuckFor = 0;
  }
}
