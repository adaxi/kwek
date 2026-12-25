import { TILE_SIZE } from './constants.ts';
import type { Facing } from './movement.ts';

/** A position in tiles. (0.5, 0.5) is the middle of the top left tile. People stand at their feet. */
export interface Point {
  x: number;
  y: number;
}

/** In whole tiles. */
export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A part of the shared space with a name, such as the kitchen. */
export interface Place extends Rectangle {
  name: string;
}

export interface Zone extends Rectangle {
  id: string;
  name: string;
  /** Desks can be claimed, meeting rooms cannot (FR-27). */
  claimable: boolean;
}

/** Something to sit on (FR-54): a rectangle of whole tiles for one person. */
export interface Seat {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  facing: Facing;
  /** Where the feet of someone who sits there are drawn. */
  feet: Point;
  /** Whether someone who sits there is drawn behind the seat, because we see its back. */
  behind: boolean;
  /** The object with screens that turn on, by its id in the map (FR-58). */
  screens: number | null;
}

export interface GameMap {
  width: number;
  height: number;
  /** 1 for every tile that nobody can stand on, row by row. */
  blocked: Uint8Array;
  zones: ReadonlyMap<string, Zone>;
  spawns: readonly Point[];
  seats: ReadonlyMap<string, Seat>;
  /** Doorways, where nothing can be put down (FR-101). */
  doors: readonly Rectangle[];
  places: readonly Place[];
  /** The buildings; everything else is the garden. */
  indoors: readonly Rectangle[];
}

/** The parts of a Tiled JSON map that we use. */
export interface TiledProperty {
  name: string;
  type?: string;
  value: unknown;
}
export interface TiledObject {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  point?: boolean;
  properties?: TiledProperty[];
}
export interface TiledLayer {
  name: string;
  type: string;
  data?: number[];
  objects?: TiledObject[];
}
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
}

/**
 * Reads a Tiled map. It needs a tile layer `collision` (any tile blocks), an object layer `zones`
 * (rectangles on the tile grid with properties `id` and `claimable`), an object layer `spawns`
 * (points) and an object layer `seats` (rectangles on the tile grid with properties `facing`,
 * `feetX`, `feetY` and perhaps `behind` and `screens`). The object layers `doors`,
 * `places` (with names) and `indoors` (rectangles on the tile grid) are optional.
 */
