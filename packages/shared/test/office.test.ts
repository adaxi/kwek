import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  canStand,
  findRoute,
  inZone,
  isBlocked,
  MAX_PEOPLE,
  parseMap,
  placeBeside,
  placeName,
  seatAt,
  TILE_SIZE,
  zoneAt,
  type Point,
  type Seat,
  type TiledMap,
  type Zone,
} from '../src/index.ts';

const file = new URL('../assets/office.json', import.meta.url);
const tiled = JSON.parse(readFileSync(file, 'utf8')) as TiledMap;
const map = parseMap(tiled);
const zones = [...map.zones.values()];
const desks = zones.filter((zone) => zone.claimable);
const rooms = zones.filter((zone) => !zone.claimable);

function freeTiles(zone?: Zone): Point[] {
  const tiles: Point[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const at = { x: x + 0.5, y: y + 0.5 };
      if (!isBlocked(map, x, y) && (!zone || zoneAt(map, at) === zone)) tiles.push(at);
    }
  }
  return tiles;
}

const middleOf = (seat: Seat): Point => ({
  x: seat.x + seat.width / 2,
  y: seat.y + seat.height / 2,
});
const seatsIn = (zone: Zone) => [...map.seats.values()].filter((seat) => inZone(zone, seat));

/** How far someone walks between two places; Infinity when there is no way. */
function length(from: Point, to: Point): number {
  let walked = 0;
  let at = from;
  for (const point of findRoute(map, from, to)) {
    walked += Math.hypot(point.x - at.x, point.y - at.y);
    at = point;
  }
  return at.x === to.x && at.y === to.y ? walked : Infinity;
}

