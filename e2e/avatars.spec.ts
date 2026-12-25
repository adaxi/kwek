import { expect, test, type Page } from '@playwright/test';
import { KINDS, lookFromNumber, seatAt, type Look } from '@kwek/shared';
import { callApi, MAP, Team, type Member } from './office.ts';

/** The acceptance scenarios of specs/003-avatars. AC-53 and AC-56 are also unit tests. */

let team: Team;
test.beforeAll(async ({ browser }) => {
  team = await Team.create(browser);
});
test.afterEach(() => team.clear());

const FLOOR = { x: 38.5, y: 23.5 };
const STOOL = seatAt(MAP, { x: 16.5, y: 6.5 })!;

async function openEditor(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /profile/i }).click();
  return page.getByRole('dialog', { name: 'Your profile' });
}

const choose = (page: Page, group: string, name: string) =>
  page.getByRole('group', { name: group, exact: true }).getByText(name, { exact: true }).click();

/** How `member` sees the avatar of someone. */
const seen = async (member: Member, other: Member): Promise<Look | null> => {
  const pose = await member.page.evaluate((id) => window.kwekGame!.pose(id), other.me.id);
  return lookFromNumber(pose?.avatar);
};

for (const [device, size] of [
  ['computer', { width: 1280, height: 720 }],
  ['phone', { width: 360, height: 740 }],
] as const) {
  test(`AC-50: every choice shows one whole avatar on a ${device} (FR-76)`, async () => {
    const { page } = await team.enter('Ada', { context: { viewport: size } });
    const editor = await openEditor(page);
    const check = async (name: string) => {
      const pictures = editor.locator('.avatar canvas:visible');
      const facts = await pictures.evaluateAll((all) =>
        all.map((element) => {
          const canvas = element as HTMLCanvasElement;
          const box = canvas.getBoundingClientRect();
          const card = canvas.closest('.avatar')!.getBoundingClientRect();
          return {
            art: [canvas.width, canvas.height],
            shown: [box.width, box.height],
            inside: box.left >= card.left && box.right <= card.right && card.right <= innerWidth,
            drawn: canvas
              .getContext('2d')!
              .getImageData(0, 0, canvas.width, canvas.height)
              .data.some((value) => value > 0),
          };
        }),
      );
      expect(facts.length).toBeGreaterThan(1);
      for (const fact of facts) {
        expect(fact).toEqual({ art: [24, 32], shown: [48, 64], inside: true, drawn: true });
      }
      await editor
        .locator('.avatar-editor')
        .screenshot({ path: `test-results/${device}-${name}.png` });
    };
    await check('ready');
    for (const part of ['Head', 'Body', 'Trousers']) {
      await choose(page, 'What to change', part);
      await check(part);
    }
    await choose(page, 'Kind of avatar', 'Unusual');
    await check('unusual');
  });
}

test('AC-51 and AC-52: others see a new avatar at once, and it stays (FR-74 to FR-85)', async () => {
  const a = await team.enter('Ada');
  const b = await team.enter('Bo');
  await a.walkTo(FLOOR);
  await b.walkTo({ x: FLOOR.x + 2, y: FLOOR.y });
  await expect.poll(() => seen(b, a)).not.toBeNull();
  const before = await seen(b, a);

  let editor = await openEditor(a.page);
  const example = editor.getByRole('img', { name: 'Your avatar' });
  const drawing = () => example.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  const steps = [await drawing()];
  const pick = async (group: string, name: string) => {
    await choose(a.page, group, name);
    steps.push(await drawing());
  };
  await choose(a.page, 'What to change', 'Head');
  await pick('Hair or headwear', 'Curls');
  await editor.getByRole('group', { name: 'Colour of the hair' }).getByTitle('blue').click();
  await choose(a.page, 'What to change', 'Body');
  await pick('Clothes', 'Stripes');
  await editor.getByRole('group', { name: 'Colour' }).getByTitle('purple').click();
  await choose(a.page, 'What to change', 'Trousers');
  await pick('Trousers', 'Shorts');
  await editor.getByRole('group', { name: 'Colour' }).getByTitle('green').click();
  await editor.getByRole('button', { name: 'Turn left' }).click();
  steps.push(await drawing());
  expect(new Set(steps).size).toBe(steps.length);
  expect(await seen(b, a)).toEqual(before);
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect
    .poll(() => seen(b, a), { timeout: 1000 })
    .toMatchObject({
      head: 'curls',
      hair: 9,
      body: 'stripes',
      bodyColour: 7,
      trousers: 'shorts',
      trousersColour: 3,
    });

  editor = await openEditor(a.page);
  await choose(a.page, 'Kind of avatar', 'Unusual');
  await choose(a.page, 'Who do you want to be?', 'Panda');
  await editor.getByRole('button', { name: 'Save' }).click();
  const panda = { kind: 'panda', colour: 0 };
  await expect.poll(() => seen(b, a), { timeout: 1000 }).toEqual(panda);
  await b.page.screenshot({ path: 'test-results/panda.png' });
  await a.reload();
  await expect.poll(() => seen(a, a)).toEqual(panda);
});

test('AC-53: unusual avatars walk, sit and dance (FR-84)', async () => {
  const a = await team.enter('Ada');
  const kinds = KINDS.slice(0, 3);
  for (const [i, kind] of kinds.entries()) {
    await callApi(a.page, 'PATCH', '/api/me', { avatar: 100 + 8 * i });
    await expect.poll(() => seen(a, a)).toEqual({ kind, colour: 0 });
  }
  await a.walkTo({ x: STOOL.x + 0.5, y: STOOL.y + 0.5 });
  const pose = () => a.page.evaluate(() => window.kwekGame!.pose());
  await expect.poll(async () => (await pose())?.sitting).toBe(STOOL.facing);
  await a.walkTo({ x: STOOL.x + 0.5, y: STOOL.y + 1.5 });
  await a.page.keyboard.press('x');
  await expect.poll(async () => (await pose())?.dancing).toBe(true);
});

test('AC-54: a surprise is only kept when it is saved (FR-75)', async () => {
  const a = await team.enter('Ada');
  // The map shows the avatar once the server has told who everybody is.
  await expect.poll(() => seen(a, a)).not.toBeNull();
  const before = await seen(a, a);
  const editor = await openEditor(a.page);
  const example = editor.getByRole('img', { name: 'Your avatar' });
  const drawing = () => example.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  const first = await drawing();
  await editor.getByRole('button', { name: 'Surprise me' }).click();
  expect(await drawing()).not.toBe(first);
  await editor.getByRole('button', { name: 'Close' }).click();
  expect(await seen(a, a)).toEqual(before);
  await a.reload();
  await expect.poll(() => seen(a, a)).toEqual(before);
});

test('AC-55: an avatar that does not exist is refused (FR-72)', async () => {
  const [a, b] = [await team.enter('Ada'), await team.enter('Bo')];
  await expect.poll(() => seen(b, a)).not.toBeNull();
  const before = await seen(b, a);
  await expect(callApi(a.page, 'PATCH', '/api/me', { avatar: 50 })).rejects.toThrow();
  expect(await seen(b, a)).toEqual(before);
});
