import { describe, expect, it } from 'vitest';
import {
  computePeers,
  findRoute,
  nearestBeside,
  nearestOutside,
  placeBeside,
  RUN_FACTOR,
  seatAt,
  SPEED,
  steerTo,
  step,
  STEP_MS,
  takenSeats,
  zoneAt,
  type Direction,
  type Peers,
  type Placed,
  type Point,
} from '../src/index.ts';
import { asciiMap, withSeats } from './ascii-map.ts';

const walk = (
  map: ReturnType<typeof asciiMap>,
  from: Point,
  d: Direction,
  steps: number,
  closed?: Set<string>,
) => {
  let at = from;
  for (let i = 0; i < steps; i++) at = step(map, at, d, closed);
  return at;
};

describe('step (FR-6)', () => {
  const map = asciiMap('S....', '...#.', '.DD..', '.DD..');

  it('walks at the same speed in every direction', () => {
    const steps = 1000 / STEP_MS / 2;
    const straight = walk(
      asciiMap('S' + '.'.repeat(9)),
      { x: 0.5, y: 0.5 },
      { dx: 1, dy: 0 },
      steps,
    );
    expect(straight.x - 0.5).toBeCloseTo(SPEED / 2);
    const big = asciiMap(...Array.from({ length: 6 }, (_, y) => (y ? '......' : 'S.....')));
    const diagonal = walk(big, { x: 0.5, y: 0.5 }, { dx: 1, dy: 1 }, steps);
    expect(Math.hypot(diagonal.x - 0.5, diagonal.y - 0.5)).toBeCloseTo(SPEED / 2);
  });

  it('runs at twice the speed, also against a wall and through no corner (FR-53)', () => {
    const lane = asciiMap('S' + '.'.repeat(9));
    const start = { x: 0.5, y: 0.5 };
    const walked = walk(lane, start, { dx: 1, dy: 0 }, 10);
    const ran = walk(lane, start, { dx: 1, dy: 0, run: true }, 10);
    expect(ran.x - 0.5).toBeCloseTo(RUN_FACTOR * (walked.x - 0.5));
    const stopped = walk(map, { x: 0.5, y: 1.5 }, { dx: 1, dy: 0, run: true }, 100);
    expect(stopped.x).toBeLessThan(2.71);
    expect(stopped.x).toBeGreaterThan(2.45);
  });

  it('stops at walls and the edge of the map', () => {
    expect(walk(map, { x: 0.5, y: 1.5 }, { dx: 1, dy: 0 }, 100).x).toBeLessThan(2.71);
    expect(walk(map, { x: 0.5, y: 0.5 }, { dx: -1, dy: 0 }, 100).x).toBeGreaterThan(0.29);
  });

  it('slides along a wall', () => {
    const at = walk(map, { x: 2.5, y: 1.5 }, { dx: 1, dy: -1 }, 100);
    expect(at.x).toBeGreaterThan(4);
  });

  it('cannot enter a closed area, but can leave it (FR-30)', () => {
    const closed = new Set(['D']);
    const outside = walk(map, { x: 0.5, y: 2.5 }, { dx: 1, dy: 0 }, 100, closed);
    expect(zoneAt(map, outside)).toBeNull();
    const left = walk(map, { x: 1.5, y: 2.5 }, { dx: -1, dy: 0 }, 100, closed);
    expect(zoneAt(map, left)).toBeNull();
  });

  it('puts someone just outside an area', () => {
    const at = nearestOutside(map, map.zones.get('D')!, { x: 1.6, y: 2.5 });
    expect(at).toEqual({ x: 1.5, y: 1.5 });
  });
});

