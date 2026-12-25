import type { Zone } from '@kwek/shared';
import type { MediaSession } from '../media/media-session.ts';
import type { Person, Space } from '../net/space.ts';
import { deskState } from './desk-panel.ts';
import { h } from './dom.ts';
import { icon } from './icons.ts';
import { isAway, peopleIn } from './inside.ts';
import { listNames, minutes, redraw } from './text.ts';

/** Where we are and who can hear us (FR-16), whether we can claim it (FR-28), who sees our screen (FR-21), and being away (FR-50). */
export class Status {
  readonly element = h('div', { class: 'hud-status' });
  readonly #place = h('section', { class: 'hud-card', 'aria-label': 'Where you are' });
  readonly #sharing = h('section', { class: 'hud-card is-sharing', 'aria-label': 'Your screen' });
  readonly #away = h('section', { class: 'hud-card is-away', 'aria-label': 'Unavailable' });
  readonly #space: Space;
  readonly #media: MediaSession;
  readonly #zones: ReadonlyMap<string, Zone>;
  readonly #onManage: ((desk: string) => void) | null;

  /** `onManage`: for administrators, to choose who gets the desk that we stand in (FR-96). */
  constructor(
    space: Space,
    media: MediaSession,
    zones: ReadonlyMap<string, Zone>,
    onManage: ((desk: string) => void) | null,
  ) {
    this.#onManage = onManage;
    this.#space = space;
    this.#media = media;
    this.#zones = zones;
    this.element.append(this.#away, this.#sharing, this.#place);
  }

  /** `withPicture`: people whose camera is shown already; they need no second mark here. */
  update(withPicture: ReadonlySet<string>): void {
    const { peers, zone, people, areas } = this.#space;
    const person = (id: string): Pick<Person, 'displayName' | 'media'> =>
      people.get(id) ?? {
        displayName: 'Someone',
        media: { microphone: false, camera: false, screen: false },
      };
    const here = zone === null ? undefined : this.#zones.get(zone);
    const inside = here && peopleIn(this.#space, here);
    const names = peers.map((id) => person(id).displayName);
    const chips = peers
      .filter((id) => !withPicture.has(id))
      .map((id) => ({
        name: person(id).displayName,
        microphone: person(id).media.microphone,
        speaking: this.#media.speaking.has(id),
      }));
    const insideNames = inside
      ? inside.map(({ name, unavailable }) => (unavailable ? `${name} (unavailable)` : name))
      : names;
    const title = zone === null ? null : (this.#zones.get(zone)?.name ?? 'Private area');
    const area = areas.find((item) => item.id === zone);
    const owner = area?.ownerId === this.#space.selfId ? 'yours' : (area?.ownerName ?? null);

    const desk = deskState(this.#space, this.#zones);
    const free = desk.kind === 'claim' ? desk.zone.id : null;

    this.#place.hidden = zone === null && peers.length === 0;
    this.#place.classList.toggle('is-private', zone !== null);
    redraw(this.#place, [title, owner, names, insideNames, chips, free], () => [
      title === null
        ? h('h2', {}, `Talking with ${listNames(names, 3)}`)
        : h('h2', {}, icon('lock'), title, owner !== null && h('span', {}, ` · ${owner}`)),
      ...(title === null
        ? []
        : [
            h(
              'p',
              {},
              insideNames.length === 0
                ? 'Private. Nobody else is here.'
                : `Private. Inside with you: ${listNames(insideNames)}.`,
            ),
          ]),
      ...(free === null
        ? []
        : [
            h('p', {}, 'This desk is free, and you have none yet.'),
            h(
              'button',
              {
                type: 'button',
                class: 'button primary',
                'data-focus': 'claim',
                onClick: () => this.#space.claim(free),
              },
              'Claim this desk',
            ),
            ...(this.#onManage
              ? [
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'button',
                      'data-focus': 'assign',
                      onClick: () => this.#onManage?.(free),
                    },
                    'Give it to somebody',
                  ),
                ]
              : []),
          ]),
      ...(chips.length === 0
        ? []
        : [
            h(
              'ul',
              { class: 'chips', tabindex: 0, 'aria-label': 'Without a camera picture' },
              ...chips.map((chip) =>
                h(
                  'li',
                  { class: `chip${chip.speaking ? ' is-speaking' : ''}` },
                  icon(chip.microphone ? 'microphone' : 'microphone-off'),
                  chip.name,
                  h(
                    'span',
                    { class: 'visually-hidden' },
                    chip.microphone ? ', microphone on' : ', microphone off',
                  ),
                ),
              ),
            ),
          ]),
    ]);

    this.#showAway();

    const sharing = this.#media.local.isOn('screen');
    this.#sharing.hidden = !sharing;
    if (!sharing) return;
    redraw(this.#sharing, names, () => [
      h(
        'p',
        {},
        icon('screen'),
        names.length === 0
          ? 'You are sharing your screen. Nobody is close enough to see it.'
          : `You are sharing your screen with ${listNames(names)}.`,
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'button danger',
          'data-focus': 'stop',
          onClick: () => void this.#media.local.turnOff('screen'),
        },
        'Stop sharing',
      ),
    ]);
  }

  #showAway(): void {
    const { self } = this.#space;
    this.#away.hidden = !isAway(self);
    if (!self || !isAway(self)) return;
    const left = minutes(self.unavailableUntil! - performance.now());
    redraw(this.#away, left, () => [
      h('h2', {}, icon('away'), `Unavailable for ${left}`),
      h('p', {}, 'Nobody hears or sees you, and you do not hear or see anyone.'),
      h(
        'button',
        {
          type: 'button',
          class: 'button',
          'data-focus': 'available',
          onClick: () => this.#space.setUnavailable(0),
        },
        'I’m available again',
      ),
    ]);
  }
}
