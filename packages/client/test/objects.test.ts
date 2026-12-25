// @vitest-environment happy-dom
import { COMPUTERS, DECORATIONS, THINGS, type Decoration, type Facing } from '@kwek/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asciiMap } from '../../shared/test/ascii-map.ts';
import { objectsSection, whereIs } from '../src/app/admin-objects.ts';
import { openDeskSetup } from '../src/app/desk-setup.ts';
import type { Decorating, Game } from '../src/contracts.ts';
import { Space, type Person } from '../src/net/space.ts';
import { deskParts, FRAMES } from '../src/objects/pictures.ts';
import { createDecorator } from '../src/ui/decorator.ts';

const VIEWS: Facing[] = ['up', 'down', 'left', 'right'];

describe('the drawings', () => {
  it('exist for everything that someone can choose, from every side', () => {
    for (const kind of Object.keys(DECORATIONS)) expect(FRAMES.has(kind), kind).toBe(true);
    for (const thing of Object.keys(THINGS)) expect(FRAMES.has(`thing-${thing}`)).toBe(true);
    for (const view of VIEWS) {
      for (const computer of Object.keys(COMPUTERS)) {
        for (const on of [true, false]) {
          const things = ['mug', 'lamp', 'books'];
          const parts = deskParts(view, { computer, things }, on);
          expect(parts).toHaveLength(5);
          for (const { frame } of parts) expect(FRAMES.has(frame), frame).toBe(true);
        }
      }
    }
  });
});

let space: Space;
const item = (id: number, kind: string, x: number, by: Decoration['by']): Decoration => ({
  id,
  kind,
  x,
  y: 1,
  by,
});
const ME = { id: 'me', displayName: 'Me' };
const ADA = { id: 'ada', displayName: 'Ada <b>' };
const show = (...items: Decoration[]) => {
  space.decorations = items;
  space.onDecorations.emit();
};
const press = (root: ParentNode, name: string | RegExp) => {
  const found = [...root.querySelectorAll('button')].find((button) => {
    const text = button.getAttribute('aria-label') ?? button.textContent;
    return typeof name === 'string' ? text === name : name.test(text);
  });
  if (!found) throw new Error(`There is no button ${String(name)}`);
  found.click();
};
beforeEach(() => {
  space = new Space('ws://test');
  space.selfId = 'me';
  space.people.set('me', { id: 'me', x: 1.5, y: 1.5 } as Person);
});
afterEach(() => document.body.replaceChildren());

describe('decorating (FR-102, FR-110 to FR-113)', () => {
  const map = asciiMap('########', '#S     #', '########');
  let element: HTMLElement;
  let made: ReturnType<typeof createDecorator>;
  const destroy = () => made.destroy();
  let state: Decorating | null;
  let point: Parameters<Game['decorate']>[2];
  const says = () => element.querySelector('.decorator-now p')!.textContent;

  function open(isAdmin = false) {
    made = createDecorator({
      space,
      map,
      isAdmin,
      decorate: (next, _isFree, onPoint) => {
        state = next;
        point = onPoint;
      },
    });
    element = made.element;
  }

  it('proposes a place beside us, and puts it there without a mouse', () => {
    const decorate = vi.spyOn(space, 'decorate');
    open();
    press(element, 'Party');
    press(element, 'Cake');
    expect(state).toMatchObject({ kind: 'cake', aim: { x: 2, y: 1 }, selected: null });
    press(element, 'Put it here');
    expect(decorate).toHaveBeenCalledWith('cake', 2, 1);
    show(item(1, 'cake', 2, ME));
    expect(state!.aim).toEqual({ x: 3, y: 1 });
    expect(element.textContent).toContain('4 of 5 left');
    destroy();
    expect(state).toBeNull();
  });

  it('puts it down with a click, and only shows it there after a tap', () => {
    const decorate = vi.spyOn(space, 'decorate');
    open();
    press(element, 'Halloween');
    press(element, 'Pumpkin');
    point({ x: 5, y: 1, on: null, by: 'touch' });
    expect(state!.aim).toEqual({ x: 5, y: 1 });
    expect(decorate).not.toHaveBeenCalled();
    point({ x: 0, y: 1, on: null, by: 'mouse' });
    expect(decorate).not.toHaveBeenCalled();
    expect(says()).toContain('cannot stand there');
    point({ x: 4, y: 1, on: null, by: 'mouse' });
    expect(decorate).toHaveBeenCalledWith('pumpkin', 4, 1);
    destroy();
  });

  it('says who placed something, and takes it away', () => {
    const takeAway = vi.spyOn(space, 'takeAway');
    show(item(7, 'snowman', 4, ADA));
    open();
    point({ x: 4, y: 0, on: 7, by: 'touch' });
    expect(says()).toBe('Snowman, placed by Ada <b>.');
    press(element, 'Take away');
    expect(takeAway).toHaveBeenCalledWith(7);
    show();
    expect(state!.selected).toBeNull();
    destroy();
  });

  it('stops at 5, except for administrators', () => {
    show(...[2, 3, 4, 5, 6].map((x) => item(x, 'cake', x, ME)));
    open();
    press(element, 'Party');
    press(element, 'Cake');
    expect(state!.kind).toBeNull();
    expect(says()).toContain('You have placed 5');
    destroy();
    open(true);
    press(element, 'Party');
    press(element, 'Cake');
    expect(state!.kind).toBe('cake');
    destroy();
  });
});

