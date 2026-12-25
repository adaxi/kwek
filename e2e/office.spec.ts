import { expect, test } from '@playwright/test';
import { callApi, distance, MAP, PASSWORD, placeIn, Team, type Member } from './office.ts';

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

/** An open piece of floor near the entrance, away from every desk and room. */
const FLOOR = { x: 38.5, y: 23.5 };
const beside = (tiles: number) => ({ x: FLOOR.x + tiles, y: FLOOR.y });

test('an invitation works once, and gives the account that was asked for (FR-22, AC-10)', async ({
  page,
}) => {
  const { url } = await team.invite();
  await page.goto(url);
  await page.getByLabel('Choose a username').fill('newcomer');
  await page.getByLabel('Choose a password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, newcomer' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.goto('about:blank');
  await page.goto(url);
  await expect(page.locator('main')).toContainText(/no longer works|does not work|already/i);

  await page.goto('about:blank');
  await page.goto('/');
  await page.getByLabel('Username').fill('newcomer');
  await page.getByRole('textbox', { name: 'Password' }).fill('a wrong password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByRole('textbox', { name: 'Password' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, newcomer' })).toBeVisible();
});

test('people hear each other when they walk up (FR-10, FR-11, AC-2, AC-19)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(beside(-3));
  await b.walkTo(beside(3));
  expect(a.peers).toEqual([]);
  await a.expectOn('microphone', false);
  await a.turnOn('microphone');
  await b.receivesNothing();

  // A walk ends a little before or after the middle of a tile, so not at exactly 3 tiles.
  await b.walkTo(beside(-1));
  await b.receives('audio');
  await b.expectOn('microphone', false);
  await b.expectOn('camera', false);
  await expect(b.page.locator('.hud')).toContainText('Ada');

  // Between 3 and 4 tiles keeps them connected; 5 does not.
  await b.walkTo({ x: FLOOR.x, y: FLOOR.y + 1 });
  expect(b.peers).toEqual([a.me.id]);
  await b.walkTo(beside(2));
  await expect.poll(() => b.peers).toEqual([]);
  await b.page.waitForTimeout(500);
  await b.receivesNothing();
});

test('a room is private, and leaving it turns everything off (FR-15, FR-34, AC-4, AC-7, AC-20)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  const c = await team.enter('Cas');
  await a.walkInto('room-fern');
  await a.turnOn('microphone', 'camera', 'screen');
  await c.walkTo({ x: 46.5, y: 10.5 });
  await b.walkTo({ x: 40.5, y: 10.5 });
  const bytes = await b.received();
  expect(bytes.video).toBe(0);

  await b.walkInto('room-fern');
  const share = b.page.locator('video').first();
  await expect(share).toBeVisible({ timeout: 2000 });
  await b.receives('video');
  await b.receives('audio');
  await c.receivesNothing();

  await a.walkTo({ x: 45.5, y: 10.5 });
  await expect.poll(() => a.peers).toEqual([c.me.id]);
  for (const kind of ['microphone', 'camera', 'screen'] as const) await a.expectOn(kind, false);
  await expect(a.page.locator('.hud')).toContainText('You left Fern room, so your');
  await c.receivesNothing();
  expect(await c.received()).toEqual({ audio: 0, video: 0 });
  await expect(b.page.locator('video')).toHaveCount(1); // Only the hidden picture of oneself.
});

test('someone without a desk finds one, claims it and gives it up (FR-28, FR-31)', async () => {
  const phone = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
  const { page } = await team.enter('Ada', { context: phone });
  const bar = (await page.locator('.hud-bar').boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: 'Desk', exact: true }).click();
  await page.screenshot({ path: 'test-results/desk-none.png' });
  await page.getByRole('button', { name: 'Walk to a free desk' }).click();
  const claim = page.getByRole('button', { name: 'Claim this desk' });
  await expect(claim).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: 'test-results/desk-free.png' });
  await claim.click();
  await page.getByRole('button', { name: 'My desk' }).click();
  await page.screenshot({ path: 'test-results/desk-own.png' });
  const giveUp = page.getByRole('button', { name: 'Give up this desk' });
  await giveUp.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Give up this desk' }).last().click();
  await expect(claim).toBeVisible();
});

