import { expect, test, type Page } from '@playwright/test';
import { canDecorate, type Point } from '@kwek/shared';
import { MAP, Team, type Member } from './office.ts';

/** The acceptance scenarios of specs/005-objects. The rest of them are unit tests of the server. */

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(async () => {
  await team.clearDecorations();
  await team.clear();
});

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

async function admin(name: string): Promise<Member> {
  const member = await team.member(name);
  await team.api('PATCH', `/api/admin/accounts/${member.me.id}`, { role: 'admin' });
  await member.enter();
  return member;
}
async function menu(page: Page, item: string) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: item }).click();
}
/** Free tiles near someone, nearest first. */
function freeNear(at: Point): Point[] {
  const tiles: Point[] = [];
  for (let y = 0; y < MAP.height; y++) {
    for (let x = 0; x < MAP.width; x++) {
      const middle = { x: x + 0.5, y: y + 0.5 };
      const away = Math.hypot(middle.x - at.x, middle.y - at.y);
      // Above us, because the tray covers what is below.
      if (away > 1.5 && middle.y < at.y && canDecorate(MAP, x, y)) tiles.push(middle);
    }
  }
  const away = (tile: Point) => Math.hypot(tile.x - at.x, tile.y - at.y);
  return tiles.sort((a, b) => away(a) - away(b));
}
/** Where a tile is once the map has moved up for the tray. */
async function onScreen(page: Page, tile: Point): Promise<Point> {
  await page.waitForTimeout(300);
  return page.evaluate((tile) => window.kwekGame!.onScreen(tile), tile);
}
const placed = (page: Page) => page.evaluate(() => window.kwekGame!.decorations());

test('AC-66, AC-69: on a phone, objects appear for everyone, up to 5', async () => {
  const ada = await team.enter('Ada', { context: PHONE });
  const bo = await team.enter('Bo');
  await menu(ada.page, 'Decorate');
  const tray = ada.page.getByRole('dialog', { name: 'Decorate' });
  await tray.getByRole('button', { name: 'Party', exact: true }).click();
  await tray.getByRole('button', { name: 'Balloons' }).click();
  const [spot] = freeNear(ada.at);
  const at = await onScreen(ada.page, spot!);
  await ada.page.touchscreen.tap(at.x, at.y);
  await ada.page.waitForTimeout(300);
  await ada.page.screenshot({ path: 'test-results/objects-phone.png' });
  expect(await placed(bo.page)).toEqual([]);
  await tray.getByRole('button', { name: 'Put it here' }).click();
  await expect
    .poll(() => placed(bo.page))
    .toEqual([{ kind: 'balloons', x: Math.floor(spot!.x), y: Math.floor(spot!.y) }]);

  for (let left = 4; left > 0; left--) {
    await expect(tray).toContainText(`${left} of 5 left`);
    await tray.getByRole('button', { name: 'Put it here' }).click();
  }
  await expect(tray).toContainText('You have placed 5');
  await expect.poll(() => placed(bo.page)).toHaveLength(5);

  // Bo takes the first one away with the mouse, and Ada can place one again.
  await menu(bo.page, 'Decorate');
  const where = await onScreen(bo.page, spot!);
  await bo.page.mouse.click(where.x, where.y);
  await expect(bo.page.getByText('Balloons, placed by Ada.')).toBeVisible();
  await bo.page.getByRole('button', { name: 'Take away' }).click();
  await expect(tray).toContainText('1 of 5 left');
  await expect.poll(() => placed(ada.page)).toHaveLength(4);

  // They are still there for someone who comes back.
  await bo.reload();
  await expect.poll(() => placed(bo.page)).toHaveLength(4);
});

test('AC-67, AC-72: an administrator decorates with the mouse and clears Christmas', async () => {
  const boss = await admin('Boss');
  const { page } = boss;
  await menu(page, 'Decorate');
  const tray = page.getByRole('dialog', { name: 'Decorate' });
  const spots = freeNear(boss.at).filter(({ x }, i) => i % 3 === 0 && Math.abs(x - boss.at.x) < 9);
  const kinds = ['Christmas tree', 'Snowman', 'Reindeer', 'Star light', 'Presents', 'Candy cane'];
  await tray.getByRole('button', { name: 'Christmas', exact: true }).click();
  for (const [i, name] of kinds.entries()) {
    await tray.getByRole('button', { name, exact: true }).click();
    const { x, y } = await onScreen(page, spots[i]!);
    await page.mouse.move(x, y);
    if (i === 3) await page.screenshot({ path: 'test-results/objects-mouse.png' });
    await page.mouse.click(x, y);
    await expect.poll(() => placed(page)).toHaveLength(i + 1);
  }
  await tray.getByRole('button', { name: 'Party', exact: true }).click();
  await tray.getByRole('button', { name: 'Cake', exact: true }).click();
  await tray.getByRole('button', { name: 'Put it here' }).click();
  await expect(tray).toContainText('7 placed by you');
  await tray.getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/objects-office.png' });

  await menu(page, 'Administration');
  const dialog = page.getByRole('dialog', { name: 'Administration' });
  await dialog.getByLabel('Take away all decorations of').selectOption({ label: 'Christmas (6)' });
  await dialog.locator('.objects-list').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/objects-admin.png' });
  await dialog.getByRole('button', { name: 'Take away', exact: true }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Take away' }).click();
  await expect.poll(() => placed(page)).toHaveLength(1);
  expect((await placed(page))[0]!.kind).toBe('cake');
});

test('AC-70, AC-71: the computer and things of someone move along with them', async () => {
  const ada = await team.enter('Ada', { context: PHONE });
  const boss = await admin('Boss');
  const { page } = ada;
  await ada.walkInto('desk-17');
  await page.getByRole('button', { name: 'Claim this desk' }).click();
  await page.getByRole('button', { name: 'My desk' }).click();
  await page.getByRole('button', { name: 'Change what is on it' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your desk' });
  await dialog.getByText('Old computer').click();
  await dialog.getByText('Teddy bear').click();
  await dialog.getByText('Picture frame').click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/desk-phone.png' });
  await dialog.getByRole('button', { name: 'Save' }).click();
  const setup = { computer: 'old-computer', things: ['teddy-bear', 'picture-frame'] };
  const setups = () => boss.page.evaluate(() => window.kwekGame!.setups());
  await expect.poll(setups).toEqual({ 'desk-17': setup });

  await team.api('PATCH', '/api/admin/desks', {
    changes: [
      { desk: 'desk-17', from: ada.me.id, to: null },
      { desk: 'desk-06', from: null, to: ada.me.id },
    ],
  });
  await expect.poll(setups).toEqual({ 'desk-06': setup });

  await menu(boss.page, 'Administration');
  await boss.page.getByRole('button', { name: 'Take away Teddy bear, on the desk of Ada' }).click();
  await expect
    .poll(setups)
    .toEqual({ 'desk-06': { computer: 'old-computer', things: ['picture-frame'] } });
});
