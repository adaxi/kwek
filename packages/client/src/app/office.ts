import type { DevicePreferences, Game, HudOptions, StartWith } from '../contracts.ts';
import { explainError } from '../media/errors.ts';
import { MediaSession } from '../media/media-session.ts';
import { Space, type SpaceStatus } from '../net/space.ts';
import { h } from '../ui/dom.ts';
import { isAway } from '../ui/inside.ts';
import { entered, holdTab, viewFor } from './state.ts';

/** Waits before asking the server for another way into the call. The last one repeats. */
const MEDIA_RETRY_MS = [3000, 10_000, 30_000];

export interface OfficeOptions {
  devices: DevicePreferences;
  isAdmin: boolean;
  menu: HudOptions['menu'];
  /** Shows the page that belongs to this status, or `element` while inside. */
  onStatus(status: SpaceStatus): void;
}

/**
 * Being in the office: the connection, the call, the map and the controls. Whenever this instance
 * is not inside, nothing but the connection exists: no map, no call and no open device (P-11).
 */
export class Office {
  readonly space = new Space();
  readonly #options: OfficeOptions;
  #visit: Visit | null = null;

  constructor(options: OfficeOptions) {
    this.#options = options;
    this.space.onStatus.on((status) => {
      if (viewFor(status) !== 'office' && status.kind !== 'connecting') this.#endVisit();
      if (status.kind === 'inside') this.#prepare();
      options.onStatus(status);
    });
    this.space.onWelcome.on(({ livekit }) => this.#prepare().welcome(livekit));
  }

  get element(): HTMLElement {
    return this.#prepare().element;
  }

  /** Call it from the click that enters, because browsers play sound only after one. */
  allowSound(): void {
    this.#prepare().startAudio();
  }

  enter(start: StartWith = new Set()): void {
    this.#prepare().start = start;
    this.space.open();
    this.#options.onStatus(this.space.status);
  }

  /** The click on *Use Kwek here* (FR-43). Microphone and camera stay off. */
  takeOver(): void {
    this.allowSound();
    this.space.takeover();
  }

  retry(): void {
    this.space.close();
    this.space.open();
  }

  destroy(): void {
    this.space.close();
    this.#endVisit();
  }

  #prepare(): Visit {
    this.#visit ??= new Visit(this.space, this.#options);
    return this.#visit;
  }

  #endVisit(): void {
    this.#visit?.destroy();
    this.#visit = null;
  }
}

type NoticeKey = 'connection' | 'media' | 'sound' | 'game' | 'microphone' | 'camera';

/** From entering until leaving, being replaced or being signed out. */
class Visit {
  readonly element: HTMLElement;
  /** What to turn on after the first welcome (FR-3). */
  start: StartWith = new Set();
  readonly #space: Space;
  readonly #options: OfficeOptions;
  readonly #media: MediaSession;
  readonly #map = h('div', { class: 'office-map' });
  readonly #hud = h('div', { class: 'office-hud' });
  readonly #noticeList = h('div', { class: 'office-notices', role: 'status' });
  readonly #notices = new Map<NoticeKey, HTMLElement>();
  readonly #cleanUp: (() => void)[] = [];
  #loading = false;
  #ended = false;
  #mediaDown = false;
  #mediaAttempt = 0;
  #mediaRetry: ReturnType<typeof setTimeout> | undefined;

