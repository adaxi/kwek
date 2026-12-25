import { SPEED, STEP_MS } from './constants.ts';
import { isBlocked, seatAt, zoneAt, type GameMap, type Point } from './map.ts';
import type { Axis, Direction } from './movement.ts';

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/**
 * Finds a way to a tapped place (FR-45): the middles of the tiles to walk over, ending at the
 * reachable tile nearest to it. It keeps out of private zones, except the one it starts in and the
 * one it goes to, out of `closed` zones, and around seats that are not where it goes (FR-55). Empty
 * when already there.
 */
export function findRoute(
  map: GameMap,
  from: Point,
  to: Point,
  closed: ReadonlySet<string> = new Set(),
): Point[] {
  const { width, height } = map;
  const startX = Math.floor(from.x);
  const startY = Math.floor(from.y);
  const open = new Set([zoneAt(map, from)?.id]);
  const target = zoneAt(map, to)?.id;
  if (target && !closed.has(target)) open.add(target);
  open.add(seatAt(map, from)?.id);
  const seat = seatAt(map, to)?.id;
  if (seat && !closed.has(seat)) open.add(seat);

  const walkable = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (!isBlocked(map, x, y)) walkable[y * width + x] = 1;
  }
  for (const place of [...map.zones.values(), ...map.seats.values()]) {
    if (open.has(place.id)) continue;
    for (let y = place.y; y < place.y + place.height; y++) {
      for (let x = place.x; x < place.x + place.width; x++) walkable[y * width + x] = 0;
    }
  }

  // Dijkstra over the whole reachable area. The map is small, and this also yields the nearest
  // reachable place when the tapped one is not reachable.
  const start = startY * width + startX;
  const cost = new Float64Array(width * height).fill(Infinity);
  const previous = new Int32Array(width * height).fill(-1);
  const queue = new Heap();
  cost[start] = 0;
  queue.push(start, 0);
  const isFree = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && walkable[y * width + x] === 1;
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (node.cost > cost[node.tile]!) continue;
    const x = node.tile % width;
    const y = Math.floor(node.tile / width);
    for (const [dx, dy] of NEIGHBOURS) {
      if (!isFree(x + dx, y + dy)) continue;
      const diagonal = dx !== 0 && dy !== 0;
      if (diagonal && (!isFree(x + dx, y) || !isFree(x, y + dy))) continue;
      const tile = (y + dy) * width + x + dx;
      const next = node.cost + (diagonal ? Math.SQRT2 : 1);
      if (next < cost[tile]! - 1e-9) {
        cost[tile] = next;
        previous[tile] = node.tile;
        queue.push(tile, next);
      }
    }
  }

  let end = start;
  let endDistance = Infinity;
  for (let tile = 0; tile < cost.length; tile++) {
    if (cost[tile] === Infinity) continue;
    const x = (tile % width) + 0.5;
    const y = Math.floor(tile / width) + 0.5;
    const distance = Math.hypot(x - Math.floor(to.x) - 0.5, y - Math.floor(to.y) - 0.5);
    if (
      distance < endDistance - 1e-9 ||
      (distance < endDistance + 1e-9 && cost[tile]! < cost[end]!)
    ) {
      end = tile;
      endDistance = distance;
    }
  }

  const route: Point[] = [];
  for (let tile = end; tile !== start; tile = previous[tile]!) {
    route.push({ x: (tile % width) + 0.5, y: Math.floor(tile / width) + 0.5 });
  }
  return route.reverse();
}

/** Close enough to a point that another step would overshoot it. */
const ARRIVED = (SPEED * STEP_MS) / 1000 / 2 + 0.01;

/** The keys to press to walk to a point; still when it is reached. */
export function steerTo(from: Point, to: Point): Direction {
  const axis = (delta: number): Axis => (Math.abs(delta) <= ARRIVED ? 0 : delta < 0 ? -1 : 1);
  return { dx: axis(to.x - from.x), dy: axis(to.y - from.y) };
}

class Heap {
  readonly #items: { tile: number; cost: number }[] = [];

  push(tile: number, cost: number): void {
    const items = this.#items;
    let index = items.push({ tile, cost }) - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (items[parent]!.cost <= items[index]!.cost) break;
      [items[parent], items[index]] = [items[index]!, items[parent]!];
      index = parent;
    }
  }

  pop(): { tile: number; cost: number } | undefined {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (!top || !last || items.length === 0) return top;
    items[0] = last;
    for (let index = 0; ;) {
      const left = 2 * index + 1;
      const right = left + 1;
      let smallest = index;
      if (left < items.length && items[left]!.cost < items[smallest]!.cost) smallest = left;
      if (right < items.length && items[right]!.cost < items[smallest]!.cost) smallest = right;
      if (smallest === index) return top;
      [items[smallest], items[index]] = [items[index]!, items[smallest]!];
      index = smallest;
    }
  }
}
