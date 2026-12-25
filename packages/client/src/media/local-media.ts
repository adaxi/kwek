/** What a person can send. */
export type MediaKind = 'microphone' | 'camera' | 'screen';

export type OffReason =
  | 'user'
  | 'left-zone'
  | 'device-lost'
  /** The phone or browser stopped it, for example for a phone call (FR-37). */
  | 'interrupted'
  | 'connection-lost'
  /** Another device was chosen, and neither it nor the old one works. */
  | 'switch-failed';

/** A device that delivers nothing for this long was taken away from us (FR-37). */
export const INTERRUPTED_AFTER_MS = 2000;

/** Puts one captured track into the call and takes it out again. */
export interface Publisher {
  publish(kind: MediaKind, track: MediaStreamTrack): Promise<void>;
  unpublish(kind: MediaKind, track: MediaStreamTrack): Promise<void>;
  /** Sends another track in place of a published one, without interrupting anything else. */
  replace(kind: MediaKind, from: MediaStreamTrack, to: MediaStreamTrack): Promise<void>;
}

export type Capture = (kind: MediaKind) => Promise<MediaStreamTrack>;

interface Active {
  track: MediaStreamTrack;
  published: Promise<void>;
  /** The newest device change; an older one that is still waiting for its device gives up. */
  change?: symbol;
}

/**
 * The person's own microphone, camera and screen share.
 *
 * Off means released: the device is closed and nothing stays in the call. Only `turnOn` starts
 * something, and only a click may call it (FR-33).
 */
export class LocalMedia {
  readonly #publisher: Publisher;
  readonly #capture: Capture;
  readonly #active = new Map<MediaKind, Active>();
  readonly #pending = new Set<MediaKind>();
  /** Goes up on every forced stop, so a permission prompt answered too late starts nothing. */
  #generation = 0;

  onChange: (kind: MediaKind, on: boolean, reason: OffReason | null) => void = () => {};

  constructor(publisher: Publisher, capture: Capture) {
    this.#publisher = publisher;
    this.#capture = capture;
  }

  /** What is being sent, for a picture of ourselves. */
  track(kind: MediaKind): MediaStreamTrack | undefined {
    return this.#active.get(kind)?.track;
  }

  isOn(kind: MediaKind): boolean {
    return this.#active.has(kind);
  }

  async turnOn(kind: MediaKind): Promise<void> {
    if (this.#active.has(kind) || this.#pending.has(kind)) return;
    this.#pending.add(kind);
    const generation = this.#generation;
    let track: MediaStreamTrack;
    try {
      track = await this.#capture(kind);
    } finally {
      this.#pending.delete(kind);
    }
    if (generation !== this.#generation) {
      track.stop();
      return;
    }
    const active: Active = { track, published: this.#publisher.publish(kind, track) };
    this.#active.set(kind, active);
    this.#watch(kind, track);
    this.onChange(kind, true, null);
    try {
      await active.published;
    } catch (error) {
      if (this.#active.get(kind) !== active) return; // Turned off before it got into the call.
      this.#active.delete(kind);
      active.track.stop();
      this.onChange(kind, false, null);
      throw error;
    }
  }

  /**
   * Captures again, from the device that is chosen now, and sends that instead (FR-38). Does nothing
   * when the kind is off. When it throws, the old device is still on, unless `onChange` said so.
   */
  async switchDevice(kind: MediaKind): Promise<void> {
    const active = this.#active.get(kind);
    if (!active) return;
    const change = Symbol();
    active.change = change;
    const outdated = () => this.#active.get(kind) !== active || active.change !== change;
    let next: MediaStreamTrack;
    try {
      next = await this.#capture(kind);
    } catch (error) {
      if (outdated()) return;
      // Many phones open only one camera at a time, so close the old one and try once more.
      if (!(error instanceof DOMException) || error.name !== 'NotReadableError') {
        active.change = undefined;
        if (active.track.readyState === 'ended') void this.#turnOff(kind, 'device-lost');
        throw error;
      }
      active.track.stop();
      try {
        next = await this.#capture(kind);
      } catch {
        if (!outdated()) void this.#turnOff(kind, 'switch-failed');
        return;
      }
    }
    if (outdated()) {
      next.stop();
      return;
    }
    const previous = active.track;
    active.change = undefined;
    active.track = next;
    // Closed before the exchange, so that turning off never has to wait for two devices.
    previous.stop();
    this.#watch(kind, next);
    active.published = active.published.then(() => this.#publisher.replace(kind, previous, next));
    this.onChange(kind, true, null);
    try {
      await active.published;
    } catch {
      if (this.#active.get(kind) === active) void this.#turnOff(kind, 'switch-failed');
    }
  }

  turnOff(kind: MediaKind, reason: OffReason = 'user'): Promise<void> {
    return this.#turnOff(kind, reason);
  }

  /**
   * Stops everything (FR-34). Devices are closed before this returns; the promise settles when the
   * tracks have also left the call.
   */
  async stopAll(reason: OffReason): Promise<void> {
    this.#generation++;
    await Promise.all([...this.#active.keys()].map((kind) => this.#turnOff(kind, reason)));
  }

  /** Turns off when the device is taken away. It never starts again by itself (FR-33). */
  #watch(kind: MediaKind, track: MediaStreamTrack): void {
    const isCurrent = () => this.#active.get(kind)?.track === track;
    const lost = (reason: OffReason) => {
      if (isCurrent()) void this.#turnOff(kind, reason);
    };
    // Fires when the device disappears or the browser ends the share, not when we call stop().
    track.addEventListener('ended', () => {
      // While changing device, the system may close the old one before the new one has opened.
      if (isCurrent() && this.#active.get(kind)?.change) return;
      lost(kind === 'screen' ? 'user' : 'device-lost');
    });
    if (kind === 'screen') return; // A shared window that is minimised also counts as muted.
    let mutedAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const muted = () => {
      mutedAt = Date.now();
      timer = setTimeout(() => lost('interrupted'), INTERRUPTED_AFTER_MS);
    };
    track.addEventListener('mute', muted);
    track.addEventListener('unmute', () => {
      clearTimeout(timer);
      // Timers stand still while a phone keeps the page in the background.
      if (mutedAt && Date.now() - mutedAt >= INTERRUPTED_AFTER_MS) lost('interrupted');
      mutedAt = 0;
    });
    if (track.muted) muted();
  }

  async #turnOff(kind: MediaKind, reason: OffReason): Promise<void> {
    const active = this.#active.get(kind);
    if (!active) return;
    this.#active.delete(kind);
    active.track.stop();
    this.onChange(kind, false, reason);
    try {
      await active.published;
    } catch {
      return; // It never got into the call.
    }
    await this.#publisher.unpublish(kind, active.track);
  }
}