describe('the desk of someone (FR-106 to FR-108)', () => {
  it('saves a computer and at most 3 things', () => {
    const setUpDesk = vi.spyOn(space, 'setUpDesk');
    space.areas = [
      {
        id: 'desk-01',
        ownerId: 'me',
        ownerName: 'Me',
        setup: { computer: 'laptop', things: ['mug'] },
      },
    ];
    openDeskSetup(space);
    const input = (value: string) =>
      document.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
    expect(input('laptop').checked).toBe(true);
    for (const value of ['old-computer', 'teddy-bear', 'cactus']) input(value).click();
    expect(input('mug').checked).toBe(true);
    expect(input('phone').disabled).toBe(true);
    input('mug').click();
    expect(input('phone').disabled).toBe(false);
    document.querySelector<HTMLButtonElement>('.button.primary')!.click();
    expect(setUpDesk).toHaveBeenCalledWith({
      computer: 'old-computer',
      things: ['teddy-bear', 'cactus'],
    });
  });
});

describe('objects for administrators (FR-115)', () => {
  it('lists everything with who placed it and where, and clears a group after a question', async () => {
    const clearGroup = vi.spyOn(space, 'clearGroup');
    const takeFromDesk = vi.spyOn(space, 'takeFromDesk');
    space.areas = [
      {
        id: 'desk-01',
        ownerId: 'ada',
        ownerName: 'Ada <b>',
        setup: { computer: 'laptop', things: ['mug'] },
      },
    ];
    show(item(1, 'cake', 20, ADA), item(2, 'snowman', 4, null));
    const section = objectsSection(space);
    const { element } = section;
    document.body.append(element);
    expect(element.querySelector('h3')!.textContent).toBe('Objects (3)');
    expect(element.textContent).toContain('placed by Ada <b>');
    expect(element.textContent).toContain('someone who has left');
    press(element, /^Take away Mug, on the desk of Ada/);
    expect(takeFromDesk).toHaveBeenCalledWith('desk-01', 'mug');

    const select = element.querySelector('select')!;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Party (1)',
      'Christmas (1)',
      'Ada <b> (1)',
      'someone who has left (1)',
    ]);
    select.value = 'group-christmas';
    press(element, 'Take away');
    expect(clearGroup).not.toHaveBeenCalled();
    press(document.querySelector('dialog')!, 'Take away');
    await Promise.resolve();
    expect(clearGroup).toHaveBeenCalledWith('christmas');
    section.destroy();
  });

  it('names places by what is near', () => {
    expect(whereIs(20, 4)).toBe('in the kitchen');
    expect(whereIs(4, 10)).toMatch(/^near /);
  });
});
