import { setTimeout as sleep } from 'node:timers/promises';
import { RoomServiceClient } from 'livekit-server-sdk';
import type { Config } from '../config.ts';
import type { MediaServer } from '../contracts.ts';
import { createToken, ROOM } from '../tokens.ts';

const REMOVE_ATTEMPTS = 3;
const RETRY_MS = 1000;
const TIMEOUT_SECONDS = 2;

const seconds = () => Math.floor(Date.now() / 1000);

/**
 * Gives tokens for LiveKit and takes people out of it. LiveKit refuses the tokens of a removed
 * person by the second in which they were made, and passes that on to the tokens it makes itself.
 * So a removal refuses everything up to and including the current second, and a new token for the
 * same person waits for the next one.
 */
export class LiveKit implements MediaServer {
  readonly #config: Config;
  readonly #rooms: RoomServiceClient;
  /** Removals that are still running, by person. */
  readonly #removals = new Map<string, Promise<void>>();

  constructor(config: Config) {
    this.#config = config;
    this.#rooms = new RoomServiceClient(
      config.livekitUrl,
      config.livekitApiKey,
      config.livekitApiSecret,
      { requestTimeout: TIMEOUT_SECONDS },
    );
  }

  async createToken(person: { id: string; name: string }): Promise<string> {
    // Not before the removal is done, or it would remove the new connection as well.
    await this.#removals.get(person.id)?.catch(() => undefined);
    return createToken(this.#config, person);
  }

  removePerson(id: string): Promise<void> {
    const removal = this.#remove(id).finally(() => {
      if (this.#removals.get(id) === removal) this.#removals.delete(id);
    });
    this.#removals.set(id, removal);
    return removal;
  }

  async #remove(id: string): Promise<void> {
    const validFrom = seconds() + 1;
    for (let attempt = 1; ; attempt++) {
      try {
        // Also when they are not in the room: LiveKit still remembers to refuse their tokens.
        await this.#rooms.removeParticipant(ROOM, id, { revokeTokenTs: BigInt(validFrom) });
        break;
      } catch (error) {
        if (attempt === REMOVE_ATTEMPTS) throw error;
        await sleep(RETRY_MS);
      }
    }
    // Timers can fire a moment too early.
    await sleep(Math.max(0, validFrom * 1000 - Date.now()) + 10);
  }
}
