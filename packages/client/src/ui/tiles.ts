import { MAX_CAMERAS } from '@kwek/shared';
import { Track, type RemoteTrack } from 'livekit-client';
import type { MediaSession, Received } from '../media/media-session.ts';
import type { Space } from '../net/space.ts';
import { h } from './dom.ts';
import { icon } from './icons.ts';
import { redraw } from './text.ts';
import { chooseTiles } from './tile-order.ts';

interface Tile {
  element: HTMLElement;
  caption: HTMLElement;
  /** Holds the button of a share. */
  action: HTMLElement;
  video: HTMLMediaElement;
}

/**
 * Pictures and sound of connected people. A picture exists only while it is shown, so LiveKit
 * pauses everything else (P-8). Sound always plays.
 */
export class Tiles {
  readonly element = h('div', { class: 'hud-tiles', role: 'group', 'aria-label': 'Videos' });
  readonly #sound = h('div', { hidden: true });
  readonly #space: Space;
  readonly #media: MediaSession;
  readonly #lastSpoke = new Map<string, number>();
  readonly #sounds = new Map<RemoteTrack, HTMLMediaElement>();
  readonly #tiles = new Map<RemoteTrack, Tile>();
  readonly #cleanUp: (() => void)[];
  #order: string[] = [];
  #enlarged: RemoteTrack | null = null;
  /** The set of people with a picture changed. */
  onChange: () => void = () => {};

  constructor(space: Space, media: MediaSession) {
    this.#space = space;
    this.#media = media;
    this.element.append(this.#sound);
    for (const received of media.received.values()) this.#play(received);
    this.#cleanUp = [
      media.onTrack.on((received) => {
        this.#play(received);
        this.update();
      }),
      media.onTrackGone.on(({ track }) => {
        this.#remove(track);
        this.update();
      }),
      media.onSpeaking.on((ids) => {
        for (const id of ids) this.#lastSpoke.set(id, Date.now());
        this.update();
      }),
      media.onCameras.on(() => this.update()),
      space.onPeople.on(() => this.update()),
    ];
    this.update();
  }

  /** Whose camera is on the screen now. */
  get shown(): ReadonlySet<string> {
    return new Set(this.#order);
  }

  /** Fills the page with a share, or with null puts it back (FR-19). */
  enlarge(track: RemoteTrack | null): void {
    const previous = this.#enlarged;
    if (previous === track) return;
    this.#enlarged = track;
    this.update();
    const tile = this.#tiles.get((track ?? previous)!);
    tile?.element.querySelector('button')?.focus();
  }

  update(): void {
    const cameras = new Map<string, RemoteTrack>();
    const shares: Received[] = [];
    for (const received of this.#media.received.values()) {
      if (received.track.source === Track.Source.Camera) {
        cameras.set(received.from, received.track);
      } else if (received.track.source === Track.Source.ScreenShare) {
        shares.push(received);
      }
    }

    const before = this.#order.join();
    this.#order = chooseTiles(this.#order, this.#media.cameras, this.#lastSpoke, MAX_CAMERAS);
    if (this.#order.join() !== before) this.#media.receiveCameras(this.#order);
    for (const [track, tile] of this.#tiles) {
      const received = this.#media.received.get(track);
      const isShare = track.source === Track.Source.ScreenShare;
      if (!received || (!isShare && !this.#order.includes(received.from))) {
        this.#drop(track, tile);
      }
    }
    for (const received of shares) this.#drawShare(received);
    this.#order.forEach((id, index) => {
      const track = cameras.get(id);
      if (track) this.#drawCamera(id, track, index);
    });

    this.element.classList.toggle('has-enlarged', this.#enlarged !== null);
    this.element.classList.toggle('has-share', shares.length > 0);
    this.element.classList.toggle('is-many', this.#order.length > 4);
    this.element.classList.toggle('is-empty', this.#tiles.size === 0);
    if (this.#order.join() !== before) this.onChange();
  }

  destroy(): void {
    for (const stop of this.#cleanUp) stop();
    for (const track of [...this.#tiles.keys(), ...this.#sounds.keys()]) this.#remove(track);
    this.element.remove();
  }

  #name(id: string): string {
    return this.#space.people.get(id)?.displayName ?? 'Someone';
  }

  #play({ track }: Received): void {
    if (track.kind !== Track.Kind.Audio) return;
    const element = track.attach();
    this.#sounds.set(track, element);
    this.#sound.append(element);
  }

  #remove(track: RemoteTrack): void {
    if (track === this.#enlarged) this.#enlarged = null;
    track.detach();
    // LiveKit may have detached it already, so it cannot say which element this was.
    this.#sounds.get(track)?.remove();
    this.#sounds.delete(track);
    this.#tiles.get(track)?.element.remove();
    this.#tiles.delete(track);
  }

  #drop(track: RemoteTrack, tile: Tile): void {
    track.detach(tile.video);
    tile.element.remove();
    this.#tiles.delete(track);
  }

  #tile(track: RemoteTrack, className: string): Tile {
    let tile = this.#tiles.get(track);
    if (!tile) {
      const video = track.attach();
      const caption = h('figcaption');
      const action = h('div');
      const element = h('figure', { class: `tile ${className}` }, video, caption, action);
      tile = { video, caption, action, element };
      this.#tiles.set(track, tile);
      this.element.append(tile.element);
    }
    return tile;
  }

  #drawCamera(id: string, track: RemoteTrack, index: number): void {
    const { element, caption } = this.#tile(track, 'tile-camera');
    const speaking = this.#media.speaking.has(id);
    const microphone = this.#space.people.get(id)?.media.microphone ?? false;
    // Moving an element would interrupt its video, so only its order changes.
    element.style.order = String(index + 1);
    element.classList.toggle('is-speaking', speaking);
    redraw(caption, [this.#name(id), microphone], () => [
      icon(microphone ? 'microphone' : 'microphone-off'),
      h('span', { class: 'tile-name' }, this.#name(id)),
      h('span', { class: 'visually-hidden' }, microphone ? 'microphone on' : 'microphone off'),
    ]);
  }

  #drawShare({ track, from }: Received): void {
    const { element, caption, action } = this.#tile(track, 'tile-share');
    const large = this.#enlarged === track;
    const title = `${this.#name(from)}’s screen`;
    element.classList.toggle('is-enlarged', large);
    redraw(caption, title, () => [icon('screen'), h('span', { class: 'tile-name' }, title)]);
    redraw(action, [title, large], () => [
      h(
        'button',
        {
          type: 'button',
          class: large ? 'button tile-close' : 'tile-enlarge',
          'aria-label': large ? 'Close the large view' : `Enlarge ${title}`,
          title: large ? 'Close (Esc)' : 'Enlarge',
          'data-focus': 'enlarge',
          onClick: () => this.enlarge(large ? null : track),
        },
        icon(large ? 'close' : 'enlarge'),
        large && 'Close',
      ),
    ]);
  }
}
