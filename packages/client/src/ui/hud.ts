import {
  MAX_DECORATIONS,
  parseMap,
  seatAt,
  UNAVAILABLE_MINUTES,
  type ToClient,
  placeInZone,
} from '@kwek/shared';
import office from '@kwek/shared/office.json';
import type { CreateHud, Hud, HudOptions } from '../contracts.ts';
import { manageDesk } from '../app/admin-desks.ts';
import { Api } from '../net/api.ts';
import { canShareScreen } from '../media/capture.ts';
import { watchNewDevices } from '../media/devices.ts';
import { explainError } from '../media/errors.ts';
import type { MediaKind, OffReason } from '../media/local-media.ts';
import { createAwayPanel } from './away-panel.ts';
import { createDecorator } from './decorator.ts';
import { createDeskPanel, deskState } from './desk-panel.ts';
import { offerDevices } from './device-offer.ts';
import { createDeviceSelector } from './device-selector.ts';
import { h } from './dom.ts';
import { createEmojiPicker } from './emoji-picker.ts';
import './hud.css';
import { icon, type Icon } from './icons.ts';
import { isAway } from './inside.ts';
import { Notices } from './notices.ts';
import { createPeoplePanel } from './people-panel.ts';
import { rememberEmoji } from './recent-emojis.ts';
import { hasMouse, openShortcuts } from './shortcuts.ts';
import { Status } from './status.ts';
import { listNames, minutes, redraw } from './text.ts';
import { Tiles } from './tiles.ts';
import { WakeLock } from './wake-lock.ts';
import { Waves } from './waves.ts';

const NAMES: Record<MediaKind, string> = {
  microphone: 'microphone',
  camera: 'camera',
  screen: 'screen share',
};
const SHORTCUTS: Record<string, MediaKind> = { m: 'microphone', v: 'camera' };
const REFUSALS: Record<Extract<ToClient, { type: 'refused' }>['reason'], string> = {
  taken: 'Somebody else claimed this desk just before you.',
  'already-own-one': 'You already have a desk. Give that one up first.',
  'not-inside': 'That did not work, because you or the other person just left the desk.',
  'not-yours': 'This desk is not yours, so you cannot do that.',
  'no-room': 'Nothing can stand there, or somebody just put something there.',
  'kept-out': 'You cannot go there now, because you were asked to leave that desk.',
  gone: 'That person is not in the office any more.',
  unavailable: 'They are unavailable now, so they were not disturbed.',
  'just-waved': 'You waved at them a moment ago. Give them some time to answer.',
  'too-many': `You have placed ${MAX_DECORATIONS} objects. Take one away to place another.`,
};
/** Leaving, being removed and turning off arrive separately, but are one piece of news. */
const TOGETHER_MS = 150;
/** How often the minutes that are left are shown again. */
const AWAY_CLOCK_MS = 5000;
const TYPING = 'input, textarea, select, [contenteditable]';

interface News {
  left?: string;
  entered?: string;
  /** The name of the person we went to from the list. */
  arrived?: string;
  removed?: Extract<ToClient, { type: 'removed' }>;
  off: { kind: MediaKind; reason: OffReason }[];
}

type PanelName =
  'microphone' | 'camera' | 'desk' | 'emoji' | 'away' | 'decorate' | 'people' | 'menu';
interface Panel {
  name: PanelName;
  card: HTMLElement;
  opener: HTMLElement;
  destroy(): void;
}

export const createHud: CreateHud = (options) => new Controls(options);

class Controls implements Hud {
  readonly #options: HudOptions;
  readonly #map = parseMap(office);
  readonly #zones = this.#map.zones;
  readonly #element = h('div', { class: 'hud' });
  readonly #notices = new Notices();
  readonly #tiles: Tiles;
  readonly #status: Status;
  readonly #wakeLock = new WakeLock();
  readonly #waves: Waves;
  readonly #newDevices: ReturnType<typeof watchNewDevices>;
  readonly #cleanUp: (() => void)[] = [];

