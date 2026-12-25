import type { Zone } from '@kwek/shared';
import { openDeskSetup } from '../app/desk-setup.ts';
import { confirmDialog } from '../app/dialog.ts';
import type { Space } from '../net/space.ts';
import { h } from './dom.ts';
import { peopleIn } from './inside.ts';
import { minutes, redraw } from './text.ts';

const CLOCK_MS = 10_000;

/** What the desk button does here and now. */
export type DeskState =
  /** A free desk that we can claim. */
  { kind: 'claim'; zone: Zone } | { kind: 'panel'; label: string };

export function deskState(space: Space, zones: ReadonlyMap<string, Zone>): DeskState {
  const here = space.zone === null ? undefined : zones.get(space.zone);
  const own = space.ownArea;
  if (here?.claimable && here.id !== own?.id) {
    const area = space.areas.find((item) => item.id === here.id);
    if (area?.ownerId) return { kind: 'panel', label: 'Desk' };
    if (!own) return { kind: 'claim', zone: here };
  }
  return own ? { kind: 'panel', label: 'My desk' } : { kind: 'panel', label: 'Desk' };
}

const countFree = (space: Space) => {
  const free = space.areas.filter((area) => !area.ownerId).length;
  return free === 1 ? 'There is 1 left.' : `There are ${free}.`;
};

function nearestFreeDesk(space: Space, zones: ReadonlyMap<string, Zone>): Zone | undefined {
  const at = space.self ?? { x: 0, y: 0 };
  const away = (zone: Zone) =>
    Math.hypot(zone.x + zone.width / 2 - at.x, zone.y + zone.height / 2 - at.y);
  return space.areas
    .filter((area) => !area.ownerId)
    .flatMap((area) => zones.get(area.id) ?? [])
    .sort((a, b) => away(a) - away(b))[0];
}

/** Your own desk, and the one you stand in (FR-28 to FR-31). */
export function createDeskPanel(options: {
  space: Space;
  zones: ReadonlyMap<string, Zone>;
  isAdmin: boolean;
  /** Lets an administrator choose who has a desk (FR-96). */
  onManage: (desk: string) => void;
  /** Sets off to a desk; the panel then only stands in the way. */
  onWalk: (zone: Zone) => void;
}): { element: HTMLElement; destroy(): void } {
  const { space, zones, isAdmin, onManage, onWalk } = options;
  const element = h('div', { class: 'desk-panel' });
  const zoneName = (id: string) => zones.get(id)?.name ?? 'this desk';
  const button = (
    text: string,
    focus: string,
    onClick: () => void,
    { danger = false, label = text } = {},
  ) =>
    h(
      'button',
      {
        type: 'button',
        class: danger ? 'button danger' : 'button',
        'aria-label': label,
        'data-focus': focus,
        onClick,
      },
      text,
    );

  const giveUp = async (id: string) => {
    const yes = await confirmDialog({
      title: `Give up ${zoneName(id)}?`,
      text: 'Anyone can claim it after that.',
      action: 'Give up this desk',
    });
    if (yes) space.release(id);
  };
  const update = () => {
    const now = performance.now();
    const own = space.ownArea;
    const here = space.zone === null ? undefined : zones.get(space.zone);
    const area = here && space.areas.find((item) => item.id === here.id);
    const visiting = here?.claimable && here.id !== own?.id ? here : undefined;
    const inOwn = own !== undefined && space.zone === own.id;
    const inside = inOwn && here ? peopleIn(space, here) : [];
    const keptOut = space.blocks
      .filter((block) => block.until > now)
      .map((block) => ({
        id: block.personId,
        name: block.displayName,
        left: minutes(block.until - now),
      }));

    redraw(element, [own?.id, inOwn, visiting?.id, area?.ownerName, inside, keptOut], () => {
      const parts: Node[] = [];
      if (visiting && area?.ownerId) {
        const ownerName = area.ownerName ?? 'Someone';
        parts.push(h('h3', {}, visiting.name), h('p', {}, `This desk belongs to ${ownerName}.`));
        if (isAdmin) {
          parts.push(button('Change who has this desk', 'admin', () => onManage(visiting.id)));
        }
      } else if (visiting && own) {
        parts.push(
          h('h3', {}, visiting.name),
          h(
            'p',
            {},
            `This desk is free, but you already have ${zoneName(own.id)}. Give that one up first if you want this one.`,
          ),
        );
        if (isAdmin) {
          parts.push(button('Give it to somebody', 'admin', () => onManage(visiting.id)));
        }
      }
      if (own) {
        parts.push(h('h3', {}, `Your desk: ${zoneName(own.id)}`));
        if (!inOwn) {
          parts.push(h('p', {}, 'Go there to see who is inside and to remove people.'));
          const home = zones.get(own.id);
          if (home) parts.push(button('Walk to my desk', 'walk', () => onWalk(home)));
        } else if (inside.length === 0) {
          parts.push(h('p', {}, 'Nobody else is inside.'));
        } else {
          parts.push(
            h('h4', {}, 'Inside now'),
            h(
              'ul',
              { class: 'list' },
              ...inside.map(({ id, name, unavailable }) =>
                h(
                  'li',
                  {},
                  h('span', {}, unavailable ? `${name} (unavailable)` : name),
                  button('Remove', `remove-${id}`, () => space.remove(own.id, id), {
                    label: `Remove ${name}`,
                  }),
                ),
              ),
            ),
            h('p', { class: 'hint' }, 'Someone you remove stays out for 10 minutes.'),
          );
        }
        if (keptOut.length > 0) {
          parts.push(
            h('h4', {}, 'Kept out'),
            h(
              'ul',
              { class: 'list' },
              ...keptOut.map(({ id, name, left }) =>
                h(
                  'li',
                  {},
                  h('span', {}, `${name}, for ${left}`),
                  button('Let back in', `readmit-${id}`, () => space.readmit(own.id, id), {
                    label: `Let ${name} back in`,
                  }),
                ),
              ),
            ),
          );
        }
        parts.push(
          button('Change what is on it', 'setup', () => openDeskSetup(space)),
          button('Give up this desk', 'give-up', () => void giveUp(own.id), { danger: true }),
        );
      }
      if (parts.length === 0) {
        const free = nearestFreeDesk(space, zones);
        parts.push(
          h('p', {}, 'You have no desk yet. Everyone can have one, and your name is then on it.'),
        );
        if (free) {
          parts.push(
            h('p', {}, `Stand at a free desk and choose Claim. ${countFree(space)}`),
            button('Walk to a free desk', 'walk', () => {
              // The nearest one now, which is not always the one when this was drawn.
              const zone = nearestFreeDesk(space, zones);
              if (zone) onWalk(zone);
            }),
          );
        } else {
          parts.push(h('p', {}, 'All desks are taken now.'));
        }
      }
      return parts;
    });
  };

  const cleanUp = [space.onAreas.on(update), space.onPeers.on(update), space.onPeople.on(update)];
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