  constructor(space: Space, options: OfficeOptions) {
    this.#space = space;
    this.#options = options;
    this.#media = new MediaSession({ devices: options.devices });
    this.element = h('main', { class: 'office' }, this.#map, this.#hud, this.#noticeList);
    this.#cleanUp.push(
      space.onPeers.on((peers) => void this.#media.setPeers(peers)),
      space.onStatus.on(() => this.#showConnection()),
      this.#media.onConnection.on((state) => this.#mediaChanged(state)),
      this.#media.onPlayback.on(() => this.#showSoundButton()),
    );
  }

  startAudio(): void {
    this.#media.startAudio().catch(() => {}); // Then `canPlay` stays false and the button shows.
  }

  welcome(livekit: { url: string | null; token: string }): void {
    entered.set(true);
    const sameHost = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
    void this.#media.connect(livekit.url ?? sameHost, livekit.token);
    if (this.#loading) return;
    this.#loading = true;
    this.#cleanUp.push(holdTab());
    void this.#load();
    for (const kind of this.start) void this.#turnOn(kind);
  }

  destroy(): void {
    this.#ended = true;
    clearTimeout(this.#mediaRetry);
    // The devices first, whatever happens to the rest.
    this.#media.close().catch(() => {});
    for (const undo of this.#cleanUp.splice(0).reverse()) undo();
    this.element.remove();
  }

  async #load(): Promise<void> {
    const { devices, isAdmin, menu } = this.#options;
    const space = this.#space;
    try {
      const [{ createGame }, { createHud }] = await Promise.all([
        import('../game/game.ts'),
        import('../ui/hud.ts'),
      ]);
      if (this.#ended) return;
      let setSpeaking: Game['setSpeaking'] = () => {};
      let walkTo: Game['walkTo'] = () => {};
      let decorate: Game['decorate'] = () => {};
      const hud = createHud({
        parent: this.#hud,
        space,
        media: this.#media,
        devices,
        isAdmin,
        onSpeaking: (ids) => setSpeaking(ids),
        walkTo: (place) => walkTo(place),
        decorate: (...state) => decorate(...state),
        menu,
      });
      this.#cleanUp.push(() => hud.destroy());
      const game = await createGame({ parent: this.#map, space });
      if (this.#ended) {
        game.destroy();
        return;
      }
      this.#cleanUp.push(() => game.destroy());
      setSpeaking = (ids) => game.setSpeaking(ids);
      walkTo = (place) => game.walkTo(place);
      decorate = (...state) => game.decorate(...state);
    } catch (error) {
      if (this.#ended) return;
      console.error('Loading the office failed:', error);
      this.#notice('game', 'The office did not load completely.', 'problem', {
        text: 'Reload',
        onClick: () => location.reload(),
      });
    }
  }

  async #turnOn(kind: 'microphone' | 'camera'): Promise<void> {
    // Being unavailable survives a reload, and nothing turns on until it ends (FR-49).
    if (isAway(this.#space.self)) return;
    try {
      await this.#media.local.turnOn(kind);
    } catch (error) {
      const text = explainError(kind, error);
      if (this.#ended || !text) return;
      this.#notice(kind, text, 'warning', {
        text: 'OK',
        onClick: () => this.#notice(kind, null),
      });
    }
  }

  #mediaChanged(state: MediaSession['connection']): void {
    clearTimeout(this.#mediaRetry);
    this.#mediaDown = state !== 'connected';
    this.#showConnection();
    this.#showSoundButton();
    if (state === 'connected') this.#mediaAttempt = 0;
    if (state !== 'disconnected') return;
    // It gave up, perhaps because its token is too old. Entering again gives a new one.
    const delay = MEDIA_RETRY_MS[Math.min(this.#mediaAttempt++, MEDIA_RETRY_MS.length - 1)];
    this.#mediaRetry = setTimeout(() => {
      // While the connection to the office is also gone, that one brings the new token.
      if (this.#space.status.kind !== 'inside') return;
      this.#space.close();
      this.#space.open();
    }, delay);
  }

  /** One message at a time: a lost network usually takes both connections. */
  #showConnection(): void {
    const away = this.#space.status.kind === 'reconnecting';
    this.#notice('connection', away ? 'Connection lost. Bringing you back…' : null, 'warning');
    this.#notice(
      'media',
      this.#mediaDown && !away
        ? 'Sound and video are not connected. You can still walk around while Kwek tries again.'
        : null,
      'warning',
    );
  }

  #showSoundButton(): void {
    const blocked = this.#media.connection === 'connected' && !this.#media.canPlay;
    this.#notice('sound', blocked ? 'Your browser has paused the sound.' : null, '', {
      text: 'Turn on sound',
      onClick: () => this.startAudio(),
    });
  }

  /** Shows, replaces or (with null) removes one of the notices above the map. */
  #notice(
    key: NoticeKey,
    text: string | null,
    tone = '',
    action?: { text: string; onClick: () => void },
  ): void {
    const old = this.#notices.get(key);
    if (text === null) {
      old?.remove();
      this.#notices.delete(key);
      return;
    }
    if (old?.firstChild?.textContent === text) return; // Do not announce it again.
    const notice = h(
      'div',
      { class: `notice ${tone}` },
      h('span', {}, text),
      action &&
        h('button', { type: 'button', class: 'button', onClick: action.onClick }, action.text),
    );
    if (old) old.replaceWith(notice);
    else this.#noticeList.append(notice);
    this.#notices.set(key, notice);
  }
}
