import { describe, expect, it } from 'vitest';
import { chooseTiles } from '../src/ui/tile-order.ts';

const spoke = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe('chooseTiles (FR-18)', () => {
  it('shows at most the given number, with recent speakers first in line', () => {
    const shown = chooseTiles([], ['a', 'b', 'c', 'd'], spoke({ d: 5 }), 3);
    expect(shown).toHaveLength(3);
    expect(shown).toContain('d');
  });

  it('gives a new speaker the place of someone silent, and moves nobody else', () => {
    const before = ['a', 'b', 'c'];
    expect(chooseTiles(before, ['a', 'b', 'c', 'd'], spoke({ a: 3, b: 1, c: 2, d: 4 }), 3)).toEqual(
      ['a', 'd', 'c'],
    );
  });

  it('changes nothing while the same people speak again', () => {
    const before = ['a', 'b', 'c'];
    expect(chooseTiles(before, before, spoke({ c: 9, a: 1 }), 9)).toEqual(before);
  });

  it('brings a speaker from the back to the front, where phones show them', () => {
    const before = ['a', 'b', 'c', 'd', 'e'];
    expect(chooseTiles(before, before, spoke({ a: 3, c: 2, e: 4 }), 9)).toEqual([
      'a',
      'e',
      'c',
      'd',
      'b',
    ]);
  });

  it('closes the gap when a camera goes off', () => {
    expect(chooseTiles(['a', 'b', 'c'], ['a', 'c'], spoke({}), 9)).toEqual(['a', 'c']);
  });
});
