import type { PeersMessage } from '@kwek/shared';

export type PeersUpdate = Pick<PeersMessage, 'peers' | 'zone'>;

export interface AudienceActions {
  /** Lets exactly these people receive our tracks; LiveKit refuses everyone else. */
  allow(ids: string[]): void;
  /** Receives exactly these people's tracks. */
  receive(ids: string[]): void;
  /** Closes our devices before returning; settles when the tracks have left the call. */
  stopMedia(): Promise<void>;
}

/** New people wait at most this long for old tracks to leave the call. Devices are closed by then. */
export const UNPUBLISH_TIMEOUT_MS = 500;

/**
 * Applies the server's peer sets in the only safe order: people who left lose access first, then our
 * media stops if we left a private zone, and only then do new people get access (P-7).
 */
export class Audience {
  readonly #actions: AudienceActions;
  #current: PeersUpdate = { peers: [], zone: null };
  #allowed: string[] = [];
  /** Settles when the media of every zone we left is out of the call. */
  #quiet: Promise<void> = Promise.resolve();

  constructor(actions: AudienceActions) {
    this.#actions = actions;
  }

  get peers(): readonly string[] {
    return this.#current.peers;
  }

  async update(next: PeersUpdate): Promise<void> {
    const previous = this.#current;
    this.#current = next;

    this.#allow(this.#allowed.filter((id) => next.peers.includes(id)));
    this.#actions.receive(next.peers);

    if (previous.zone !== null && previous.zone !== next.zone) {
      const stopped = this.#actions.stopMedia().catch(() => {});
      const timeout = new Promise<void>((resolve) => setTimeout(resolve, UNPUBLISH_TIMEOUT_MS));
      this.#quiet = Promise.all([this.#quiet, Promise.race([stopped, timeout])]).then(() => {});
    }

    await this.#quiet;
    if (this.#current === next) this.#allow(next.peers);
  }

  #allow(ids: string[]): void {
    this.#allowed = ids;
    this.#actions.allow(ids);
  }
}
