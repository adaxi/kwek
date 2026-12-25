import { HEADS, KINDS, READY_MADE, type Look } from '@kwek/shared';
import { describe, expect, it } from 'vitest';
import { CLOTHES, HAIRS, SKINS } from '../src/avatars/person.ts';
import { drawFrame, FRAMES } from '../src/avatars/sheet.ts';
import { UNUSUAL_COLOURS } from '../src/avatars/unusual.ts';
import { COLOURS, UNUSUAL } from '@kwek/shared';

const LOOKS: Look[] = [
  ...HEADS.map((head) => ({ ...READY_MADE[0]!, head, beard: true, glasses: 'glasses' as const })),
  ...KINDS.map((kind) => ({ kind, colour: 0 })),
];

describe('drawing avatars', () => {
  it('has every colour that can be chosen', () => {
    expect(SKINS).toHaveLength(COLOURS.skin);
    expect(HAIRS).toHaveLength(COLOURS.hair);
    expect(CLOTHES).toHaveLength(COLOURS.clothes);
    for (const kind of KINDS) expect(UNUSUAL_COLOURS[kind]).toHaveLength(UNUSUAL[kind]);
  });

  it('draws everyone walking, sitting and dancing, at about the same size (AC-53)', () => {
    for (const look of LOOKS) {
      const pictures = Array.from({ length: FRAMES }, (_, frame) => drawFrame(look, frame).data);
      expect(new Set(pictures.map((data) => data.join())).size).toBeGreaterThanOrEqual(10);
      for (const data of pictures) {
        const drawn = data.filter((value, i) => i % 4 === 3 && value > 0).length;
        expect(drawn).toBeGreaterThan(300);
        expect(drawn).toBeLessThan(600);
      }
    }
  });

  it('shows each head differently from every side', () => {
    for (const frame of [0, 3, 9]) {
      const heads = HEADS.map((head) => drawFrame({ ...READY_MADE[0]!, head }, frame).data.join());
      // From the back, a side part looks like short hair.
      expect(new Set(heads).size).toBeGreaterThanOrEqual(HEADS.length - 1);
    }
  });
});
