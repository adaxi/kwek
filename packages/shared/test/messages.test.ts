import { describe, expect, it } from 'vitest';
import { parseMap, parseToServer, type TiledMap } from '../src/index.ts';

describe('parseToServer', () => {
  it('accepts valid messages', () => {
    expect(parseToServer('{"type":"input","seq":1,"dx":-1,"dy":0,"extra":1}')).toEqual({
      type: 'input',
      seq: 1,
      dx: -1,
      dy: 0,
      run: false,
    });
    expect(parseToServer('{"type":"input","seq":1,"dx":1,"dy":0,"run":true}')).toMatchObject({
      run: true,
    });
    expect(parseToServer('{"type":"dance","on":true}')).toEqual({ type: 'dance', on: true });
    for (const minutes of [0, 15, 30, 60]) {
      const message = { type: 'unavailable', minutes };
      expect(parseToServer(JSON.stringify(message))).toEqual(message);
    }
  });
  it.each(['😀', '❤️', '👍🏽', '🇧🇪', '👨‍👩‍👧‍👦', '1️⃣'])('accepts the emoji %s (FR-68)', (emoji) => {
    expect(parseToServer(JSON.stringify({ type: 'emoji', emoji }))).toEqual({
      type: 'emoji',
      emoji,
    });
  });
  it.each(['', 'a', '1', ':-)', '😀😀', '😀 ', '<b>', '👍'.repeat(50), 5, null])(
    'refuses %j as an emoji (AC-47)',
    (emoji) => expect(parseToServer(JSON.stringify({ type: 'emoji', emoji }))).toBeNull(),
  );
  it.each([
    '',
    'null',
    '{"type":"input","seq":0,"dx":1,"dy":0}',
    '{"type":"input","seq":1,"dx":2,"dy":0}',
    '{"type":"input","seq":1.5,"dx":1,"dy":0}',
    '{"type":"claim"}',
    '{"type":"claim","area":""}',
    '{"type":"media","media":{"microphone":true}}',
    '{"type":"remove","area":"a"}',
    '{"type":"dance"}',
    '{"type":"unavailable","minutes":20}',
    '{"type":"unavailable"}',
  ])('refuses %s', (raw) => expect(parseToServer(raw)).toBeNull());
});

describe('parseMap', () => {
  const zone = (id: string, x: number) => ({
    id: 1,
    name: id,
    x: x * 16,
    y: 0,
    width: 32,
    height: 16,
    properties: [
      { name: 'id', value: id },
      { name: 'claimable', value: true },
    ],
  });
  const chair = (x: number, extra: { name: string; value: unknown }[] = []) => ({
    id: 7,
    name: '',
    x: x * 16,
    y: 0,
    width: 16,
    height: 16,
    properties: [
      { name: 'facing', value: 'left' },
      { name: 'feetX', value: x * 16 + 8 },
      { name: 'feetY', value: 12 },
      ...extra,
    ],
  });
  const make = (zones: object[], spawnX = 88, seats: object[] = []): TiledMap =>
    ({
      width: 6,
      height: 1,
      tilewidth: 16,
      tileheight: 16,
      layers: [
        { name: 'collision', type: 'tilelayer', data: [0, 0, 0, 0, 9, 0] },
        { name: 'zones', type: 'objectgroup', objects: zones },
        {
          name: 'spawns',
          type: 'objectgroup',
          objects: [{ id: 2, name: '', x: spawnX, y: 8, width: 0, height: 0 }],
        },
        { name: 'seats', type: 'objectgroup', objects: seats },
      ],
    }) as TiledMap;

  it('reads zones, walls and spawn points', () => {
    const map = parseMap(make([zone('desk-1', 0)]));
    expect(map.zones.get('desk-1')).toMatchObject({ claimable: true, x: 0, width: 2 });
    expect([...map.blocked]).toEqual([0, 0, 0, 0, 1, 0]);
    expect(map.spawns).toEqual([{ x: 5.5, y: 0.5 }]);
  });
  it('reads seats (FR-54)', () => {
    const extra = [
      { name: 'behind', value: true },
      { name: 'screens', value: 3 },
    ];
    const seats = (...objects: object[]) => [...parseMap(make([], 88, objects)).seats.values()];
    expect(seats(chair(1))).toEqual([
      {
        id: 'seat-7',
        x: 1,
        y: 0,
        width: 1,
        height: 1,
        facing: 'left',
        feet: { x: 1.5, y: 0.75 },
        behind: false,
        screens: null,
      },
    ]);
    expect(seats(chair(1, extra))[0]).toMatchObject({ behind: true, screens: 3 });
    expect(() => seats(chair(1.5))).toThrow('tile grid');
  });
  it('refuses overlapping zones, repeated ids and bad spawn points', () => {
    expect(() => parseMap(make([zone('a', 0), zone('b', 1)]))).toThrow('overlap');
    expect(() => parseMap(make([zone('a', 0), zone('a', 2)]))).toThrow('Two zones');
    expect(() => parseMap(make([], 72))).toThrow('spawn');
  });
});
