import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { recentEmojis, rememberEmoji } from '../src/ui/recent-emojis.ts';

let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('remembers the last 10 different emojis, the newest first (FR-70, AC-48)', () => {
  for (const emoji of 'ABCDEFGHIJK') rememberEmoji(emoji);
  expect(recentEmojis().join('')).toBe('KJIHGFEDCB');
  rememberEmoji('D');
  expect(recentEmojis().join('')).toBe('DKJIHGFECB');
});

it('starts empty when what is stored is not a list of emojis', () => {
  for (const bad of ['{', '{"a":1}', 'null', '[1,null]']) {
    stored.set('kwek.emojis', bad);
    expect(recentEmojis()).toEqual([]);
  }
});

it('works without storage', () => {
  const refuse = () => {
    throw new DOMException('', 'SecurityError');
  };
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
  rememberEmoji('A');
  expect(recentEmojis()).toEqual([]);
});
