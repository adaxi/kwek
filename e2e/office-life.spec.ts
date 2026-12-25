import { expect, test } from '@playwright/test';
import { inZone, seatAt, type Point, type Seat } from '@kwek/shared';
import { callApi, MAP, Team, type Member } from './office.ts';

/** The acceptance scenarios of specs/002-office-life. AC-46 is about the map: see office.test.ts. */

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

/** An open piece of floor between the lounge and the doors to the garden. */
const FLOOR = { x: 38.5, y: 23.5 };
const beside = (tiles: number) => ({ x: FLOOR.x + tiles, y: FLOOR.y });
/** A stool at the island in the kitchen, and the free tile below it. */
const STOOL = seatAt(MAP, { x: 16.5, y: 6.5 })!;

const seatsIn = (zoneId: string) =>
  [...MAP.seats.values()].filter((seat) => inZone(MAP.zones.get(zoneId)!, seat));
const on = (seat: Seat): Point => ({ x: seat.x + 0.5, y: seat.y + 0.5 });
const press = (member: Member, key: string) => member.page.keyboard.press(key);

/** How `member` sees someone; themselves without an `other`. */
const pose = (member: Member, other: Member = member) =>
  member.page.evaluate((id) => window.kwekGame!.pose(id), other.me.id);
const litScreens = (member: Member) => member.page.evaluate(() => window.kwekGame!.litScreens());
const daylight = (member: Member) => member.page.evaluate(() => window.kwekGame!.daylight());
/** The name tag of someone, with everything around it, on the screen of `member`. */
const person = (member: Member, name: string) =>
  member.page.locator('.game-person').filter({ hasText: name });

/** Two people who stand next to each other. */
async function pair(): Promise<[Member, Member]> {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(beside(-1));
  await b.walkTo(beside(1));
  await expect.poll(() => a.peers).toEqual([b.me.id]);
  return [a, b];
}

test('AC-36: X dances for everyone, until a step (FR-46)', async () => {
  const [a, b] = await pair();
  const seen = async () => (await pose(b, a))?.dancing;
  await press(a, 'x');
  await expect.poll(seen).toBe(true);
  await a.walkTo(beside(0));
  await expect.poll(seen).toBe(false);
  await press(a, 'x');
  await expect.poll(seen).toBe(true);
  await press(a, 'x');
  await expect.poll(seen).toBe(false);
});

test('AC-37: B cuts sound both ways, and shows for how long (FR-47 to FR-50)', async () => {
  const [a, b] = await pair();
  await a.turnOn('microphone');
  await b.turnOn('microphone', 'camera');
  await a.receives('video');
  await b.receives('audio');

  await press(a, 'b');
  await expect(person(b, 'Ada')).toContainText('15 min');
  await a.expectOn('microphone', false);
  await a.page.waitForTimeout(500);
  await a.receivesNothing();
  await b.receivesNothing();
  // Nothing can be turned on while unavailable.
  await press(a, 'm');
  await a.page.waitForTimeout(500);
  await a.expectOn('microphone', false);

  await press(a, 'b');
  await expect.poll(() => a.peers).toEqual([b.me.id]);
  await expect(person(b, 'Ada')).not.toContainText('min');
  await a.expectOn('microphone', false);
  await a.receives('video');
});

test('AC-38: someone unavailable is alone in a meeting room too (FR-48)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkInto('room-fern');
  await press(a, 'b');
  await expect(a.page.getByRole('button', { name: 'I’m available again' })).toBeVisible();
  await b.walkInto('room-fern');
  await b.turnOn('microphone', 'camera');
  expect([a.peers, b.peers]).toEqual([[], []]);
  await expect(b.page.locator('.hud-status')).toContainText('Ada (unavailable)');
  await a.receivesNothing();
  expect(await a.received()).toEqual({ audio: 0, video: 0 });
});

test('AC-39: being unavailable survives a reload (FR-51)', async () => {
  const [a, b] = await pair();
  await a.page.locator('.hud-bar [data-control=away]').click();
  await a.page.getByRole('button', { name: '30 minutes' }).click();
  await expect(person(b, 'Ada')).toContainText('30 min');
  await a.reload();
  await expect(a.page.locator('.hud-status')).toContainText('Unavailable for 30 minutes');
  await expect(person(b, 'Ada')).toContainText('30 min');
  expect(a.peers).toEqual([]);
  await a.page.getByRole('button', { name: 'I’m available again' }).click();
  await expect.poll(() => a.peers).toEqual([b.me.id]);
});

test('AC-40: Shift runs at twice the speed (FR-52, FR-53)', async () => {
  const a = await team.enter('Ada');
  const hold = async (...keys: string[]) => {
    await a.walkTo({ x: 31.5, y: FLOOR.y });
    const from = a.at.x;
    for (const key of keys) await a.page.keyboard.down(key);
    await a.page.waitForTimeout(800);
    for (const key of keys.reverse()) await a.page.keyboard.up(key);
    await a.page.waitForTimeout(400);
    return a.at.x - from;
  };
  const walked = await hold('ArrowRight');
  const ran = await hold('Shift', 'ArrowRight');
  expect(walked).toBeGreaterThan(3.5);
  expect(ran / walked).toBeGreaterThan(1.6);
  expect(ran / walked).toBeLessThan(2.4);
});

