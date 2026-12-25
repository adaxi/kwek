import TIME_ZONES_JSON from '../assets/time-zones.json' with { type: 'json' };

/** The position of the city that each time zone is named after: degrees north and degrees east. */
export const TIME_ZONES = TIME_ZONES_JSON as unknown as Readonly<
  Record<string, readonly [north: number, east: number]>
>;

const DEGREE = Math.PI / 180;
const DAY_MS = 24 * 60 * 60_000;
/** Noon on 1 January 2000 in Greenwich, from which astronomers count. */
const EPOCH = Date.UTC(2000, 0, 1, 12);

/**
 * How high the sun stands in the city of a time zone, in degrees; negative below the horizon. The
 * low-precision formula of the Astronomical Almanac, which is right to a fraction of a degree.
 */
export function sunHeight(timeZone: string, now: number): number {
  const [north, east] = TIME_ZONES[timeZone] ?? [0, 0];
  const days = (now - EPOCH) / DAY_MS;
  const anomaly = (357.528 + 0.9856003 * days) * DEGREE;
  const longitude =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * DEGREE;
  const tilt = 23.439 * DEGREE;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const sidereal = (280.46062 + 360.98564737 * days + east) * DEGREE;
  const latitude = north * DEGREE;
  return (
    Math.asin(
      Math.sin(latitude) * Math.sin(declination) +
        Math.cos(latitude) * Math.cos(declination) * Math.cos(sidereal - ascension),
    ) / DEGREE
  );
}

/** From 0, a dark night, to 1, full day. In between are dawn and dusk. */
export function daylight(timeZone: string, now: number): number {
  return Math.min(1, Math.max(0, (sunHeight(timeZone, now) + 6) / 12));
}
