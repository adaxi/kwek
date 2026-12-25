import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audience, UNPUBLISH_TIMEOUT_MS } from '../src/media/audience.ts';

describe('Audience', () => {
  let log: string[];
  let finishStop: () => void;
  let audience: Audience;

  beforeEach(() => {
    vi.useFakeTimers();
    log = [];
    audience = new Audience({
      allow: (ids) => log.push(`allow ${ids.join(',')}`),
      receive: (ids) => log.push(`receive ${ids.join(',')}`),
      stopMedia: () => {
        log.push('stop');
        return new Promise((resolve) => (finishStop = resolve));
      },
    });
  });
  afterEach(() => vi.useRealTimers());

  it('gives access without stopping anything in the open space (FR-33, FR-34)', async () => {
    await audience.update({ peers: ['b'], zone: null });
    await audience.update({ peers: [], zone: null });
    await audience.update({ peers: ['c'], zone: 'Desk' });
    expect(log).not.toContain('stop');
    expect(log.at(-1)).toBe('allow c');
  });

  it('gives new people access only after media has stopped on leaving a zone (FR-34)', async () => {
    await audience.update({ peers: ['b'], zone: 'Desk' });
    log.length = 0;
    const leaving = audience.update({ peers: ['c'], zone: null });
    await vi.advanceTimersByTimeAsync(10);
    expect(log).toEqual(['allow ', 'receive c', 'stop']);
    finishStop();
    await leaving;
    expect(log).toEqual(['allow ', 'receive c', 'stop', 'allow c']);
  });

  it('treats going straight from one zone to another as leaving', async () => {
    await audience.update({ peers: [], zone: 'Desk' });
    void audience.update({ peers: [], zone: 'Meeting room' });
    expect(log).toContain('stop');
  });

  it('does not wait forever for LiveKit', async () => {
    await audience.update({ peers: [], zone: 'Desk' });
    const leaving = audience.update({ peers: ['c'], zone: null });
    await vi.advanceTimersByTimeAsync(UNPUBLISH_TIMEOUT_MS);
    await leaving;
    expect(log.at(-1)).toBe('allow c');
  });

  it('skips an outdated peer set that was still waiting', async () => {
    await audience.update({ peers: [], zone: 'Desk' });
    const first = audience.update({ peers: ['c'], zone: null });
    const second = audience.update({ peers: ['d'], zone: null });
    finishStop();
    await Promise.all([first, second]);
    expect(log).not.toContain('allow c');
    expect(log.at(-1)).toBe('allow d');
  });
});
