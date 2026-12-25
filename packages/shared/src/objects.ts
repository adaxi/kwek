import { inZone, isBlocked, seatAt, zoneAt, type GameMap } from './map.ts';

/** What people put in the office and on their desk (spec 005). The drawings have the same names. */

export const GROUPS = { party: 'Party', halloween: 'Halloween', christmas: 'Christmas' } as const;
export type Group = keyof typeof GROUPS;

export interface DecorationKind {
  name: string;
  group: Group;
  /** Gives light when it is dark in the office, so many pixels above the floor (FR-105). */
  light?: number;
}

export const DECORATIONS: Readonly<Record<string, DecorationKind>> = {
  balloons: { name: 'Balloons', group: 'party' },
  cake: { name: 'Cake', group: 'party' },
  gifts: { name: 'Gifts', group: 'party' },
  'party-flags': { name: 'Party flags', group: 'party' },
  flowers: { name: 'Flowers', group: 'party' },
  'disco-ball': { name: 'Disco ball', group: 'party' },
  pumpkin: { name: 'Pumpkin', group: 'halloween', light: 8 },
  skeleton: { name: 'Skeleton', group: 'halloween' },
  gravestone: { name: 'Gravestone', group: 'halloween' },
  'witch-pot': { name: 'Witch pot', group: 'halloween' },
  spider: { name: 'Spider', group: 'halloween' },
  candles: { name: 'Candles', group: 'halloween', light: 14 },
  'christmas-tree': { name: 'Christmas tree', group: 'christmas', light: 22 },
  snowman: { name: 'Snowman', group: 'christmas' },
  reindeer: { name: 'Reindeer', group: 'christmas' },
  'candy-cane': { name: 'Candy cane', group: 'christmas' },
  'star-light': { name: 'Star light', group: 'christmas', light: 25 },
  presents: { name: 'Presents', group: 'christmas' },
};

export const THINGS: Readonly<Record<string, string>> = {
  'water-bottle': 'Water bottle',
  mug: 'Mug',
  phone: 'Phone',
  'teddy-bear': 'Teddy bear',
  'picture-frame': 'Picture frame',
  cactus: 'Cactus',
  lamp: 'Lamp',
  'rubber-duck': 'Rubber duck',
  books: 'Books',
  headphones: 'Headphones',
  trophy: 'Trophy',
  sweets: 'Sweets',
};

export const COMPUTERS: Readonly<Record<string, string>> = {
  laptop: 'Laptop',
  'one-screen': 'One screen',
  'two-screens': 'Two screens',
  'wide-screen': 'Wide screen',
  'old-computer': 'Old computer',
  'gaming-computer': 'Gaming computer',
};

/** How many decorations someone can have in the office; administrators have no limit (FR-110). */
export const MAX_DECORATIONS = 5;
/** How many things fit on a desk (FR-106). */
export const MAX_THINGS = 3;

/** A decoration in the shared space. It stands on one whole tile. */
export interface Decoration {
  id: number;
  kind: string;
  x: number;
  y: number;
  /** Who placed it. Null when their account is gone. */
  by: { id: string; displayName: string } | null;
}

/** What someone has on their desk (FR-106 to FR-109). */
export interface DeskSetup {
  computer: string;
  /** At most MAX_THINGS different ones, in the order of their places. */
  things: string[];
}
export const FIRST_SETUP: DeskSetup = { computer: 'one-screen', things: [] };

/** Reads a setup that came from somewhere else. Null when it is not exactly as expected. */
export function toDeskSetup(value: unknown): DeskSetup | null {
  if (typeof value !== 'object' || value === null) return null;
  const { computer, things } = value as Record<string, unknown>;
  if (typeof computer !== 'string' || !Object.hasOwn(COMPUTERS, computer)) return null;
  if (!Array.isArray(things) || things.length > MAX_THINGS) return null;
  if (!things.every((thing) => typeof thing === 'string' && Object.hasOwn(THINGS, thing))) {
    return null;
  }
  if (new Set(things).size < things.length) return null;
  return { computer, things: [...(things as string[])] };
}

/** Whether a decoration can stand on this tile, apart from other decorations (FR-101). */
export function canDecorate(map: GameMap, x: number, y: number): boolean {
  const middle = { x: x + 0.5, y: y + 0.5 };
  return (
    !isBlocked(map, x, y) &&
    !zoneAt(map, middle) &&
    !seatAt(map, middle) &&
    !map.doors.some((door) => inZone(door, middle)) &&
    !map.spawns.some((spawn) => Math.floor(spawn.x) === x && Math.floor(spawn.y) === y)
  );
}
