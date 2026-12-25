import { placeName, type GameMap } from '@kwek/shared';
import { COLUMN, drawFrame, knownLook, paint } from '../avatars/sheet.ts';
import type { Person, Space } from '../net/space.ts';
import { h } from './dom.ts';
import { minutes, redraw } from './text.ts';

/** How often the minutes that are left are shown again. */
const CLOCK_MS = 10_000;

/** Everyone in the office with where they are, and a way to go there (FR-117 to FR-119). */
export function createPeoplePanel(options: {
  space: Space;
  map: GameMap;
  onGo: (person: string) => void;
  onWave: (person: string) => void;
}): { element: HTMLElement; destroy(): void } {
  const { space, map, onGo, onWave } = options;
  const element = h('div', { class: 'people-panel' });

  const describe = (person: Person) => {
    const { id, displayName: name, avatar, online, unavailableUntil: until } = person;
    const place = placeName(map, person);
    const left = until === null ? null : minutes(until - performance.now());
    const state = !online ? 'connection lost' : left && `unavailable for ${left}`;
    const reachable = online && until === null;
    return { id, name, avatar, where: state ? `${place}, ${state}` : place, reachable };
  };

  const update = () => {
    const { selfId } = space;
    const people = [...space.people.values()]
      .map(describe)
      .sort(
        (a, b) => Number(b.id === selfId) - Number(a.id === selfId) || a.name.localeCompare(b.name),
      );
    redraw(element, people, () => [
      h(
        'ul',
        { class: 'list' },
        ...people.map(({ id, name, avatar, where, reachable }) => {
          const face = h('canvas', { 'aria-hidden': 'true' });
          paint(face, [drawFrame(knownLook(avatar), COLUMN.down)]);
          const own = id === selfId;
          return h(
            'li',
            {},
            h('div', { class: 'people-face' }, face),
            h(
              'div',
              { class: 'people-name' },
              h('strong', {}, own ? `${name} (you)` : name),
              h('span', {}, where),
            ),
            !own &&
              reachable &&
              h(
                'button',
                {
                  type: 'button',
                  class: 'button',
                  'aria-label': `Wave at ${name}`,
                  title: 'Ask for their attention, also when they are not looking at Kwek',
                  'data-focus': `wave-${id}`,
                  onClick: () => onWave(id),
                },
                'Wave',
              ),
            !own &&
              h(
                'button',
                {
                  type: 'button',
                  class: 'button',
                  'aria-label': `Go to ${name}`,
                  'data-focus': id,
                  onClick: () => onGo(id),
                },
                'Go to',
              ),
          );
        }),
      ),
      ...(people.length === 1 ? [h('p', {}, 'Nobody else is here now.')] : []),
    ]);
  };

  const cleanUp = [space.onPeople.on(update), space.onPositions.on(update)];
  const clock = setInterval(update, CLOCK_MS);
  update();
  return {
    element,
    destroy() {
      clearInterval(clock);
      for (const stop of cleanUp) stop();
    },
  };
}