test('AC-41: a seat holds one person (FR-54, FR-55)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  const below = { x: STOOL.x + 0.5, y: STOOL.y + 1.5 };
  await a.walkTo(on(STOOL));
  await expect.poll(async () => (await pose(a))?.sitting).toBe(STOOL.facing);

  await b.walkTo(below);
  await expect.poll(async () => (await pose(b, a))?.sitting).toBe(STOOL.facing);
  await b.page.keyboard.down('ArrowUp');
  await b.page.waitForTimeout(700);
  await b.page.keyboard.up('ArrowUp');
  expect(seatAt(MAP, b.at)).toBeNull();

  await a.walkTo({ x: below.x + 2, y: below.y });
  await expect.poll(async () => (await pose(b, a))?.sitting).toBeNull();
  await b.walkTo(on(STOOL));
  await expect.poll(async () => (await pose(a, b))?.sitting).toBe(STOOL.facing);
});

test('AC-42: the owner takes the chair at their desk back (FR-56)', async () => {
  const owner = await team.enter('Ada');
  const guest = await team.enter('Bo');
  const chair = seatsIn('desk-09')[0]!;
  await owner.walkInto('desk-09');
  await owner.page.getByRole('button', { name: 'Claim Desk 9' }).click();
  await expect(owner.page.getByRole('button', { name: 'My desk' })).toBeVisible();
  await guest.walkTo(on(chair));
  await guest.turnOn('microphone');
  await owner.receives('audio');

  await owner.walkTo(on(chair));
  await expect.poll(async () => (await pose(owner))?.sitting).toBe(chair.facing);
  await expect.poll(async () => (await pose(owner, guest))?.sitting).toBeNull();
  expect(guest.zone).toBe('desk-09');
  await guest.expectOn('microphone', true);
  await owner.receives('audio');
  await expect(guest.page.locator('.hud')).toContainText('Ada');

  await guest.setOff(on(chair));
  await guest.page.waitForTimeout(1500);
  expect(seatAt(MAP, guest.at)).toBeNull();
  expect(seatAt(MAP, owner.at)?.id).toBe(chair.id);
});

test('AC-43: the screens turn on while someone sits at a desk (FR-58)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  expect(await litScreens(b)).toBe(0);
  await a.walkTo(on(seatsIn('desk-12')[0]!));
  await expect.poll(() => litScreens(a)).toBe(1);
  await expect.poll(() => litScreens(b)).toBe(1);
  await a.walkTo(FLOOR);
  await expect.poll(() => litScreens(a)).toBe(0);
  await expect.poll(() => litScreens(b)).toBe(0);
});

test('AC-44: light follows the time in the office’s time zone (FR-59 to FR-61)', async () => {
  const noon = await team.member('Ada');
  const night = await team.member('Bo');
  await noon.page.clock.setFixedTime(new Date('2026-12-24T12:00:00+01:00'));
  await night.page.clock.setFixedTime(new Date('2026-12-24T22:00:00+01:00'));
  await noon.enter();
  await night.enter();
  await expect.poll(() => daylight(noon)).toBe(1);
  await expect.poll(() => daylight(night)).toBe(0);

  const path = '/api/admin/settings';
  await expect(
    callApi(night.page, 'PATCH', path, { timeZone: 'Pacific/Auckland' }),
  ).rejects.toThrow('403');
  try {
    await team.api('PATCH', path, { timeZone: 'Pacific/Auckland' });
    await expect.poll(() => daylight(night), { timeout: 2000 }).toBe(1);
  } finally {
    await team.api('PATCH', path, { timeZone: 'Europe/Brussels' });
  }
  await expect.poll(() => daylight(night), { timeout: 2000 }).toBe(0);
});

test('AC-44: an administrator chooses the time zone in the menu (FR-60)', async () => {
  const a = await team.member('Ada');
  await team.api('PATCH', `/api/admin/accounts/${a.me.id}`, { role: 'admin' });
  await a.enter();
  await a.page.getByRole('button', { name: 'Menu' }).click();
  await a.page.getByRole('button', { name: /invitations|Administration/ }).click();
  const zones = a.page.getByRole('combobox', { name: 'Time zone' });
  await expect(zones).toHaveValue('Europe/Brussels');
  await zones.selectOption('Asia/Tokyo');
  await expect(zones).toBeEnabled();
  expect(await team.api('GET', '/api/admin/settings')).toEqual({ timeZone: 'Asia/Tokyo' });
  await zones.selectOption('Europe/Brussels');
  await expect
    .poll(() => team.api('GET', '/api/admin/settings'))
    .toEqual({ timeZone: 'Europe/Brussels' });
});

