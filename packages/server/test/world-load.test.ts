import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME_ZONE, STEP_MS, type Axis } from '@kwek/shared';
import { asciiMap } from '../../shared/test/ascii-map.ts';
import { TICK_MS, World } from '../src/world/world.ts';

const PEOPLE = 30;
const SECONDS = 20;

/** Lets everyone walk around at random and returns the processor time per second of walking. */
async function load(rows: string[]): Promise<number> {
  let time = 0;
  const world = new World({
    map: asciiMap(...rows),
    claims: {
      all: () => [],
      claim: () => 'ok',
      release: () => false,
      assign: () => false,
      keepOnly: () => {},
    },
    objects: {
      decorations: () => [],
      add: () => false,
      remove: () => {},
      setups: () => new Map(),
      setUp: () => {},
    },
    settings: { read: () => ({ timeZone: DEFAULT_TIME_ZONE }) },
    media: { createToken: () => Promise.resolve('token'), removePerson: () => Promise.resolve() },
    livekitUrl: null,
    now: () => time,
  });
  const people = Array.from({ length: PEOPLE }, () => {
    // As long as a real account id, because it is in every message.
    const id = crypto.randomUUID();
    const me = { id, username: id, displayName: id.slice(24), avatar: 0, role: 'member' as const };
    const connection = { send: () => {}, close: () => {} };
    const link = world.connect(connection, { me, sessionId: id });
    link.receive(JSON.stringify({ type: 'hello', browserId: id, instanceId: id }));
    return { link, dx: 0, dy: 0 };
  });
  await new Promise((resolve) => setImmediate(resolve));

  const axis = () => (Math.floor(Math.random() * 3) - 1) as Axis;
  let nextTick = 0;
  const start = process.cpuUsage();
  for (let seq = 1; seq <= (SECONDS * 1000) / STEP_MS; seq++) {
    time += STEP_MS;
    for (const person of people) {
      if (Math.random() < 0.05) [person.dx, person.dy] = [axis(), axis()];
      const { dx, dy } = person;
      person.link.receive(JSON.stringify({ type: 'input', seq, dx, dy, run: false }));
    }
    if (time >= nextTick) {
      nextTick += TICK_MS;
      world.tick();
    }
  }
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000 / SECONDS;
}

const row = (fill: string) => `#${fill.repeat(58)}#`;

describe('load with 30 people walking all the time (NFR-1, NFR-11)', () => {
  it.each([
    ['in the open', [row('#'), row('S'), ...Array<string>(36).fill(row('.')), row('#')]],
    ['close together', ['#'.repeat(12), ...Array<string>(8).fill('#..SSSSSS..#'), '#'.repeat(12)]],
    [
      'mostly in one zone',
      ['#'.repeat(12), '#SSSSSSSSSS#', ...Array<string>(8).fill('#mmmmmmmmmm#'), '#'.repeat(12)],
    ],
  ])('%s, uses little processor time', async (_name, rows) => {
    // A tenth of one core. Measured: 25 ms on a 4-core Linux machine, and people mostly stand still.
    expect(await load(rows)).toBeLessThan(100);
  });
});
