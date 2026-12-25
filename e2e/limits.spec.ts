import { expect, test } from '@playwright/test';
import { placeIn, Team, type Member } from './office.ts';

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

test('a page where nothing moves draws nothing (NFR-10, AC-26)', async () => {
  const a = await team.enter('Ada');
  await team.enter('Bo');
  await a.turnOn('microphone');
  await a.page.waitForTimeout(1500);
  const frames = () => a.page.evaluate(() => window.kwekGame!.frames());
  const before = await frames();
  await a.page.waitForTimeout(3000);
  expect((await frames()) - before).toBeLessThanOrEqual(1);
});

test('memory does not grow while people connect and disconnect (NFR-9, AC-26)', async () => {
  test.setTimeout(150_000);
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  const near = { x: 36.5, y: 23.5 };
  const far = { x: 43.5, y: 23.5 };
  await a.walkTo({ x: 34.5, y: 23.5 });
  await b.turnOn('microphone', 'camera');

  const cdp = await a.page.context().newCDPSession(a.page);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('Performance.enable');
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const value = (name: string) => metrics.find((metric) => metric.name === name)!.value;
    return { heap: value('JSHeapUsedSize') / 1e6, nodes: value('Nodes') };
  };
  const meet = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await b.walkTo(near);
      await a.receives('video');
      await b.walkTo(far);
      await expect.poll(() => a.peers).toEqual([]);
    }
  };
  await meet(3);
  const before = await measure();
  await meet(12);
  const after = await measure();
  console.log(`  memory: ${before.heap.toFixed(1)} MB, later ${after.heap.toFixed(1)} MB`);
  console.log(`  elements: ${before.nodes}, later ${after.nodes}`);
  expect(after.heap - before.heap).toBeLessThan(2);
  expect(after.nodes - before.nodes).toBeLessThan(100);
});

test('30 people in one room all hear the speaker (NFR-1, AC-6)', async () => {
  test.setTimeout(180_000);
  const names = Array.from({ length: 30 }, (_, i) => `P${i + 1}`);
  const people: Member[] = [];
  while (names.length > 0) {
    people.push(...(await Promise.all(names.splice(0, 5).map((name) => team.enter(name)))));
  }
  // The room is private wherever they stand in it.
  const place = placeIn('room-linden');
  for (const person of people) await person.setOff(place);
  await expect
    .poll(() => people.filter(({ peers }) => peers.length === 29).length, { timeout: 60_000 })
    .toBe(30);
  const [speaker, ...listeners] = people;
  await speaker!.turnOn('microphone');
  await Promise.all(listeners.map((listener) => listener.receives('audio', 20_000)));

  const extra = await team.member('Late');
  await extra.page.getByRole('button', { name: 'Enter the office' }).click();
  await expect(extra.page.getByRole('heading', { name: 'The office is full' })).toBeVisible();
});