export function parseMap(tiled: TiledMap): GameMap {
  const { width, height } = tiled;
  if (tiled.tilewidth !== TILE_SIZE || tiled.tileheight !== TILE_SIZE) {
    throw new Error(`Tiles must be ${TILE_SIZE} × ${TILE_SIZE} pixels.`);
  }
  const layer = (name: string, type: string): TiledLayer => {
    const found = tiled.layers.find((item) => item.name === name && item.type === type);
    if (!found) throw new Error(`The map has no ${type} "${name}".`);
    return found;
  };

  const collision = layer('collision', 'tilelayer').data ?? [];
  if (collision.length !== width * height) throw new Error('The collision layer has a wrong size.');
  const blocked = Uint8Array.from(collision, (gid) => (gid === 0 ? 0 : 1));

  const zones = new Map<string, Zone>();
  const owner = new Map<number, string>();
  for (const object of layer('zones', 'objectgroup').objects ?? []) {
    const property = (name: string) => object.properties?.find((p) => p.name === name)?.value;
    const id = property('id');
    if (typeof id !== 'string' || id === '') throw new Error(`Zone "${object.name}" has no id.`);
    if (zones.has(id)) throw new Error(`Two zones have the id "${id}".`);
    const zone: Zone = {
      id,
      name: object.name,
      claimable: property('claimable') === true,
      x: object.x / TILE_SIZE,
      y: object.y / TILE_SIZE,
      width: object.width / TILE_SIZE,
      height: object.height / TILE_SIZE,
    };
    if (![zone.x, zone.y, zone.width, zone.height].every(Number.isInteger)) {
      throw new Error(`Zone "${id}" is not on the tile grid.`);
    }
    for (let y = zone.y; y < zone.y + zone.height; y++) {
      for (let x = zone.x; x < zone.x + zone.width; x++) {
        const other = owner.get(y * width + x);
        if (other) throw new Error(`Zones "${other}" and "${id}" overlap.`);
        owner.set(y * width + x, id);
      }
    }
    zones.set(id, zone);
  }

  const spawns = (layer('spawns', 'objectgroup').objects ?? []).map((object) => ({
    x: object.x / TILE_SIZE,
    y: object.y / TILE_SIZE,
  }));
  if (spawns.length === 0) throw new Error('The map has no spawn point.');

  const seats = new Map<string, Seat>();
  for (const object of layer('seats', 'objectgroup').objects ?? []) {
    const property = (name: string) => object.properties?.find((p) => p.name === name)?.value;
    const seat: Seat = {
      id: `seat-${object.id}`,
      x: object.x / TILE_SIZE,
      y: object.y / TILE_SIZE,
      width: object.width / TILE_SIZE,
      height: object.height / TILE_SIZE,
      facing: property('facing') as Facing,
      feet: {
        x: Number(property('feetX')) / TILE_SIZE,
        y: Number(property('feetY')) / TILE_SIZE,
      },
      behind: property('behind') === true,
      screens: (property('screens') as number | undefined) ?? null,
    };
    if (![seat.x, seat.y, seat.width, seat.height].every(Number.isInteger)) {
      throw new Error(`Seat ${object.id} is not on the tile grid.`);
    }
    seats.set(seat.id, seat);
  }

  const rectangles = (layerName: string): Place[] =>
    (tiled.layers.find((item) => item.name === layerName)?.objects ?? []).map((object) => ({
      name: object.name,
      x: object.x / TILE_SIZE,
      y: object.y / TILE_SIZE,
      width: object.width / TILE_SIZE,
      height: object.height / TILE_SIZE,
    }));

  const map: GameMap = {
    width,
    height,
    blocked,
    zones,
    spawns,
    seats,
    doors: rectangles('doors'),
    places: rectangles('places'),
    indoors: rectangles('indoors'),
  };
  for (const spawn of spawns) {
    if (isBlocked(map, Math.floor(spawn.x), Math.floor(spawn.y)) || zoneAt(map, spawn)) {
      throw new Error(`The spawn point at ${spawn.x}, ${spawn.y} is not in free open space.`);
    }
  }
  return map;
}

/** Whether nobody can stand on this tile. Everything outside the map is blocked. */
export function isBlocked(map: GameMap, tileX: number, tileY: number): boolean {
  if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) return true;
  return map.blocked[tileY * map.width + tileX] === 1;
}

export function inZone(zone: Rectangle, at: Point): boolean {
  const x = Math.floor(at.x);
  const y = Math.floor(at.y);
  return x >= zone.x && y >= zone.y && x < zone.x + zone.width && y < zone.y + zone.height;
}

/** The private zone someone at this position is in. */
export function zoneAt(map: GameMap, at: Point): Zone | null {
  for (const zone of map.zones.values()) if (inZone(zone, at)) return zone;
  return null;
}

/** What people call the place someone is at (FR-118). */
export function placeName(map: GameMap, at: Point): string {
  const named = zoneAt(map, at) ?? map.places.find((place) => inZone(place, at));
  if (named) return named.name;
  return map.indoors.some((house) => inZone(house, at)) ? 'Office' : 'Garden';
}

export function seatAt(map: GameMap, at: Point): Seat | null {
  for (const seat of map.seats.values()) if (inZone(seat, at)) return seat;
  return null;
}

/**
 * The seats that someone cannot take, because one of `others` is there (FR-55). In `ownArea`, the
 * area they claimed, they can take every seat (FR-56).
 */
export function takenSeats(
  map: GameMap,
  others: Iterable<Point>,
  ownArea: string | null,
): Set<string> {
  const taken = new Set<string>();
  for (const at of others) {
    const seat = seatAt(map, at);
    if (seat && (ownArea === null || zoneAt(map, at)?.id !== ownArea)) taken.add(seat.id);
  }
  return taken;
}
