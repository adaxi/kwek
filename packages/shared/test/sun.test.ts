import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME_ZONE, daylight, sunHeight, TIME_ZONES } from '../src/index.ts';

const at = (time: string) => Date.parse(time);

describe('the sun (FR-59, FR-61)', () => {
  it('AC-44: is up in Brussels at noon and down at night', () => {
    expect(daylight(DEFAULT_TIME_ZONE, at('2026-12-24T12:00+01:00'))).toBe(1);
    expect(daylight(DEFAULT_TIME_ZONE, at('2026-12-24T22:00+01:00'))).toBe(0);
    expect(daylight('Pacific/Auckland', at('2026-12-24T22:00+01:00'))).toBe(1);
  });

  it.each([
    ['2026-12-24T08:43+01:00', '2026-12-24T16:41+01:00'],
    ['2026-06-21T05:29+02:00', '2026-06-21T22:00+02:00'],
  ])('is at the horizon at the known sunrise and sunset, %s and %s', (rise, set) => {
    // At those moments the middle of the sun is 0.8 degrees below it.
    expect(Math.abs(sunHeight(DEFAULT_TIME_ZONE, at(rise)) + 0.8)).toBeLessThan(0.6);
    expect(Math.abs(sunHeight(DEFAULT_TIME_ZONE, at(set)) + 0.8)).toBeLessThan(0.6);
  });

  it('changes gradually at dusk', () => {
    const dusk = daylight(DEFAULT_TIME_ZONE, at('2026-12-24T16:55+01:00'));
    expect(dusk).toBeGreaterThan(0.1);
    expect(dusk).toBeLessThan(0.6);
  });

  it('knows places all over the world', () => {
    expect(Object.keys(TIME_ZONES).length).toBeGreaterThan(400);
    for (const [name, [north, east]] of Object.entries(TIME_ZONES)) {
      expect(Math.abs(north) <= 90 && Math.abs(east) <= 180, name).toBe(true);
      expect(() => new Intl.DateTimeFormat('en', { timeZone: name }), name).not.toThrow();
    }
  });
});