  readonly #media: Record<MediaKind, HTMLButtonElement>;
  readonly #deskButton = h('button', {
    type: 'button',
    class: 'control',
    onClick: () => this.#desk(),
  });
  readonly #openers = {} as Record<PanelName, HTMLButtonElement>;
  readonly #self = h('video', { class: 'hud-self', playsinline: true, autoplay: true });
  #panel: Panel | null = null;
  readonly #pending = new Set<MediaKind>();

  /** What happened in the last moment, to tell in one message. */
  #news: News = { off: [] };
  #newsTimer: ReturnType<typeof setTimeout> | undefined;
  #zone: string | null;
  #closed: Set<string>;
  #away = false;
  /** What becoming unavailable turned off, to say when it ends. */
  #offWhileAway: MediaKind[] = [];
  #awayClock: ReturnType<typeof setInterval> | undefined;

  constructor(options: HudOptions) {
    this.#options = options;
    const { parent, space, media, devices, isAdmin } = options;
    this.#zone = space.zone;
    this.#closed = new Set(space.closedAreas.keys());
    this.#tiles = new Tiles(space, media);
    this.#status = new Status(
      space,
      media,
      this.#zones,
      isAdmin ? (id) => this.#manageDesk(id) : null,
    );
    this.#waves = new Waves({
      space,
      devices,
      notices: this.#notices,
      onGo: (id) => this.#goTo(id),
    });
    this.#self.muted = true;
    this.#self.setAttribute('aria-label', 'You');

    const toggle = (kind: MediaKind) =>
      h('button', {
        type: 'button',
        class: 'control',
        'data-kind': kind,
        onClick: () => void this.#toggle(kind),
      });
    this.#media = {
      microphone: toggle('microphone'),
      camera: toggle('camera'),
      screen: toggle('screen'),
    };
    this.#openers.microphone = this.#opener('microphone', 'Choose microphone and speaker');
    this.#openers.camera = this.#opener('camera', 'Choose camera');
    this.#openers.desk = this.#deskButton;
    this.#openers.emoji = h(
      'button',
      {
        type: 'button',
        class: 'control',
        'data-control': 'emoji',
        'aria-label': 'Show an emoji',
        'aria-expanded': 'false',
        title: 'Show an emoji (E)',
        onClick: () => this.#togglePanel('emoji'),
      },
      icon('emoji'),
      h('span', { class: 'control-label' }, 'Emoji'),
    );
    this.#openers.away = h('button', {
      type: 'button',
      class: 'control wide-only',
      'data-control': 'away',
      'aria-expanded': 'false',
      onClick: () => this.#togglePanel('away'),
    });
    this.#openers.menu = h(
      'button',
      {
        type: 'button',
        class: 'control',
        'aria-expanded': 'false',
        onClick: () => this.#togglePanel('menu'),
      },
      icon('menu'),
      h('span', { class: 'control-label' }, 'Menu'),
    );
    this.#openers.decorate = this.#openers.menu;
    this.#openers.people = h('button', {
      type: 'button',
      class: 'hud-people',
      'aria-expanded': 'false',
      title: 'Who is in the office (P)',
      onClick: () => this.#togglePanel('people'),
    });
    this.#status.element.prepend(this.#openers.people);

    const bar = h(
      'div',
      { class: 'hud-bar', role: 'toolbar', 'aria-label': 'Controls' },
      h('div', { class: 'control-pair' }, this.#media.microphone, this.#openers.microphone),
      h('div', { class: 'control-pair' }, this.#media.camera, this.#openers.camera),
      canShareScreen() && this.#media.screen,
      this.#openers.emoji,
      this.#openers.away,
      this.#deskButton,
      this.#openers.menu,
    );
    this.#element.append(
      this.#tiles.element,
      this.#status.element,
      this.#self,
      this.#notices.element,
      bar,
    );
    parent.append(this.#element);

    this.#newDevices = watchNewDevices((added) => this.#offer(added));
    const keys = (event: KeyboardEvent) => this.#key(event);
    window.addEventListener('keydown', keys);
    this.#tiles.onChange = () => this.#update();
    this.#cleanUp.push(
      () => window.removeEventListener('keydown', keys),
      () => clearInterval(this.#awayClock),
      this.#newDevices.stop,
      media.onLocal.on((kind, on, reason) => this.#localChanged(kind, on, reason)),
      media.onSpeaking.on((ids) => {
        options.onSpeaking(ids);
        this.#update();
      }),
      media.onSwitchFailed.on((kind, error) =>
        this.#notices.show(`Your ${kind} was not changed. ${explainError(kind, error) ?? ''}`, {
          tone: 'problem',
          about: kind,
        }),
      ),
      media.onOtherDevice.on((kind, name) =>
        this.#notices.show(`Your browser uses ${name}, not the ${kind} you chose.`, {
          tone: 'warning',
          about: kind,
        }),
      ),
      media.onSpeakerLost.on((name) =>
        this.#notices.show(`${name} is gone. Sound now comes from your system’s default speaker.`, {
          tone: 'warning',
          about: 'speaker',
        }),
      ),
      space.onPeers.on(({ zone }) => this.#moved(zone)),
      space.onPeople.on(() => {
        this.#syncAway();
        this.#update();
      }),
      // Someone unavailable who walks in or out makes no change in who is connected.
      space.onPositions.on(() => {
        if ([...space.people.values()].some(isAway)) this.#update();
      }),
      space.onUnseated.on((name) =>
        this.#notices.show(
          `This is the desk of ${name}, who took the chair. You stand beside it.`,
          {
            about: 'seat',
          },
        ),
      ),
      space.onDeskAssigned.on((area) =>
        this.#notices.show(
          area === null
            ? 'An administrator released your desk, so you have none now. You can claim a free one.'
            : `An administrator gave you ${this.#zoneName(area)}. It is your desk now.`,
          { about: 'desk' },
        ),
      ),
      space.onWelcome.on(() => (this.#closed = new Set(space.closedAreas.keys()))),
      space.onAreas.on(() => this.#areasChanged()),
      space.onRemoved.on((message) => this.#tell((news) => (news.removed = message))),
      space.onArrived.on((id) => {
        const name = space.people.get(id)?.displayName ?? 'someone';
        this.#tell((news) => (news.arrived = name));
      }),
      space.onRefused.on((reason) =>
        this.#notices.show(REFUSALS[reason], { tone: 'warning', about: 'desk' }),
      ),
      devices.onChoice(() => this.#notices.clear('new-device')),
    );
    this.#sendMedia();
    this.#syncAway();
    this.#update();
    options.onSpeaking(media.speaking);
  }

  destroy(): void {
    for (const undo of this.#cleanUp) undo();
    clearTimeout(this.#newsTimer);
    this.#closePanel();
    this.#self.srcObject = null;
    this.#waves.destroy();
    this.#wakeLock.destroy();
    this.#notices.destroy();
    this.#tiles.destroy();
    this.#element.remove();
  }

  // Controls

  #opener(name: PanelName, label: string): HTMLButtonElement {
    return h(
      'button',
      {
        type: 'button',
        class: 'control-more',
        'aria-label': label,
        'aria-expanded': 'false',
        title: label,
        onClick: () => this.#togglePanel(name),
      },
      icon('up'),
    );
  }

  /** Runs only from a click or key of the person, which is the only way to turn on (FR-33). */
  async #toggle(kind: MediaKind): Promise<void> {
    const { local } = this.#options.media;
    if (this.#pending.has(kind)) return;
    this.#notices.clear(kind);
    if (local.isOn(kind)) {
      // Off is off at once; taking the track out of the call follows by itself.
      local.turnOff(kind).catch(() => {});
      return;
    }
    if (this.#away) return this.#refuseWhileAway(kind);
    this.#pending.add(kind);
    this.#update();
    try {
      await local.turnOn(kind);
    } catch (error) {
      const text = explainError(kind, error);
      if (text) this.#notices.show(text, { tone: 'problem', about: kind });
    } finally {
      this.#pending.delete(kind);
      this.#update();
    }
  }

  #key(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return;
      if (this.#panel) this.#closePanel(true);
      else this.#tiles.enlarge(null);
      return;
    }
    const key = event.key.toLowerCase();
    const kind = SHORTCUTS[key];
    if (
      (!kind && !['b', 'e', 'p', 'x', '?'].includes(key)) ||
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    if (document.querySelector('dialog[open]')) return;
    if (kind) void this.#toggle(kind);
    else if (key === 'b') this.#setAway(this.#away ? 0 : UNAVAILABLE_MINUTES[0]);
    else if (key === 'x') this.#dance();
    else if (key === 'p') this.#togglePanel('people');
    else if (key === '?') openShortcuts();
    else {
      // The search field gets the focus and must not get this letter.
      event.preventDefault();
      this.#togglePanel('emoji');
    }
  }

  #dance(): void {
    const { space } = this.#options;
    const { self } = space;
    if (!self) return;
    if (!self.dancing && seatAt(this.#map, self)) {
      this.#notices.show('Stand up first, then you can dance.', { about: 'seat' });
      return;
    }
    space.dance(!self.dancing);
  }

  // Unavailable

  #setAway(minutes: number): void {
    this.#options.space.setUnavailable(minutes);
  }

  #refuseWhileAway(kind: MediaKind): void {
    this.#notices.show(`You are unavailable, so your ${NAMES[kind]} stays off.`, {
      tone: 'warning',
      about: 'away',
      action: { label: 'Be available again', onSelect: () => this.#setAway(0) },
    });
  }

  /** Follows what the server says about us (FR-49, FR-51). */
  #syncAway(): void {
    const { space, media } = this.#options;
    // While the connection is lost we know nothing new.
    if (!space.self) return;
    const away = isAway(space.self);
    if (away === this.#away) return;
    this.#away = away;
    clearInterval(this.#awayClock);
    this.#notices.clear('away');
    if (this.#panel?.name === 'away') this.#closePanel(true);
    if (away) {
      this.#awayClock = setInterval(() => this.#update(), AWAY_CLOCK_MS);
      const on = (['microphone', 'camera', 'screen'] as const).filter((kind) =>
        media.local.isOn(kind),
      );
      this.#offWhileAway = on;
      for (const kind of on) media.local.turnOff(kind).catch(() => {});
      return;
    }
    const names = this.#offWhileAway.map((kind) => NAMES[kind]);
    this.#notices.show(
      names.length === 0
        ? 'You are available again.'
        : `You are available again. Your ${listNames(names)} ${names.length === 1 ? 'is' : 'are'} still off.`,
      { tone: 'good', about: 'away' },
    );
  }

  #localChanged(kind: MediaKind, on: boolean, reason: OffReason | null): void {
    // It was still starting when we became unavailable.
    if (on && this.#away) {
      this.#options.media.local.turnOff(kind).catch(() => {});
      return;
    }
    this.#sendMedia();
    if (kind === 'camera') {
      const track = this.#options.media.local.track('camera');
      this.#self.srcObject = track ? new MediaStream([track]) : null;
    }
    // Permission has just been given, so devices have names from now on.
    if (on) this.#newDevices.look();
    if (reason && reason !== 'user') this.#tell((news) => news.off.push({ kind, reason }));
    this.#update();
  }

  #sendMedia(): void {
    const { local } = this.#options.media;
    this.#options.space.setMedia({
      microphone: local.isOn('microphone'),
      camera: local.isOn('camera'),
      screen: local.isOn('screen'),
    });
  }

  #update(): void {
    const { space, media } = this.#options;
    this.#drawToggle('microphone', 'Mic', 'M');
    this.#drawToggle('camera', 'Cam', 'V');
    this.#drawToggle('screen', 'Share');
    this.#self.hidden = !media.local.isOn('camera');

    const desk = deskState(space, this.#zones);
    this.#deskButton.classList.toggle('primary', desk.kind === 'claim');
    const label = desk.kind === 'panel' ? desk.label : 'Claim';
    const title = desk.kind === 'claim' ? `Claim ${desk.zone.name}` : label;
    this.#deskButton.setAttribute('aria-label', title);
    this.#deskButton.title = title;
    redraw(this.#deskButton, label, () => [
      icon('desk'),
      h('span', { class: 'control-label' }, label),
    ]);
    if (desk.kind === 'panel') {
      this.#deskButton.setAttribute('aria-expanded', String(this.#panel?.name === 'desk'));
    } else {
      this.#deskButton.removeAttribute('aria-expanded');
      if (this.#panel?.name === 'desk') this.#closePanel();
    }

    const { self } = space;
    const left = this.#away
      ? `${Math.max(1, Math.ceil(((self?.unavailableUntil ?? 0) - performance.now()) / 60_000))} min`
      : null;
    this.#openers.away.classList.toggle('is-away', this.#away);
    redraw(this.#openers.away, left, () => {
      const text = left ? `Unavailable for ${left}` : 'Be unavailable';
      this.#openers.away.setAttribute('aria-label', text);
      this.#openers.away.title = `${text} (B)`;
      return [icon('away'), h('span', { class: 'control-label' }, left ?? 'Busy')];
    });

    const count = space.people.size;
    redraw(this.#openers.people, count, () => {
      this.#openers.people.setAttribute('aria-label', `People in the office: ${count}`);
      return [icon('people'), h('span', {}, String(count))];
    });
    this.#status.update(this.#tiles.shown);
    this.#wakeLock.set(space.peers.length > 0);
  }

  #drawToggle(kind: MediaKind, short: string, key?: string): void {
    const button = this.#media[kind];
    const on = this.#options.media.local.isOn(kind);
    const pending = this.#pending.has(kind) && !on;
    const name = kind === 'screen' ? 'Share your screen' : `${on ? 'Turn off' : 'Turn on'} ${kind}`;
    const action = kind === 'screen' && on ? 'Stop sharing' : name;
    const symbol: Icon =
      kind === 'screen' ? (on ? 'screen-stop' : 'screen') : on ? kind : `${kind}-off`;
    redraw(button, [on, pending], () => {
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-busy', String(pending));
      button.setAttribute('aria-label', kind === 'screen' ? 'Share screen' : NAMES[kind]);
      button.title = key ? `${action} (${key})` : action;
      const state = pending ? 'Allow…' : `${short} ${on ? 'on' : 'off'}`;
      const label = kind === 'screen' && !pending ? (on ? 'Sharing' : 'Share') : state;
      return [icon(symbol), h('span', { class: 'control-label' }, label)];
    });
  }

  // Panels

  #togglePanel(name: PanelName): void {
    if (this.#panel?.name === name) this.#closePanel(true);
    else this.#openPanel(name);
  }

  #openPanel(name: PanelName): void {
    this.#closePanel();
    const { space, devices, isAdmin, menu } = this.#options;
    let title: string;
    let content: { element: HTMLElement; destroy(): void };
    let focus: (() => void) | undefined;
    if (name === 'desk') {
      title = 'Desk';
      content = createDeskPanel({
        space,
        zones: this.#zones,
        isAdmin,
        onManage: (id) => this.#manageDesk(id),
        onWalk: (zone) => {
          this.#closePanel(true);
          const place = placeInZone(this.#map, zone);
          if (place) this.#options.walkTo(place);
        },
      });
    } else if (name === 'emoji') {
      title = 'Show an emoji';
      const picker = createEmojiPicker((emoji) => {
        rememberEmoji(emoji);
        space.showEmoji(emoji);
        this.#closePanel(true);
      });
      focus = () => picker.focus();
      content = { element: picker.element, destroy: () => {} };
    } else if (name === 'away') {
      title = 'Unavailable';
      const element = createAwayPanel({
        away: this.#away,
        onChoose: (minutes) => {
          this.#setAway(minutes);
          this.#closePanel(true);
        },
      });
      content = { element, destroy: () => {} };
    } else if (name === 'decorate') {
      title = 'Decorate';
      // It would cover the map where people click now, and the menu has it too.
      this.#notices.clear('notifications');
      const { decorate } = this.#options;
      const decorator = createDecorator({ space, map: this.#map, isAdmin, decorate });
      focus = () => decorator.shown();
      content = decorator;
    } else if (name === 'people') {
      title = 'People in the office';
      content = createPeoplePanel({
        space,
        map: this.#map,
        onGo: (id) => this.#goTo(id),
        onWave: (id) => space.wave(id),
      });
    } else if (name === 'menu') {
      title = 'Menu';
      const own: HudOptions['menu'] = [
        { label: space.self?.dancing ? 'Stop dancing' : 'Dance', onSelect: () => this.#dance() },
        { label: 'Be unavailable…', onSelect: () => this.#openPanel('away') },
        { label: 'Decorate…', onSelect: () => this.#openPanel('decorate') },
        ...(Waves.canAsk
          ? [{ label: 'Allow notifications', onSelect: () => this.#waves.ask() }]
          : []),
      ];
      const keys = hasMouse()
        ? [{ label: 'Keyboard shortcuts (?)', onSelect: () => openShortcuts() }]
        : [];
      content = {
        element: h(
          'div',
          { class: 'menu' },
          ...[...own, ...keys, ...menu].map((item) =>
            h(
              'button',
              {
                type: 'button',
                class: 'button quiet',
                onClick: () => {
                  this.#closePanel(true);
                  item.onSelect();
                },
              },
              item.label,
            ),
          ),
        ),
        destroy: () => {},
      };
    } else {
      title = name === 'microphone' ? 'Microphone and speaker' : 'Camera';
      content = createDeviceSelector({
        devices,
        kinds: name === 'microphone' ? ['audioinput', 'audiooutput'] : ['videoinput'],
      });
    }
    const heading = h('h2', { tabindex: -1 }, title);
    const card = h(
      'div',
      {
        class: `card hud-panel ${name === 'decorate' ? 'is-tray' : ''}`,
        role: 'dialog',
        'aria-label': title,
      },
      h(
        'header',
        {},
        heading,
        h(
          'button',
          {
            type: 'button',
            class: 'icon-button quiet',
            'aria-label': 'Close',
            onClick: () => this.#closePanel(true),
          },
          icon('close'),
        ),
      ),
      content.element,
    );
    // On a narrow screen the way to be unavailable is in the menu.
    const hidden = getComputedStyle(this.#openers[name]).display === 'none';
    const opener = hidden ? this.#openers.menu : this.#openers[name];
    opener.setAttribute('aria-expanded', 'true');
    this.#panel = { name, card, opener, destroy: () => content.destroy() };
    this.#element.append(card);
    this.#element.classList.add('has-panel');
    heading.focus();
    focus?.();
  }

  #closePanel(returnFocus = false): void {
    const panel = this.#panel;
    if (!panel) return;
    this.#panel = null;
    panel.destroy();
    panel.card.remove();
    this.#element.classList.remove('has-panel');
    panel.opener.setAttribute('aria-expanded', 'false');
    if (returnFocus) panel.opener.focus();
  }

  /** For administrators (FR-96). */
  #manageDesk(id: string): void {
    void manageDesk({ api: new Api(), desk: id });
  }

  /**
   * Whoever we go to must not hear or see us before we know where we are, so everything turns off
   * first, as it does on leaving a desk or room (FR-122).
   */
  #goTo(id: string): void {
    const { space, media } = this.#options;
    this.#closePanel(true);
    media.local.stopAll('left-zone').catch(() => {});
    space.goTo(id);
  }

  #desk(): void {
    const desk = deskState(this.#options.space, this.#zones);
    if (desk.kind === 'claim') this.#options.space.claim(desk.zone.id);
    else this.#togglePanel('desk');
  }

  // News

  #offer(added: MediaDeviceInfo[]): void {
    // The open list makes the same offer itself.
    if (this.#panel?.name === 'microphone' || this.#panel?.name === 'camera') return;
    const offer = offerDevices(this.#options.devices, added);
    if (!offer) return;
    this.#notices.show(offer.text, {
      about: 'new-device',
      action: { label: 'Use it', onSelect: offer.use },
    });
  }

  #zoneName(id: string): string {
    return this.#zones.get(id)?.name ?? 'the private area';
  }

  #moved(zone: string | null): void {
    const left = this.#zone;
    this.#zone = zone;
    if (left !== zone) {
      this.#tell((news) => {
        if (left !== null) news.left = left;
        news.entered = zone ?? undefined;
      });
    }
    this.#update();
  }

  #areasChanged(): void {
    const { space } = this.#options;
    for (const id of this.#closed) {
      if (!space.closedAreas.has(id)) {
        this.#notices.show(`You can enter ${this.#zoneName(id)} again.`, {
          tone: 'good',
          about: 'removed',
        });
      }
    }
    this.#closed = new Set(space.closedAreas.keys());
    this.#update();
  }

  #tell(add: (news: News) => void): void {
    add(this.#news);
    clearTimeout(this.#newsTimer);
    this.#newsTimer = setTimeout(() => this.#report(), TOGETHER_MS);
  }

  #report(): void {
    const { left, entered, arrived, removed, off } = this.#news;
    this.#news = { off: [] };
    const kinds = (reason: OffReason) =>
      off.filter((item) => item.reason === reason).map((item) => NAMES[item.kind]);
    const areOff = (names: string[]) =>
      `${listNames(names)} ${names.length === 1 ? 'is' : 'are'} off`;

    const closed = kinds('left-zone');
    if (removed) {
      this.#notices.clear('zone');
      this.#notices.show(
        `${removed.ownerName} asked you to leave ${this.#zoneName(removed.area)}. You can come back in ${minutes(removed.remainingMs)}, or sooner if ${removed.ownerName} lets you in.${closed.length > 0 ? ` Your ${areOff(closed)}.` : ''}`,
        { tone: 'warning', about: 'removed' },
      );
    } else if (arrived !== undefined) {
      const inside =
        this.#zone === null
          ? ''
          : ` in ${this.#zoneName(this.#zone)}. Only the people inside can see and hear you`;
      const silent =
        closed.length > 0 ? ` Your ${areOff(closed)}. Turn on again what you need.` : '';
      this.#notices.show(`You are with ${arrived}${inside}.${silent}`, { about: 'zone' });
    } else if (left !== undefined && closed.length > 0) {
      this.#notices.show(
        `You left ${this.#zoneName(left)}, so your ${areOff(closed)}. Turn on again what you need.`,
        { tone: 'warning', about: 'zone' },
      );
    } else if (entered !== undefined) {
      this.#notices.show(
        `You entered ${this.#zoneName(entered)}. It is private: only the people inside can see and hear you.`,
        { about: 'zone' },
      );
    } else if (left !== undefined) {
      this.#notices.show(`You left ${this.#zoneName(left)}.`, { about: 'zone' });
    } else if (closed.length > 0) {
      this.#notices.show(`Your ${areOff(closed)}. Turn on again what you need.`, {
        tone: 'warning',
        about: 'zone',
      });
    }

    const reasons: [OffReason, string][] = [
      ['device-lost', 'because the device was unplugged or taken away'],
      ['interrupted', 'because your device stopped it, for example for a phone call'],
      ['connection-lost', 'because the connection was lost'],
      ['switch-failed', 'because the other device did not work'],
    ];
    for (const [reason, why] of reasons) {
      const names = kinds(reason);
      if (names.length === 0) continue;
      this.#notices.show(`Your ${areOff(names)}, ${why}.`, { tone: 'warning', about: names[0]! });
    }
  }
}
