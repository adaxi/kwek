import { describe, expect, it } from 'vitest';
import { benchPeers, pairKey, parseClientMessage, type BenchPerson } from '../src/index.ts';

function people(...entries: [string, string | null][]): Map<string, BenchPerson> {
  return new Map(entries.map(([id, zone]) => [id, { id, name: id, zone }]));
}

describe('benchPeers', () => {
  it('connects pairs only, not friends of friends (FR-11)', () => {
    const all = people(['a', null], ['b', null], ['c', null]);
    const near = new Set([pairKey('a', 'b'), pairKey('c', 'b')]);
    expect(benchPeers('a', all, near)).toEqual(['b']);
    expect(benchPeers('b', all, near)).toEqual(['a', 'c']);
    expect(benchPeers('c', all, near)).toEqual(['b']);
  });

  it('connects everyone in the same zone (FR-14)', () => {
    const all = people(['a', 'Desk'], ['b', 'Desk'], ['c', 'Meeting room']);
    expect(benchPeers('a', all, new Set())).toEqual(['b']);
    expect(benchPeers('c', all, new Set())).toEqual([]);
  });

  it('never connects across a zone border, even when near (FR-15)', () => {
    const all = people(['a', 'Desk'], ['b', null]);
    const near = new Set([pairKey('a', 'b')]);
    expect(benchPeers('a', all, near)).toEqual([]);
    expect(benchPeers('b', all, near)).toEqual([]);
  });
});

describe('parseClientMessage', () => {
  it('accepts valid messages and trims the name', () => {
    expect(parseClientMessage('{"type":"hello","key":"k","name":" Ann "}')).toEqual({
      type: 'hello',
      key: 'k',
      name: 'Ann',
    });
    expect(parseClientMessage('{"type":"zone","id":"a","zone":null}')).not.toBeNull();
  });

  it.each([
    'not json',
    'null',
    '[]',
    '{"type":"other"}',
    '{"type":"hello","key":"k","name":"   "}',
    `{"type":"hello","key":"k","name":"${'x'.repeat(25)}"}`,
    '{"type":"near","a":"a","b":"a","on":true}',
    '{"type":"near","a":"a","b":"b","on":"yes"}',
    '{"type":"zone","id":"a","zone":"Unknown"}',
  ])('refuses %s', (raw) => {
    expect(parseClientMessage(raw)).toBeNull();
  });
});