describe('seats (FR-55, FR-56)', () => {
  // A chair in the open, and one at desk D.
  const map = withSeats(asciiMap('S.......', '....DDD.', '....DDD.', '........'), [2, 0], [5, 1]);

  it('cannot walk onto a taken seat, but can leave it', () => {
    const closed = takenSeats(map, [{ x: 2.4, y: 0.6 }], null);
    expect([...closed]).toEqual(['seat-0']);
    const stopped = walk(map, { x: 0.5, y: 0.5 }, { dx: 1, dy: 0 }, 50, closed);
    expect(seatAt(map, stopped)).toBeNull();
    expect(stopped.x).toBeLessThan(2);
    expect(walk(map, { x: 2.5, y: 0.5 }, { dx: 1, dy: 0 }, 50, closed).x).toBeGreaterThan(3);
  });

  it('is never taken for the owner of the desk', () => {
    const people = [
      { x: 2.5, y: 0.5 },
      { x: 5.5, y: 1.5 },
      { x: 7.5, y: 3.5 },
    ];
    expect([...takenSeats(map, people, null)]).toEqual(['seat-0', 'seat-1']);
    expect([...takenSeats(map, people, 'D')]).toEqual(['seat-0']);
  });

  it('puts someone beside a seat, inside the same area and not on another seat', () => {
    const at = nearestBeside(map, { x: 5.5, y: 1.2 });
    expect(zoneAt(map, at)?.id).toBe('D');
    expect(seatAt(map, at)).toBeNull();
    const pair = withSeats(asciiMap('S....'), [2, 0], [3, 0]);
    expect(nearestBeside(pair, { x: 2.9, y: 0.5 })).toEqual({ x: 1.5, y: 0.5 });
  });

  it('routes go around seats, unless they lead to one that is free', () => {
    const row = withSeats(asciiMap('S....', '.....'), [2, 0]);
    const from = { x: 0.5, y: 0.5 };
    const onSeat = (to: Point, closed?: Set<string>) =>
      findRoute(row, from, to, closed).some((at) => seatAt(row, at));
    expect(onSeat({ x: 4.5, y: 0.5 })).toBe(false);
    expect(onSeat({ x: 2.5, y: 0.5 })).toBe(true);
    expect(onSeat({ x: 2.5, y: 0.5 }, new Set(['seat-0']))).toBe(false);
  });
});

describe('findRoute (FR-45, AC-35)', () => {
  const follow = (map: ReturnType<typeof asciiMap>, from: Point, to: Point) => {
    let at = from;
    const zones = new Set<string>();
    for (const point of findRoute(map, from, to)) {
      for (let i = 0; i < 60; i++) {
        const direction = steerTo(at, point);
        if (direction.dx === 0 && direction.dy === 0) break;
        at = step(map, at, direction);
        const zone = zoneAt(map, at);
        if (zone) zones.add(zone.id);
      }
      expect(Math.hypot(at.x - point.x, at.y - point.y)).toBeLessThan(0.15);
    }
    return { at, zones };
  };
  const tile = (at: Point) => [Math.floor(at.x), Math.floor(at.y)];

  it('walks around walls and private areas', () => {
    const map = asciiMap('S.........', '....#.....', '....#.....', '....DD....', '..........');
    const { at, zones } = follow(map, { x: 2.3, y: 3.6 }, { x: 8.5, y: 3.5 });
    expect(tile(at)).toEqual([8, 3]);
    expect(zones.size).toBe(0);
  });

  it('enters the area that was tapped', () => {
    const map = asciiMap('S...DD', '....DD');
    const { at } = follow(map, { x: 0.5, y: 0.5 }, { x: 5.5, y: 1.5 });
    expect(tile(at)).toEqual([5, 1]);
  });

  it('goes to the nearest place when the tapped one cannot be reached', () => {
    const map = asciiMap('S...#...', '....#...');
    expect(findRoute(map, { x: 0.5, y: 0.5 }, { x: 7.5, y: 0.5 }).at(-1)).toEqual({
      x: 3.5,
      y: 0.5,
    });
    expect(findRoute(map, { x: 0.5, y: 0.5 }, { x: 4.5, y: 0.5 }).at(-1)).toEqual({
      x: 3.5,
      y: 0.5,
    });
  });

  it('stays outside an area that is closed for this person', () => {
    const map = asciiMap('S...DD', '....DD');
    const end = findRoute(map, { x: 0.5, y: 0.5 }, { x: 4.5, y: 0.5 }, new Set(['D'])).at(-1);
    expect(end).toEqual({ x: 3.5, y: 0.5 });
  });

  it('is empty when already there', () => {
    expect(findRoute(asciiMap('S..'), { x: 0.4, y: 0.6 }, { x: 0.9, y: 0.1 })).toEqual([]);
  });
});