test('AC-45: ten people sit in a meeting room and hear each other (FR-64)', async () => {
  test.setTimeout(150_000);
  const seats = seatsIn('room-willow');
  expect(seats).toHaveLength(10);
  const people: Member[] = [];
  for (let i = 0; i < seats.length; i += 5) {
    const names = seats.slice(i, i + 5).map((_, index) => `P${i + index + 1}`);
    people.push(...(await Promise.all(names.map((name) => team.enter(name)))));
  }
  await Promise.all(people.map((member, index) => member.walkTo(on(seats[index]!))));
  await expect.poll(() => people.every(({ peers }) => peers.length === 9)).toBe(true);
  for (const [index, member] of people.entries()) {
    await expect
      .poll(async () => (await pose(people[0]!, member))?.sitting)
      .toBe(seats[index]!.facing);
  }
  for (const speaker of [people[0]!, people[9]!]) {
    await speaker.turnOn('microphone');
    const listeners = people.filter((member) => member !== speaker);
    await Promise.all(listeners.map((listener) => listener.receives('audio', 10_000)));
    await speaker.control('microphone').click();
    await speaker.page.waitForTimeout(500);
  }
});

const openPicker = async (member: Member) => {
  await member.page.locator('.hud-bar [data-control=emoji]').click();
  await expect(member.page.getByRole('searchbox')).toBeVisible();
};
const choose = (member: Member, emoji: string) =>
  member.page.locator(`[data-emoji="${emoji}"]`).first().click();

test('AC-47: an emoji shows in a speech bubble for 5 seconds (FR-68, FR-69)', async () => {
  const [a, b] = await pair();
  const bubble = (viewer: Member) => person(viewer, 'Ada').locator('.game-bubble');
  await openPicker(a);
  await a.page.getByRole('searchbox').fill('party popper');
  await choose(a, '🎉');
  await expect(bubble(b)).toHaveText('🎉');
  await expect(bubble(a)).toHaveText('🎉');
  await b.page.waitForTimeout(3500);
  await expect(bubble(b)).toHaveCount(1);
  await expect(bubble(b)).toHaveCount(0, { timeout: 3000 });

  // The key opens the picker too, and does not end up in the search field.
  await press(a, 'e');
  await expect(a.page.getByRole('searchbox')).toHaveValue('');
});

test('AC-48: the picker remembers the last 10 emojis (FR-70)', async () => {
  const a = await team.enter('Ada');
  const emojis = ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😉', '😊'];
  for (const emoji of emojis) {
    await openPicker(a);
    await choose(a, emoji);
    await expect(a.page.getByRole('searchbox')).toBeHidden();
  }
  await a.reload();
  await openPicker(a);
  const last = a.page.getByRole('region', { name: 'Last used' }).locator('[data-emoji]');
  await expect(last).toHaveText(emojis.slice(1).reverse());
});

test('on a phone, everything is within reach (FR-35, FR-46, FR-47, FR-68)', async () => {
  const phone = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
  const a = await team.enter('Ada', { context: phone });
  const bar = (await a.page.locator('.hud-bar').boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(360);

  await openPicker(a);
  await choose(a, '😀');
  await expect(a.page.locator('.game-bubble')).toHaveText('😀');
  await a.page.getByRole('button', { name: 'Menu' }).click();
  await a.page.getByRole('button', { name: 'Dance' }).click();
  await expect.poll(async () => (await pose(a))?.dancing).toBe(true);
  await a.page.getByRole('button', { name: 'Menu' }).click();
  await a.page.getByRole('button', { name: 'Be unavailable' }).click();
  await a.page.getByRole('button', { name: '1 hour' }).click();
  await expect(person(a, 'Ada')).toContainText('60 min');
});

test('AC-49: the scroll wheel zooms, and the browser remembers it (FR-71)', async () => {
  const a = await team.enter('Ada');
  // A meeting room's name plate is as wide as the room allows, so it shows the size of the map.
  const size = () =>
    a.page.evaluate(() =>
      parseFloat(document.querySelector<HTMLElement>('.game-plate')?.style.maxWidth || '0'),
    );
  await expect.poll(size).toBeGreaterThan(0);
  const start = await size();
  await a.page.mouse.move(640, 300);
  await a.page.mouse.wheel(0, -100);
  await expect.poll(size).toBeGreaterThan(start);
  // It glides, and rests one whole step further.
  const larger = (start * 4) / 3;
  await expect.poll(size).toBeCloseTo(larger, 5);
  await a.reload();
  await expect.poll(size).toBeCloseTo(larger, 5);
  for (let i = 0; i < 6; i++) {
    await a.page.mouse.wheel(0, 100);
    await a.page.waitForTimeout(120);
  }
  await expect.poll(size).toBeLessThan(start);
  await a.page.screenshot({ path: 'test-results/zoomed-out.png' });
});
