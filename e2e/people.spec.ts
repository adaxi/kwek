import { expect, test } from '@playwright/test';
import { distance, MAP, Team } from './office.ts';

/** The acceptance scenarios of specs/006-people. The rest of them are unit tests of the server. */

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const kitchen = MAP.places.find(({ name }) => name === 'Kitchen')!;
const oak = [...MAP.zones.values()].find(({ name }) => name === 'Oak room')!;

test('AC-74, AC-75: on a phone, the list leads into a meeting room, silently', async () => {
  const ada = await team.enter('Ada', { context: PHONE });
  const bo = await team.enter('Bo');
  await bo.walkInto(oak.id);
  await bo.turnOn('microphone');
  await ada.turnOn('microphone');

  await ada.page.getByRole('button', { name: 'People in the office: 2' }).tap();
  const list = ada.page.getByRole('dialog', { name: 'People in the office' });
  await expect(list.getByRole('listitem').filter({ hasText: 'Bo' })).toContainText('Oak room');
  await ada.page.screenshot({ path: 'test-results/people-phone.png' });
  await list.getByRole('button', { name: 'Go to Bo' }).tap();

  await expect.poll(() => ada.zone).toBe(oak.id);
  await expect.poll(() => bo.peers).toEqual([ada.me.id]);
  await expect.poll(() => distance(ada.at, bo.at)).toBeLessThan(2);
  await ada.expectOn('microphone', false);
  await expect(ada.page.getByText('You are with Bo in Oak room.')).toContainText(
    'Your microphone is off.',
  );
  await ada.page.screenshot({ path: 'test-results/people-arrived.png' });
  await ada.receives('audio');
  await bo.receivesNothing();
  // Walking goes on from the new place.
  await ada.setOff({ x: bo.at.x, y: bo.at.y });
  await expect.poll(() => distance(ada.at, bo.at)).toBeLessThan(0.5);
});

test('AC-74: with the keyboard, the list follows everyone and leads to the kitchen', async () => {
  const ada = await team.enter('Ada');
  const bo = await team.enter('Bo');
  await team.enter('Cleo');
  await ada.page.keyboard.press('p');
  const list = ada.page.getByRole('dialog', { name: 'People in the office' });
  const row = list.getByRole('listitem').filter({ hasText: 'Bo' });
  await expect(row).toContainText('Office');
  await expect(list.getByRole('listitem').first()).toContainText('Ada (you)');
  await bo.setOff({ x: kitchen.x + kitchen.width / 2, y: kitchen.y + kitchen.height / 2 });
  await expect(row).toContainText('Kitchen', { timeout: 20_000 });
  await ada.page.screenshot({ path: 'test-results/people-list.png' });
  await list.getByRole('button', { name: 'Go to Bo' }).focus();
  await ada.page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(ada.page.getByText('You are with Bo.')).toBeVisible();
  await expect.poll(() => ada.peers).toContain(bo.me.id);
});

test('AC-78, AC-79: the keyboard shortcuts are easy to find on a computer', async () => {
  const { page } = await team.enter('Ada');
  const overview = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await page.keyboard.press('?');
  await expect(overview).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/shortcuts.png' });
  await page.keyboard.press('Escape');
  await expect(overview).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(overview).toBeVisible();

  const phone = await team.enter('Bo', { context: PHONE });
  await phone.page.getByRole('button', { name: 'Menu' }).tap();
  await expect(phone.page.getByRole('button', { name: 'Decorate' })).toBeVisible();
  await expect(phone.page.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0);
});

test('AC-80: a wave reaches someone who looks at another tab', async () => {
  const ada = await team.enter('Ada');
  const bo = await team.enter('Bo');
  await bo.walkInto(oak.id);
  // The browser of the tests always has the focus and shows no notifications.
  await bo.page.evaluate(() => {
    document.hasFocus = () => false;
    const shown: string[] = [];
    class Fake {
      static permission = 'granted';
      close = () => {};
      constructor(title: string) {
        shown.push(title);
      }
    }
    Object.assign(window, { Notification: Fake, shown });
  });
  await ada.page.keyboard.press('p');
  await ada.page.getByRole('button', { name: 'Wave at Bo' }).click();
  await expect(ada.page.getByText('You waved at Bo.')).toBeVisible();
  await expect(bo.page.getByText('Ada waves at you.')).toBeVisible();
  await expect(bo.page).toHaveTitle('👋 Ada – Kwek');
  const shown = () => bo.page.evaluate(() => (window as unknown as { shown: string[] }).shown);
  expect(await shown()).toEqual(['Ada waves at you']);
  await bo.page.screenshot({ path: 'test-results/wave.png' });
  await ada.page.screenshot({ path: 'test-results/wave-sent.png' });

  await bo.page.getByRole('button', { name: 'Go to Ada' }).click();
  await expect.poll(() => bo.peers).toEqual([ada.me.id]);
  await expect.poll(() => bo.zone).toBeNull();
});

test('FR-71: zooming glides in small steps', async () => {
  const { page } = await team.enter('Ada');
  await page.mouse.move(640, 300);
  await page.evaluate(() => {
    const sizes: number[] = [];
    Object.assign(window, { sizes });
    const look = () => {
      const plate = document.querySelector<HTMLElement>('.game-plate')!;
      sizes.push(parseFloat(plate.style.maxWidth));
      requestAnimationFrame(look);
    };
    look();
  });
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(60);
  await page.screenshot({ path: 'test-results/zooming.png' });
  await page.waitForTimeout(700);
  const sizes = await page.evaluate(() => (window as unknown as { sizes: number[] }).sizes);
  const steps = new Set(sizes);
  console.log(`Sizes while zooming: ${[...steps].map((size) => size.toFixed(0)).join(' ')}`);
  expect(steps.size).toBeGreaterThan(5);
  expect(sizes.at(-1)! / sizes[0]!).toBeCloseTo(4 / 3, 5);
  const frames = () => page.evaluate(() => window.kwekGame!.frames());
  const before = await frames();
  await page.waitForTimeout(1000);
  expect(await frames()).toBe(before);
});

test('FR-71: Shift with the wheel stops at any size, which stays after a reload', async () => {
  const ada = await team.enter('Ada');
  const { page } = ada;
  const size = () =>
    page.evaluate(() =>
      parseFloat(document.querySelector<HTMLElement>('.game-plate')?.style.maxWidth || '0'),
    );
  await expect.poll(size).toBeGreaterThan(0);
  const start = await size();
  await page.mouse.move(640, 300);
  await page.keyboard.down('Shift');
  for (let i = 1; i <= 6; i++) {
    await page.mouse.wheel(0, 100);
    await expect.poll(size).toBeCloseTo(start / 1.04 ** i, 2);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `test-results/precise-${i}.png` });
  }
  await page.keyboard.up('Shift');
  const chosen = await size();
  await ada.reload();
  await expect.poll(size).toBeCloseTo(chosen, 2);
});
