import { expect, test } from '@playwright/test';
import { Person } from './person.ts';

const NOTHING = { audio: 0, video: 0 };
const SETTLE_MS = 1500;

let people: Person[] = [];
const enter = async (...args: Parameters<typeof Person.enter>) => {
  const person = await Person.enter(...args);
  people.push(person);
  return person;
};
test.afterEach(async () => {
  await Promise.all(people.map((person) => person.leave()));
  people = [];
});

test('everything starts off, and nobody hears anybody (FR-3, FR-12)', async ({ browser }) => {
  const a = await enter(browser, 'A');
  const b = await enter(browser, 'B');
  await expect(a.control('microphone')).toHaveAttribute('aria-pressed', 'false');
  await expect(a.control('camera')).toHaveAttribute('aria-pressed', 'false');
  await a.near(b, true);
  await a.goTo('Meeting room');
  await b.goTo('Meeting room');
  await b.page.waitForTimeout(SETTLE_MS);
  await expect(a.control('microphone')).toHaveAttribute('aria-pressed', 'false');
  expect(await b.received()).toEqual(NOTHING);
});

test('connections are pairwise (FR-11, AC-3)', async ({ browser }) => {
  const a = await enter(browser, 'A');
  const b = await enter(browser, 'B');
  const c = await enter(browser, 'C');
  await a.turnOn('microphone');
  await a.near(b, true);
  await c.near(b, true);
  await expect.poll(async () => (await b.received()).audio).toBeGreaterThan(0);
  await c.page.waitForTimeout(SETTLE_MS);
  expect(await c.received()).toEqual(NOTHING);
});

test('a client that ignores the rules receives nothing (FR-12, AC-5)', async ({ browser }) => {
  const a = await enter(browser, 'A');
  const b = await enter(browser, 'B');
  const spy = await enter(browser, 'Spy', { rogue: true });
  await a.turnOn('microphone', 'camera');
  await a.near(b, true);
  await expect.poll(async () => (await b.received()).video).toBeGreaterThan(0);
  await spy.page.waitForTimeout(SETTLE_MS);
  expect(await spy.received()).toEqual(NOTHING);

  // The check itself works: once connected by the rules, the spy does receive media.
  await a.near(spy, true);
  await expect.poll(async () => (await spy.received()).audio).toBeGreaterThan(0);

  // And it is cut off again, although it never unsubscribes.
  await a.near(spy, false);
  await spy.page.waitForTimeout(500);
  expect(await spy.receivedDuring(SETTLE_MS)).toEqual(NOTHING);
});

test('audio starts within 1 s and stops within 500 ms (NFR-3)', async ({ browser }) => {
  const a = await enter(browser, 'A');
  const b = await enter(browser, 'B');
  await a.turnOn('microphone');
  const starts: number[] = [];
  const stops: number[] = [];
  for (let round = 0; round < 10; round++) {
    const started = b.timeUntilAudio('starts');
    await a.near(b, true);
    starts.push(Math.round(await started));
    await b.page.waitForTimeout(300);
    const stopped = b.timeUntilAudio('stops');
    await a.near(b, false);
    stops.push(Math.round(await stopped));
  }
  console.log(`  audio starts after (ms): ${starts.join(', ')}`);
  console.log(`  audio stops after (ms):  ${stops.join(', ')}`);
  expect(Math.max(...starts)).toBeLessThan(1000);
  expect(Math.max(...stops)).toBeLessThan(500);
});

test('leaving a zone closes everything before new people can listen (FR-34, AC-20)', async ({
  browser,
}) => {
  const a = await enter(browser, 'A');
  const b = await enter(browser, 'B');
  const spy = await enter(browser, 'C', { rogue: true });
  await a.near(spy, true); // C stands just outside the zone.
  await a.goTo('Desk');
  await b.goTo('Desk');
  await a.turnOn('microphone', 'camera', 'screen');
  await expect.poll(async () => (await b.received()).video).toBeGreaterThan(0);
  expect(await spy.received()).toEqual(NOTHING);

  await a.goTo('Open space');
  for (const kind of ['microphone', 'camera', 'screen'] as const) {
    await expect(a.control(kind)).toHaveAttribute('aria-pressed', 'false');
  }
  await expect(a.page.locator('#notice')).toContainText('because you left a private area');
  await spy.page.waitForTimeout(SETTLE_MS);
  expect(await spy.received()).toEqual(NOTHING);

  // A and C are connected now: when A chooses to speak, C hears it.
  await a.turnOn('microphone');
  await expect.poll(async () => (await spy.received()).audio).toBeGreaterThan(0);
});

test('entering a zone keeps the microphone as it was (FR-33, AC-22)', async ({ browser }) => {
  const a = await enter(browser, 'A');
  await a.turnOn('microphone');
  await a.goTo('Meeting room');
  await a.page.waitForTimeout(500);
  await expect(a.control('microphone')).toHaveAttribute('aria-pressed', 'true');
  await a.goTo('Open space');
  await a.goTo('Meeting room');
  await a.page.waitForTimeout(500);
  await expect(a.control('microphone')).toHaveAttribute('aria-pressed', 'false');
});
