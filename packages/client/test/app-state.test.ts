import { expect, test } from 'vitest';
import { readLink, viewFor } from '../src/app/state.ts';

test('reads the links that people pass on (FR-22, FR-24)', () => {
  expect(readLink('#invite=a-B_9')).toEqual({ kind: 'invitation', token: 'a-B_9' });
  expect(readLink('#reset=xyz')).toEqual({ kind: 'reset', token: 'xyz' });
  for (const other of ['', '#', '#invite=', '#other=1', 'invite=a', '#invite=a&b=c']) {
    expect(readLink(other)).toBeNull();
  }
});

test('shows the office only while inside or coming back (FR-5, FR-9)', () => {
  expect(viewFor({ kind: 'connecting' })).toBe('entering');
  expect(viewFor({ kind: 'inside' })).toBe('office');
  expect(viewFor({ kind: 'reconnecting' })).toBe('office');
  expect(viewFor({ kind: 'occupied', sameBrowser: true, vacant: false })).toBe('already-open');
  expect(viewFor({ kind: 'occupied', sameBrowser: true, vacant: true })).toBe('already-open');
  expect(viewFor({ kind: 'full' })).toBe('full');
  expect(viewFor({ kind: 'signed-out' })).toBe('signed-out');
});
