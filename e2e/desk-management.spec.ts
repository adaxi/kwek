import { expect, test, type Page } from '@playwright/test';
import type { Desk } from '@kwek/shared';
import { Team, type Member } from './office.ts';

/** The acceptance scenarios of specs/004-desk-management. AC-58 is in office.spec.ts. */

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

async function admin(name: string, viewport = { width: 1280, height: 800 }): Promise<Member> {
  const member = await team.member(name, { context: { viewport } });
  await team.api('PATCH', `/api/admin/accounts/${member.me.id}`, { role: 'admin' });
  await member.enter();
  return member;
}
async function openAdministration(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /invitations|Administration/ }).click();
}
const ownerOf = async (name: string) =>
  (await team.api<Desk[]>('GET', '/api/admin/desks')).find((desk) => desk.name === name)?.owner
    ?.displayName;
/** Chooses in the dialog that is open, and saves. */
async function choose(page: Page, question: string, option: RegExp, says: string) {
  const select = page.getByRole('combobox', { name: question });
  const label = await select.locator('option').filter({ hasText: option }).textContent();
  await select.selectOption({ label: label! });
  await expect(page.getByRole('dialog').last()).toContainText(says);
  await page.getByRole('button', { name: 'Change', exact: true }).last().click();
}

test('AC-59 to AC-62: an administrator assigns, moves and swaps desks', async () => {
  const boss = await admin('Boss');
  const ada = await team.enter('Ada');
  const bo = await team.member('Bo');
  const { page } = boss;
  await openAdministration(page);
  await expect(page.getByRole('heading', { name: 'Desks (0 of 32 taken)' })).toBeVisible();

  await page.getByRole('button', { name: 'Assign Desk 11' }).click();
  await choose(page, 'Who gets this desk?', /^Ada/, 'Ada gets Desk 11.');
  await expect(page.getByRole('heading', { name: 'Desks (1 of 32 taken)' })).toBeVisible();
  await expect(ada.page.locator('.hud')).toContainText('An administrator gave you Desk 11');
  await expect(ada.page.getByRole('button', { name: 'My desk' })).toBeVisible();

  // Someone who is not in the office.
  await page.getByRole('button', { name: 'Assign Desk 3', exact: true }).click();
  await choose(page, 'Who gets this desk?', /^Bo$/, 'Bo gets Desk 3.');
  await expect.poll(() => ownerOf('Desk 3')).toBe('Bo');
  await bo.enter();
  await expect(bo.page.getByRole('button', { name: 'My desk' })).toBeVisible();

  await page.getByRole('button', { name: 'Change who has Desk 11' }).click();
  const select = page.getByRole('combobox', { name: 'Who gets this desk?' });
  await select.selectOption({ label: 'Bo (now has Desk 3)' });
  await expect(page.getByRole('dialog').last()).toContainText('Ada gets Desk 3.');
  await page.screenshot({ path: 'test-results/swap.png' });
  await page.getByRole('button', { name: 'Change', exact: true }).last().click();
  await expect.poll(() => ownerOf('Desk 11')).toBe('Bo');
  expect(await ownerOf('Desk 3')).toBe('Ada');
  await page.locator('.desks').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/desks.png' });

  // From the list of people.
  await page.getByLabel('Change the account of Ada').click();
  await page.getByRole('button', { name: 'Change desk' }).click();
  await choose(page, 'Which desk?', /^No desk$/, 'Ada has no desk after this');
  await expect(ada.page.locator('.hud')).toContainText('An administrator released your desk');
  await expect.poll(() => ownerOf('Desk 3')).toBeUndefined();
});

test('AC-64: a desk that changed meanwhile stays as it is, on a phone too (FR-99)', async () => {
  const boss = await admin('Boss', { width: 360, height: 740 });
  const ada = await team.member('Ada');
  await team.member('Bo');
  const { page } = boss;
  await openAdministration(page);
  await page.getByRole('button', { name: 'Assign Desk 11' }).click();
  const select = page.getByRole('combobox', { name: 'Who gets this desk?' });
  await select.selectOption({ label: 'Bo' });
  await team.api('PATCH', '/api/admin/desks', {
    changes: [{ desk: 'desk-11', from: null, to: ada.me.id }],
  });
  await page.getByRole('button', { name: 'Change', exact: true }).last().click();
  const dialog = page.getByRole('dialog').last();
  await expect(dialog).toContainText('Somebody just changed one of these desks');
  await expect(dialog).toContainText('Bo gets Desk 11. Ada has no desk after this.');
  await page.screenshot({ path: 'test-results/changed.png' });
  expect(await ownerOf('Desk 11')).toBe('Ada');
});

test('an administrator gives away the desk they stand in (FR-96)', async () => {
  const boss = await admin('Boss');
  await team.member('Ada');
  const { page } = boss;
  await boss.walkInto('desk-16');
  await page.getByRole('button', { name: 'Give it to somebody' }).click();
  await choose(page, 'Who gets this desk?', /^Ada/, 'Ada gets Desk 16.');
  await page.getByRole('button', { name: 'Desk', exact: true }).click();
  await expect(page.locator('.desk-panel')).toContainText('This desk belongs to Ada');
  await page.getByRole('button', { name: 'Change who has this desk' }).click();
  await choose(page, 'Who gets this desk?', /^Nobody/, 'anyone can claim Desk 16');
  await expect(page.getByRole('button', { name: 'Claim this desk' })).toBeVisible();
});