describe('the office map', () => {
  it('has 32 desks to claim and 6 meeting rooms (FR-66, FR-67)', () => {
    expect(desks).toHaveLength(32);
    expect(rooms).toHaveLength(6);
  });

  it('keeps the ids of the desks, because claims refer to them (P-6)', () => {
    const expected = desks.map((_, index) => `desk-${String(index + 1).padStart(2, '0')}`);
    expect(desks.map((zone) => zone.id)).toEqual(expected);
  });

  it('has space for the owner and visitors at every desk (FR-27)', () => {
    for (const desk of desks) expect(freeTiles(desk).length, desk.id).toBeGreaterThanOrEqual(5);
  });

  it('has a room in which all 30 people fit (NFR-1)', () => {
    const largest = Math.max(...rooms.map((room) => freeTiles(room).length));
    expect(largest).toBeGreaterThanOrEqual(MAX_PEOPLE);
  });

  it('has at least 10 chairs in every meeting room (FR-64)', () => {
    for (const room of rooms) {
      expect(seatsIn(room).length, room.id).toBeGreaterThanOrEqual(10);
    }
  });

  it('has 4 groups of 8 desks, each near a meeting room (FR-66, FR-67, AC-46)', () => {
    /** Just outside the doors of the rooms, and just inside them. */
    const doors: Record<string, [outside: Point, inside: Point]> = {
      'room-oak': [
        { x: 7.5, y: 10.5 },
        { x: 7.5, y: 8.5 },
      ],
      'room-fern': [
        { x: 43.5, y: 10.5 },
        { x: 43.5, y: 8.5 },
      ],
      'room-linden': [
        { x: 54.5, y: 10.5 },
        { x: 54.5, y: 8.5 },
      ],
      'room-willow': [
        { x: 14.5, y: 33.5 },
        { x: 12.5, y: 33.5 },
      ],
      'room-birch': [
        { x: 20.5, y: 47.5 },
        { x: 22.5, y: 47.5 },
      ],
    };
    for (const [id, [outside, inside]] of Object.entries(doors)) {
      expect(length(outside, inside), id).toBeLessThan(4);
      expect(zoneAt(map, inside)?.id).toBe(id);
    }
    const groups = [['room-oak'], ['room-fern', 'room-linden'], ['room-willow'], ['room-birch']];
    desks.forEach((desk, index) => {
      const near = groups[Math.floor(index / 8)]!.map((id) => doors[id]![0]);
      const walks = freeTiles(desk).flatMap((from) => near.map((to) => length(from, to)));
      expect(Math.min(...walks), desk.id).toBeLessThanOrEqual(30);
    });
  });

  it('has one chair at every desk, in reach, with screens that can turn on (FR-54, FR-58)', () => {
    const art = new URL('../../client/public/art/props.json', import.meta.url);
    const { frames } = JSON.parse(readFileSync(art, 'utf8')) as { frames: object };
    const props = tiled.layers.find((layer) => layer.name === 'props')!.objects!;
    for (const desk of desks) {
      const [chair, ...more] = seatsIn(desk);
      expect(more, desk.id).toEqual([]);
      const screens = props.find(({ id }) => id === chair!.screens)?.name;
      expect(screens, desk.id).toMatch(/^desk-/);
      expect(frames).toHaveProperty([`${screens}-on`]);
    }
    for (const seat of map.seats.values()) {
      expect(canStand(map, middleOf(seat)), seat.id).toBe(true);
    }
  });

  it('is closed at its edge', () => {
    for (const { x, y } of freeTiles()) {
      expect(x > 1 && y > 1 && x < map.width - 1 && y < map.height - 1, `${x}, ${y}`).toBe(true);
    }
  });

  it('lets people start at 8 or more places', () => {
    expect(map.spawns.length).toBeGreaterThanOrEqual(8);
    for (const spawn of map.spawns) expect(canStand(map, spawn)).toBe(true);
  });

  it('has a way from the first spawn point to every free tile (FR-45)', () => {
    const unreachable = freeTiles().filter((to) => {
      const end = findRoute(map, map.spawns[0]!, to).at(-1) ?? map.spawns[0]!;
      return end.x !== to.x || end.y !== to.y;
    });
    expect(unreachable).toEqual([]);
  }, 60_000);

  it('has a way between the spawn points, without crossing a private zone', () => {
    for (const from of map.spawns) {
      for (const to of map.spawns) {
        if (from !== to) expect(findRoute(map, from, to).at(-1)).toEqual(to);
      }
    }
  });

  it('only uses objects and tiles that were drawn', () => {
    const art = new URL('../../client/public/art/props.json', import.meta.url);
    const atlas = JSON.parse(readFileSync(art, 'utf8')) as { frames: Record<string, unknown> };
    const props = tiled.layers.find((layer) => layer.name === 'props')?.objects ?? [];
    expect(props.length).toBeGreaterThan(0);
    for (const { name } of props) expect(atlas.frames).toHaveProperty([name]);
  });

  it('hides nobody who sits behind furniture (FR-54)', () => {
    const props = tiled.layers.find((layer) => layer.name === 'props')?.objects ?? [];
    const hidden = [...map.seats.values()].flatMap((seat) => {
      const x = seat.feet.x * TILE_SIZE;
      const y = seat.feet.y * TILE_SIZE;
      // As in the avatars of the browser app: the depth of a seat is 4 less than its lowest line.
      const depth = y - (seat.behind ? 4.5 : 3.5);
      const face = y - 20;
      return props
        .filter((prop) => {
          const baseline = Number(prop.properties?.find((p) => p.name === 'baseline')?.value ?? 0);
          const covers = x > prop.x && x < prop.x + prop.width;
          return (
            covers && face < prop.y && face > prop.y - prop.height && prop.y - baseline > depth
          );
        })
        .map((prop) => `${seat.id} behind ${prop.name}`);
    });
    expect(hidden).toEqual([]);
  });

  it('has a place to arrive next to everyone, wherever they are (FR-120, AC-77)', () => {
    for (const at of freeTiles()) {
      const place = placeBeside(map, at, [at])!;
      const label = `${at.x}, ${at.y}`;
      expect(place, label).not.toBeNull();
      expect(zoneAt(map, place), label).toBe(zoneAt(map, at));
      expect(seatAt(map, place), label).toBeNull();
      expect(Math.hypot(place.x - at.x, place.y - at.y), label).toBeLessThanOrEqual(3);
    }
  });

  it('knows the names of its places (FR-118)', () => {
    const names = new Set(freeTiles().map((at) => placeName(map, at)));
    for (const name of ['Oak room', 'Desk 1', 'Kitchen', 'Office', 'Garden']) {
      expect(names).toContain(name);
    }
    expect(placeName(map, map.spawns[0]!)).toBe('Office');
  });
});
