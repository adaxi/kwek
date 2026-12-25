import type { GameMap, Point, Seat, Zone } from '../src/index.ts';

/**
 * Builds a map from a drawing: `#` blocks, letters are zones (capitals can be claimed), `S` in the
 * drawing is reserved for the spawn point, everything else is floor.
 */
export function asciiMap(...rows: string[]): GameMap {
  const width = rows[0]!.length;
  const zones = new Map<string, Zone>();
  const spawns: Point[] = [];
  const blocked = new Uint8Array(width * rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char === '#') blocked[y * width + x] = 1;
      else if (char === 'S') spawns.push({ x: x + 0.5, y: y + 0.5 });
      else if (/[a-zA-Z]/.test(char)) {
        const zone = zones.get(char);
        if (zone) {
          zone.width = Math.max(zone.width, x - zone.x + 1);
          zone.height = Math.max(zone.height, y - zone.y + 1);
        } else {
          const claimable = char === char.toUpperCase();
          zones.set(char, { id: char, name: char, claimable, x, y, width: 1, height: 1 });
        }
      }
    });
  });
  return {
    width,
    height: rows.length,
    blocked,
    zones,
    spawns,
    seats: new Map(),
    doors: [],
    places: [],
    indoors: [],
  };
}

/** Adds chairs that face down, one on each of these tiles, as `seat-0`, `seat-1` and so on. */
export function withSeats(map: GameMap, ...tiles: [x: number, y: number][]): GameMap {
  const seats = tiles.map(([x, y], index): [string, Seat] => {
    const id = `seat-${index}`;
    const feet = { x: x + 0.5, y: y + 0.5 };
    const size = { width: 1, height: 1 };
    return [id, { id, x, y, ...size, facing: 'down', feet, behind: false, screens: null }];
  });
  return { ...map, seats: new Map(seats) };
}