describe('computePeers', () => {
  const at = (id: string, x: number, zone: string | null = null): Placed => ({ id, x, y: 0, zone });
  const list = (people: Placed[], previous: Peers = new Map()) => computePeers(people, previous);

  it('connects at 3 tiles and disconnects beyond 4 (FR-10, AC-2)', () => {
    let peers = list([at('a', 0), at('b', 5)]);
    expect(peers.get('a')!.size).toBe(0);
    peers = list([at('a', 0), at('b', 3)], new Map(peers));
    expect(peers.get('a')!.has('b')).toBe(true);
    peers = list([at('a', 0), at('b', 4)], new Map(peers));
    expect(peers.get('b')!.has('a')).toBe(true);
    peers = list([at('a', 0), at('b', 4.01)], new Map(peers));
    expect(peers.get('a')!.size).toBe(0);
  });

  it('is pairwise (FR-11, AC-3)', () => {
    const peers = list([at('a', 0), at('b', 3), at('c', 6)]);
    expect([...peers.get('b')!]).toEqual(['a', 'c']);
    expect([...peers.get('a')!]).toEqual(['b']);
  });

  it('keeps zones apart from everyone outside (FR-14, FR-15, AC-4)', () => {
    const peers = list([at('a', 0, 'z'), at('b', 1), at('c', 20, 'z'), at('d', 0, 'y')]);
    expect([...peers.get('a')!]).toEqual(['c']);
    expect(peers.get('b')!.size).toBe(0);
  });

  it('connects unavailable people to nobody, in the open and in a zone (FR-48, AC-38)', () => {
    const away = (person: Placed): Placed => ({ ...person, unavailable: true });
    const before = list([at('a', 0), at('b', 1)]);
    const open = list([away(at('a', 0)), at('b', 1), at('c', 1)], before);
    expect(open.get('a')!.size).toBe(0);
    expect([...open.get('b')!]).toEqual(['c']);
    const room = list([away(at('a', 0, 'z')), away(at('b', 1, 'z')), at('c', 1, 'z')]);
    expect([...room.values()].every((peers) => peers.size === 0)).toBe(true);
  });

  it('cuts a connection at once when someone steps into a zone', () => {
    const before = list([at('a', 0), at('b', 1)]);
    expect(list([at('a', 0, 'z'), at('b', 1)], before).get('b')!.size).toBe(0);
  });
});

describe('a place beside someone (FR-120)', () => {
  it('does not cross a wall or the edge of an area', () => {
    const map = asciiMap('S.#..', '..#..', '.DD..');
    expect(placeBeside(map, { x: 1.5, y: 0.5 }, [{ x: 1.5, y: 0.5 }])).toEqual({ x: 0.5, y: 0.5 });
    const inDesk = placeBeside(map, { x: 1.5, y: 2.5 }, [{ x: 1.5, y: 2.5 }]);
    expect(inDesk).toEqual({ x: 2.5, y: 2.5 });
  });

  it('shares a place when an area is full', () => {
    const map = asciiMap('S.D.');
    expect(placeBeside(map, { x: 2.5, y: 0.5 }, [{ x: 2.5, y: 0.5 }])).toEqual({ x: 2.5, y: 0.5 });
  });
});
