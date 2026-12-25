import { describe, expect, it } from 'vitest';
import {
  BODIES,
  COLOURS,
  HEADS,
  isPerson,
  KINDS,
  lookFromNumber,
  lookToNumber,
  randomLook,
  READY_MADE,
  TROUSERS,
  UNUSUAL,
} from '../src/index.ts';

describe('avatars as a number', () => {
  it('has the selection of FR-73 and FR-77 to FR-81', () => {
    expect([READY_MADE.length, HEADS.length, BODIES.length, TROUSERS.length]).toEqual([
      12, 16, 8, 5,
    ]);
    expect(KINDS).toHaveLength(12);
  });

  it('gives back every look', () => {
    const looks = [
      ...READY_MADE,
      ...KINDS.flatMap((kind) =>
        Array.from({ length: UNUSUAL[kind] }, (_, colour) => ({ kind, colour })),
      ),
      ...Array.from({ length: 2000 }, () => randomLook('person')),
    ];
    for (const look of looks) expect(lookFromNumber(lookToNumber(look))).toEqual(look);
    const last = {
      ...READY_MADE[0]!,
      skin: COLOURS.skin - 1,
      head: HEADS.at(-1)!,
      hair: COLOURS.hair - 1,
      headwear: COLOURS.clothes - 1,
      beard: true,
      glasses: 'sunglasses' as const,
      body: BODIES.at(-1)!,
      bodyColour: COLOURS.clothes - 1,
      trousers: TROUSERS.at(-1)!,
      trousersColour: COLOURS.clothes - 1,
    };
    expect(lookFromNumber(lookToNumber(last))).toEqual(last);
    expect(lookFromNumber(lookToNumber(last) + 1)).toBeNull();
  });

  it('keeps the 8 avatars from before (FR-87)', () => {
    for (let number = 0; number < 8; number++) {
      expect(isPerson(lookFromNumber(number)!)).toBe(true);
    }
  });

  it('refuses what is no avatar (AC-55)', () => {
    const panda = lookToNumber({ kind: 'panda', colour: 1 });
    for (const wrong of [8, 99, panda + 1, 999, -1, 1.5, NaN, Infinity, '1', null, undefined]) {
      expect(lookFromNumber(wrong)).toBeNull();
    }
  });
});
