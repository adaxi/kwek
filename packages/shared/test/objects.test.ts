import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  canDecorate,
  DECORATIONS,
  parseMap,
  parseToServer,
  placeInZone,
  toDeskSetup,
  type TiledMap,
} from '../src/index.ts';

const file = new URL('../assets/office.json', import.meta.url);
const map = parseMap(JSON.parse(readFileSync(file, 'utf8')) as TiledMap);

describe('objects (spec 005)', () => {
  it('has 6 decorations in each group (FR-100)', () => {
    for (const group of ['party', 'halloween', 'christmas']) {
      expect(Object.values(DECORATIONS).filter((kind) => kind.group === group)).toHaveLength(6);
    }
  });

  it('leaves room for them in the house and the garden, but not in private areas (FR-101)', () => {
    let house = 0;
    let garden = 0;
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (!canDecorate(map, x, y)) continue;
        if (y < 26 || x < 34) house++;
        else garden++;
      }
    }
    expect(house).toBeGreaterThan(200);
    expect(garden).toBeGreaterThan(200);
    for (const zone of map.zones.values()) {
      const { x, y } = placeInZone(map, zone)!;
      expect(canDecorate(map, Math.floor(x), Math.floor(y)), zone.name).toBe(false);
    }
    expect(map.doors).toHaveLength(10);
    for (const { x, y } of map.doors) expect(canDecorate(map, x, y)).toBe(false);
  });

  it('accepts only complete setups with different things (FR-106, FR-116)', () => {
    const things = ['mug', 'phone', 'lamp'];
    expect(toDeskSetup({ computer: 'laptop', things, extra: 1 })).toEqual({
      computer: 'laptop',
      things,
    });
    expect(toDeskSetup({ computer: 'toString', things })).toBeNull();
    expect(toDeskSetup({ computer: 'laptop', things: [...things, 'books'] })).toBeNull();
    expect(toDeskSetup({ computer: 'laptop', things: ['mug', 'mug'] })).toBeNull();
    expect(toDeskSetup({ computer: 'laptop', things: ['cake'] })).toBeNull();
    expect(toDeskSetup({ computer: 'laptop' })).toBeNull();
    expect(toDeskSetup(null)).toBeNull();
  });

  it('checks messages about objects (FR-116)', () => {
    const parse = (message: object) => parseToServer(JSON.stringify(message));
    const cake = { type: 'decorate', kind: 'cake', x: 1, y: 2 };
    expect(parse(cake)).toEqual(cake);
    expect(parse({ ...cake, kind: 'constructor' })).toBeNull();
    expect(parse({ ...cake, x: 1.5 })).toBeNull();
    expect(parse({ type: 'take-away', id: '1' })).toBeNull();
    expect(parse({ type: 'set-up-desk', setup: { computer: 'x', things: [] } })).toBeNull();
    expect(parse({ type: 'clear-decorations', group: 'party' })).toEqual({
      type: 'clear-decorations',
      group: 'party',
    });
    expect(parse({ type: 'clear-decorations', person: null })).not.toBeNull();
    expect(parse({ type: 'clear-decorations' })).toBeNull();
  });
});