test('a desk is claimed, and its owner decides who stays (FR-27 to FR-31, AC-15, AC-16, AC-21)', async () => {
  const owner = await team.enter('Ada');
  const guest = await team.enter('Bo');
  await owner.walkInto('desk-16');
  await owner.page.getByRole('button', { name: 'Claim Desk 16' }).click();
  await expect(owner.page.getByRole('button', { name: 'My desk' })).toBeVisible();

  await guest.walkInto('desk-16');
  await expect(guest.page.getByRole('button', { name: 'Claim Desk 16' })).toBeHidden();
  await guest.turnOn('microphone', 'camera');
  await owner.receives('audio');

  await owner.page.getByRole('button', { name: 'My desk' }).click();
  await owner.page.getByRole('button', { name: 'Remove Bo' }).click();
  await expect.poll(() => guest.zone, { timeout: 1000 }).toBe(null);
  await guest.expectOn('microphone', false);
  await guest.expectOn('camera', false);
  await expect(guest.page.locator('.hud')).toContainText('Ada asked you to leave Desk 16');
  await owner.page.waitForTimeout(500);
  await owner.receivesNothing();

  // Neither walking nor reloading brings them back in.
  await guest.setOff(placeIn('desk-16'));
  await guest.page.waitForTimeout(1500);
  expect(guest.zone).toBe(null);
  await guest.reload();
  await guest.setOff(placeIn('desk-16'));
  await guest.page.waitForTimeout(1500);
  expect(guest.zone).toBe(null);

  await owner.page.getByRole('button', { name: 'Let Bo back in' }).click();
  await expect(guest.page.locator('.hud')).toContainText('You can enter Desk 16 again');
  await guest.walkInto('desk-16');

  await owner.page.getByRole('button', { name: 'Give up this desk' }).click();
  await owner.page
    .getByRole('dialog')
    .getByRole('button', { name: 'Give up this desk' })
    .last()
    .click();
  await expect(guest.page.getByRole('button', { name: 'Claim Desk 16' })).toBeVisible();
});

test('a second tab does not disturb the first until it takes over (FR-5, FR-43, FR-44, AC-32 to AC-34)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(beside(-1));
  await b.walkTo(beside(1));
  await a.turnOn('microphone');
  await b.receives('audio');
  const before = a.at;

  const first = a.page;
  const second = await first.context().newPage();
  await second.goto('/');
  await expect(second.getByRole('heading', { name: 'Kwek is already open' })).toBeVisible();
  await b.receives('audio');
  await a.expectOn('microphone', true);

  a.follow(second);
  await second.getByRole('button', { name: 'Use Kwek here' }).click();
  await a.isInside();
  await a.expectOn('microphone', false);
  expect(distance(a.at, before)).toBeLessThan(0.1);
  await expect(first.getByRole('heading', { name: 'Kwek is already open' })).toBeVisible();
  await b.page.waitForTimeout(500);
  await b.receivesNothing();
  await a.turnOn('microphone');
  await b.receives('audio');
  await first.close();

  await second.reload();
  await expect(second.getByRole('heading', { name: 'Kwek is already open' })).toBeHidden();
});

test('disabling an account ends everything at once (FR-25, AC-11)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(beside(-1));
  await b.walkTo(beside(1));
  await a.turnOn('microphone');
  await b.receives('audio');
  await team.api('PATCH', `/api/admin/accounts/${a.me.id}`, { disabled: true });
  await expect(a.page.getByRole('heading', { name: 'You are signed out' })).toBeVisible({
    timeout: 5000,
  });
  await b.page.waitForTimeout(500);
  await b.receivesNothing();
  await expect(
    callApi(a.page, 'POST', '/api/sign-in', { username: a.me.username, password: PASSWORD }),
  ).rejects.toThrow('401');
});

test('another microphone takes over during a conversation (FR-38, AC-27, AC-31)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(beside(-1));
  await b.walkTo(beside(1));
  await a.turnOn('microphone', 'camera');
  await b.receives('audio');

  const choose = async (member: Member) => {
    await member.page.getByRole('button', { name: 'Choose microphone and speaker' }).click();
    return member.page.getByRole('combobox', { name: 'Microphone' });
  };
  const list = await choose(a);
  await expect(list.locator('option')).not.toHaveCount(1);
  await list.selectOption({ label: 'Fake Audio Input 2' });
  await a.page.waitForTimeout(1000);
  await expect(a.page.locator('.hud')).not.toContainText('Your browser uses');
  await b.receives('audio', 2000);
  await a.expectOn('microphone', true);
  await a.expectOn('camera', true);

  await a.control('microphone').click();
  await list.selectOption({ label: 'Fake Audio Input 1' });
  await a.page.waitForTimeout(500);
  await a.expectOn('microphone', false);

  await a.reload();
  await expect((await choose(a)).locator('option:checked')).toHaveText('Fake Audio Input 1');
});

test('someone without microphone and camera hears the others (FR-4, AC-9)', async () => {
  const a = await team.enter('Ada', { start: ['Microphone'] });
  const b = await team.member('Bo');
  await b.page.addInitScript(() => {
    const missing = () => Promise.reject(new DOMException('Not here', 'NotFoundError'));
    navigator.mediaDevices.getUserMedia = missing;
    navigator.mediaDevices.enumerateDevices = () => Promise.resolve([]);
  });
  await b.enter(['Camera']);
  await a.walkTo(beside(-1));
  await a.expectOn('microphone', true);
  await b.walkTo(beside(1));
  await b.receives('audio');
  await b.expectOn('camera', false);
});

test('on a phone, a tap walks around walls and other desks (FR-35, FR-45, AC-35)', async () => {
  const phone = {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  };
  const a = await team.enter('Ada', { context: phone });
  await a.walkInto('room-birch');
  await expect(a.page.locator('.hud')).toContainText('You entered Birch room');
  expect(MAP.zones.get(a.zone!)?.name).toBe('Birch room');
  // The controls fit on the screen.
  const bar = (await a.page.locator('.hud-bar').boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(390);
});
