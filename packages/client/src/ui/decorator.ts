import {
  canDecorate,
  DECORATIONS,
  GROUPS,
  MAX_DECORATIONS,
  type GameMap,
  type Group,
} from '@kwek/shared';
import type { Decorating, Game } from '../contracts.ts';
import type { Space } from '../net/space.ts';
import { picture } from '../objects/pictures.ts';
import './decorator.css';
import { h } from './dom.ts';
import { redraw } from './text.ts';

/** How far from us a place is proposed, in tiles. */
const REACH = 12;

const groupNow = (month = new Date().getMonth()): Group =>
  month === 9 ? 'halloween' : month === 11 ? 'christmas' : 'party';

const lowerFirst = (text: string) => text[0]!.toLowerCase() + text.slice(1);

/** Puts decorations in the office and takes them away (FR-102, FR-110 to FR-113). */
export function createDecorator(options: {
  space: Space;
  map: GameMap;
  isAdmin: boolean;
  decorate: Game['decorate'];
}): {
  element: HTMLElement;
  /** Call it when the element is in the page, because only then it has a size. */
  shown(): void;
  destroy(): void;
} {
  const { space, map, isAdmin, decorate } = options;
  let group = groupNow();
  const state: Decorating = { kind: null, aim: null, selected: null, covered: 0 };

  const groups = h('div', { class: 'decorator-groups' });
  const kinds = h('div', { class: 'decorator-kinds', role: 'group', 'aria-label': 'Objects' });
  const text = h('p', { role: 'status' });
  const act = h('div', {});
  const element = h(
    'div',
    { class: 'decorator' },
    groups,
    kinds,
    h('div', { class: 'decorator-now' }, text, act),
  );

  const own = () => space.decorations.filter(({ by }) => by?.id === space.selfId).length;
  const full = () => !isAdmin && own() >= MAX_DECORATIONS;
  const at = (x: number, y: number) =>
    space.decorations.find((item) => item.x === x && item.y === y);
  const isFree = (x: number, y: number) => canDecorate(map, x, y) && !at(x, y);

  /** The nearest free tile to a place, but not the one we stand on. */
  function propose(from: { x: number; y: number }): Decorating['aim'] {
    const self = space.self ?? from;
    let best: Decorating['aim'] = null;
    let nearest = REACH;
    const [left, top] = [Math.floor(from.x) - REACH, Math.floor(from.y) - REACH];
    for (let y = top; y <= top + 2 * REACH; y++) {
      for (let x = left; x <= left + 2 * REACH; x++) {
        const distance = Math.hypot(x + 0.5 - from.x, y + 0.5 - from.y);
        const ours = Math.floor(self.x) === x && Math.floor(self.y) === y;
        if (distance >= nearest || ours || !isFree(x, y)) continue;
        nearest = distance;
        best = { x, y };
      }
    }
    return best;
  }

  function choose(kind: string | null): void {
    state.kind = kind === state.kind ? null : kind;
    state.selected = null;
    state.aim = state.kind && space.self ? propose(space.self) : null;
    update();
  }

  function put(): void {
    const { kind, aim } = state;
    if (kind && aim && isFree(aim.x, aim.y) && !full()) space.decorate(kind, aim.x, aim.y);
  }

  function update(): void {
    const selected = space.decorations.find(({ id }) => id === state.selected);
    if (!selected) state.selected = null;
    if (full()) state.kind = null;
    if (!state.kind) state.aim = null;
    const count = own();

    redraw(groups, [group, count], () => [
      ...Object.entries(GROUPS).map(([key, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: 'button',
            'aria-pressed': String(key === group),
            'data-focus': key,
            onClick: () => {
              group = key as Group;
              state.kind = null;
              update();
            },
          },
          name,
        ),
      ),
      h(
        'span',
        { class: 'decorator-count' },
        isAdmin
          ? `${count} placed by you`
          : `${Math.max(0, MAX_DECORATIONS - count)} of ${MAX_DECORATIONS} left`,
      ),
    ]);
    redraw(kinds, [group, state.kind], () =>
      Object.entries(DECORATIONS)
        .filter(([, kind]) => kind.group === group)
        .map(([key, { name }]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(key === state.kind),
              'data-focus': key,
              onClick: () => choose(key),
            },
            picture(key, 2),
            h('span', {}, name),
          ),
        ),
    );

    const allowed = state.aim !== null && isFree(state.aim.x, state.aim.y);
    const say = selected
      ? `${DECORATIONS[selected.kind]!.name}, placed by ${placedBy(selected.by, space.selfId)}.`
      : state.kind
        ? state.aim && !allowed
          ? 'It cannot stand there. Choose another place.'
          : `Choose a place for the ${lowerFirst(DECORATIONS[state.kind]!.name)} on the map.`
        : full()
          ? `You have placed ${MAX_DECORATIONS}. Choose one in the office to take it away, and you can place another.`
          : 'Choose an object to put down, or one in the office to take away.';
    if (text.textContent !== say) text.textContent = say;
    redraw(act, [state.kind, allowed, selected?.id], () => {
      if (selected) {
        return [
          h(
            'button',
            {
              type: 'button',
              class: 'button danger',
              'data-focus': 'act',
              onClick: () => space.takeAway(selected.id),
            },
            'Take away',
          ),
        ];
      }
      if (!state.kind) return [];
      return [
        h(
          'button',
          {
            type: 'button',
            class: 'button primary',
            'data-focus': 'act',
            disabled: !allowed,
            onClick: put,
          },
          'Put it here',
        ),
      ];
    });
    decorate({ ...state }, isFree, point);
  }

  function point({ x, y, on, by }: Parameters<Parameters<Game['decorate']>[2]>[0]): void {
    if (state.kind) {
      const there = at(x, y);
      if (by !== 'hover' && there) {
        state.kind = null;
        state.selected = there.id;
      } else {
        state.aim = { x, y };
        // A finger covers the place, so it only shows the object there.
        if (by === 'mouse') put();
      }
    } else {
      if (by === 'hover') return;
      state.selected = on;
    }
    update();
  }

  function measure(): void {
    const card = element.closest('.hud-panel');
    const covered = card ? window.innerHeight - card.getBoundingClientRect().top : 0;
    if (covered === state.covered) return;
    state.covered = covered;
    update();
  }
  window.addEventListener('resize', measure);

  const stop = space.onDecorations.on(() => {
    // Where we just put one is taken now, so the next one goes beside it.
    if (state.aim && !isFree(state.aim.x, state.aim.y)) {
      state.aim = propose({ x: state.aim.x + 0.5, y: state.aim.y + 0.5 });
    }
    update();
  });
  update();
  return {
    element,
    shown: measure,
    destroy() {
      stop();
      window.removeEventListener('resize', measure);
      decorate(null, isFree, point);
    },
  };
}

export const placedBy = (by: { id: string; displayName: string } | null, selfId: string): string =>
  by === null ? 'someone who has left' : by.id === selfId ? 'you' : by.displayName;
