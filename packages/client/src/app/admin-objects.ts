import {
  DECORATIONS,
  GROUPS,
  THINGS,
  TILE_SIZE,
  type Decoration,
  type Group,
  type TiledMap,
} from '@kwek/shared';
import office from '@kwek/shared/office.json';
import type { Space } from '../net/space.ts';
import { placedBy } from '../ui/decorator.ts';
import { h } from '../ui/dom.ts';
import { redraw } from '../ui/text.ts';
import { confirmDialog } from './dialog.ts';
import { uniqueId } from './form.ts';

/** Every place with a name on the map, in tiles. */
const PLACES = (office as unknown as TiledMap).layers
  .filter(({ name }) => name === 'zones' || name === 'places')
  .flatMap(({ objects = [] }) => objects)
  .map(({ name, x, y, width, height }) => ({
    name,
    left: x / TILE_SIZE,
    top: y / TILE_SIZE,
    right: (x + width) / TILE_SIZE,
    bottom: (y + height) / TILE_SIZE,
  }));

/** Says where a tile is, by the nearest place with a name. */
export function whereIs(x: number, y: number): string {
  let best = '';
  let nearest = Infinity;
  for (const { name, left, top, right, bottom } of PLACES) {
    const dx = Math.max(left - x, 0, x + 1 - right);
    const dy = Math.max(top - y, 0, y + 1 - bottom);
    const distance = Math.hypot(dx, dy);
    if (distance >= nearest) continue;
    nearest = distance;
    best = distance === 0 ? `in the ${name.toLowerCase()}` : `near ${name}`;
  }
  return best;
}

/** All objects, and what an administrator can do with them (FR-115). */
export function objectsSection(space: Space): { element: HTMLElement; destroy(): void } {
  const title = h('h3', {}, 'Objects');
  const id = uniqueId('clear');
  const select = h('select', { id });
  const clear = h(
    'button',
    { type: 'button', class: 'button danger', onClick: () => void clearChosen() },
    'Take away',
  );
  const many = h(
    'div',
    { class: 'field' },
    h('label', { for: id }, 'Take away all decorations of'),
    h('div', { class: 'copy' }, select, clear),
  );
  const list = h('ul', { class: 'list objects-list' });
  const element = h('section', { class: 'part' }, title, many, list);

  /** What can be cleared, by the value in the list. */
  let sets = new Map<string, { label: string; items: Decoration[]; run(): void }>();

  async function clearChosen(): Promise<void> {
    const set = sets.get(select.value);
    if (!set) return;
    const count = set.items.length === 1 ? '1 decoration' : `${set.items.length} decorations`;
    const yes = await confirmDialog({
      title: `Take away ${count}?`,
      text: `This takes away everything of ${set.label} in the office. Things on desks stay.`,
      action: 'Take away',
    });
    if (yes) set.run();
  }

  function update(): void {
    const { decorations, areas, selfId } = space;
    const onDesks = areas.flatMap(({ id: area, ownerId, ownerName, setup }) =>
      (setup?.things ?? []).map((thing) => ({ area, thing, ownerId, ownerName })),
    );
    title.textContent = `Objects (${decorations.length + onDesks.length})`;

    sets = new Map();
    const add = (key: string, label: string, item: Decoration, run: () => void) => {
      const set = sets.get(key) ?? { label, items: [], run };
      set.items.push(item);
      sets.set(key, set);
    };
    for (const group of Object.keys(GROUPS) as Group[]) {
      for (const item of decorations.filter(({ kind }) => DECORATIONS[kind]?.group === group)) {
        add(`group-${group}`, GROUPS[group], item, () => space.clearGroup(group));
      }
    }
    for (const item of decorations) {
      const person = item.by?.id ?? null;
      add(`person-${person}`, placedBy(item.by, selfId), item, () => space.clearPerson(person));
    }
    many.hidden = decorations.length === 0;
    const chosen = select.value;
    redraw(
      select,
      [...sets].map(([key, { label, items }]) => [key, label, items.length]),
      () =>
        [...sets].map(([value, { label, items }]) =>
          h('option', { value }, `${label} (${items.length})`),
        ),
    );
    if (sets.has(chosen)) select.value = chosen;

    const row = (name: string, about: string, focus: string, remove: () => void) =>
      h(
        'li',
        {},
        h('div', {}, h('strong', {}, name), h('p', { class: 'hint' }, about)),
        h(
          'button',
          {
            type: 'button',
            class: 'button',
            'aria-label': `Take away ${name}, ${about}`,
            'data-focus': focus,
            onClick: remove,
          },
          'Take away',
        ),
      );
    redraw(list, [decorations, onDesks], () =>
      decorations.length + onDesks.length === 0
        ? [h('li', { class: 'hint' }, 'Nobody has placed anything yet.')]
        : [
            ...decorations.map(({ id, kind, x, y, by }) =>
              row(
                DECORATIONS[kind]?.name ?? kind,
                `placed by ${placedBy(by, selfId)}, ${whereIs(x, y)}`,
                `decoration-${id}`,
                () => space.takeAway(id),
              ),
            ),
            ...onDesks.map(({ area, thing, ownerId, ownerName }) =>
              row(
                THINGS[thing] ?? thing,
                ownerId === selfId ? 'on your own desk' : `on the desk of ${ownerName}`,
                `thing-${area}-${thing}`,
                () => space.takeFromDesk(area, thing),
              ),
            ),
          ],
    );
  }

  const stops = [space.onDecorations.on(update), space.onAreas.on(update)];
  update();
  return {
    element,
    destroy() {
      for (const stop of stops) stop();
    },
  };
}
