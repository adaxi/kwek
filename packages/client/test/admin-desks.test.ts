import type { Desk } from '@kwek/shared';
import { describe, expect, it } from 'vitest';
import { groupDesks, planDesk } from '../src/app/admin-desks.ts';

const ada = { id: 'ada', displayName: 'Ada' };
const bo = { id: 'bo', displayName: 'Bo' };
const cleo = { id: 'cleo', displayName: 'Cleo' };
const desk = (n: number, owner: Desk['owner'] = null): Desk => ({
  id: `desk-${n}`,
  name: `Desk ${n}`,
  owner,
});
const DESKS = [desk(3, bo), desk(11, ada), desk(12)];
const plan = (at: number, person: typeof ada | null, swap = false) =>
  planDesk(DESKS, DESKS[at]!, person, swap);

describe('changing desks (FR-91 to FR-95)', () => {
  it('says what changes for whom', () => {
    expect(plan(2, cleo)?.text).toBe('Cleo gets Desk 12.');
    expect(plan(2, bo)?.text).toBe('Bo moves from Desk 3 to Desk 12. Desk 3 becomes free.');
    expect(plan(1, cleo)?.text).toBe('Cleo gets Desk 11. Ada has no desk after this.');
    expect(plan(1, bo)?.text).toBe(
      'Bo moves from Desk 3 to Desk 11. Ada has no desk after this, and Desk 3 becomes free.',
    );
    expect(plan(1, bo, true)?.text).toBe('Bo moves from Desk 3 to Desk 11. Ada gets Desk 3.');
    expect(plan(1, null)?.text).toBe('Ada has no desk after this, and anyone can claim Desk 11.');
  });

  it('asks the server for exactly that', () => {
    expect(plan(1, bo, true)?.changes).toEqual([
      { desk: 'desk-11', from: 'ada', to: 'bo' },
      { desk: 'desk-3', from: 'bo', to: 'ada' },
    ]);
    expect(plan(2, bo, true)?.changes).toEqual([
      { desk: 'desk-12', from: null, to: 'bo' },
      { desk: 'desk-3', from: 'bo', to: null },
    ]);
    expect(plan(1, ada)).toBeNull();
    expect(plan(2, null)).toBeNull();
    expect([plan(1, bo), plan(2, bo), plan(1, cleo)].map((item) => item?.canSwap)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('groups the desks of the office', () => {
    const groups = groupDesks(Array.from({ length: 32 }, (_, i) => desk(32 - i)));
    expect(groups.map(({ desks }) => desks.length)).toEqual([8, 8, 8, 8]);
    expect(groups[1]!.title).toBe('Desk 9 to 16, near Fern room and Linden hall');
    expect(groups[1]!.desks[0]!.name).toBe('Desk 9');
  });
});
