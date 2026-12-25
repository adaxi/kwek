import { RUN_FACTOR, SPEED, STEP_MS } from './constants.ts';
import { inZone, isBlocked, seatAt, zoneAt, type GameMap, type Point, type Zone } from './map.ts';

export type Axis = -1 | 0 | 1;
export type Facing = 'down' | 'left' | 'right' | 'up';

export interface Direction {
  dx: Axis;
  dy: Axis;
  run?: boolean;
}

export const STILL: Direction = { dx: 0, dy: 0 };

const STEP_LENGTH = (SPEED * STEP_MS) / 1000;
/** Half the width and height of the box around someone's feet, in tiles. */
const BODY = 0.3;
/** People who arrive beside someone stay this far from everyone, in tiles. */
const OWN_ROOM = 0.9;
/** Beside someone looks better than in front of or behind them, so those come first. */
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Moves someone by one step of STEP_MS. Walls, furniture and the zones and seats in `closed` stop
 * them, and they slide along what they hit. Something closed does not stop someone who is already
 * inside it.
 */
export function step(
  map: GameMap,
  from: Point,
  direction: Direction,
  closed: ReadonlySet<string> = new Set(),
): Point {
  const { dx, dy } = direction;
  if (dx === 0 && dy === 0) return from;
  let at = from;
  for (let i = 0; i < (direction.run ? RUN_FACTOR : 1); i++) at = move(map, at, dx, dy, closed);
  return at;
}

function move(map: GameMap, from: Point, dx: Axis, dy: Axis, closed: ReadonlySet<string>): Point {
  const length = dx !== 0 && dy !== 0 ? STEP_LENGTH * Math.SQRT1_2 : STEP_LENGTH;
  const inside = [zoneAt(map, from)?.id, seatAt(map, from)?.id];
  const free = (at: Point) => canStand(map, at, closed, inside);

  let at = from;
  const horizontal = { x: at.x + dx * length, y: at.y };
  if (dx !== 0 && free(horizontal)) at = horizontal;
  const vertical = { x: at.x, y: at.y + dy * length };
  if (dy !== 0 && free(vertical)) at = vertical;
  return at;
}

/** Whether someone fits at this position. */
export function canStand(
  map: GameMap,
  at: Point,
  closed: ReadonlySet<string> = new Set(),
  inside: readonly (string | undefined)[] = [],
): boolean {
  const left = Math.floor(at.x - BODY);
  const right = Math.floor(at.x + BODY);
  const top = Math.floor(at.y - BODY);
  const bottom = Math.floor(at.y + BODY);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (isBlocked(map, x, y)) return false;
    }
  }
  for (const id of closed) {
    const place = map.zones.get(id) ?? map.seats.get(id);
    if (place && !inside.includes(id) && inZone(place, at)) return false;
  }
  return true;
}

export function facing(direction: Direction, previous: Facing): Facing {
  if (direction.dx !== 0) return direction.dx < 0 ? 'left' : 'right';
  if (direction.dy !== 0) return direction.dy < 0 ? 'up' : 'down';
  return previous;
}

/** The nearest place outside a zone where someone can stand (FR-30). */
export function nearestOutside(
  map: GameMap,
  zone: Zone,
  from: Point,
  closed: ReadonlySet<string> = new Set(),
): Point {
  return nearestFree(map, from, null, new Set([...closed, zone.id]));
}

/** The nearest place to stand beside a seat, without leaving the area it is in (FR-56). */
export function nearestBeside(
  map: GameMap,
  from: Point,
  closed: ReadonlySet<string> = new Set(),
): Point {
  return nearestFree(map, from, zoneAt(map, from), closed);
}

function nearestFree(
  map: GameMap,
  from: Point,
  zone: Zone | null,
  closed: ReadonlySet<string>,
): Point {
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const at = { x: x + 0.5, y: y + 0.5 };
      const distance = Math.hypot(at.x - from.x, at.y - from.y);
      if (
        distance < bestDistance &&
        !seatAt(map, at) &&
        zoneAt(map, at) === zone &&
        canStand(map, at, closed)
      ) {
        best = at;
        bestDistance = distance;
      }
    }
  }
  return best ?? map.spawns[0]!;
}

/**
 * Where to put someone who goes to a person at `to` (FR-120): the nearest free tile that can be
 * walked to from there without leaving their zone, so never behind a wall. It is not a seat, and not
 * where one of `others` stands unless there is no other place. Null when there is no place at all.
 */
export function placeBeside(map: GameMap, to: Point, others: readonly Point[]): Point | null {
  const zone = zoneAt(map, to);
  const start: Point = { x: Math.floor(to.x) + 0.5, y: Math.floor(to.y) + 0.5 };
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  let shared: Point | null = null;
  for (const at of queue) {
    if (!seatAt(map, at)) {
      if (others.every(({ x, y }) => Math.hypot(x - at.x, y - at.y) >= OWN_ROOM)) return at;
      shared ??= at;
    }
    for (const [dx, dy] of SIDES) {
      const next = { x: at.x + dx, y: at.y + dy };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || !canStand(map, next) || zoneAt(map, next) !== zone) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return shared;
}

/** Where to walk to inside a zone: the free tile, without a seat, that is closest to its middle. */
export function placeInZone(map: GameMap, zone: Zone): Point | undefined {
  const middle = { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 };
  const away = ({ x, y }: Point) => Math.hypot(x - middle.x, y - middle.y);
  const places: Point[] = [];
  for (let x = zone.x; x < zone.x + zone.width; x++) {
    for (let y = zone.y; y < zone.y + zone.height; y++) places.push({ x: x + 0.5, y: y + 0.5 });
  }
  return places
    .filter((at) => canStand(map, at) && !seatAt(map, at))
    .sort((a, b) => away(a) - away(b))[0];
}
