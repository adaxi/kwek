import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import {
  benchPeers,
  pairKey,
  parseClientMessage,
  type BenchPerson,
  type ClientMessage,
  type PeersMessage,
  type ServerMessage,
} from '@kwek/shared';

const MAX_PEOPLE = 40;

/** The part of a WebSocket the bench needs, so tests can use a plain object. */
export interface Connection {
  send(data: string): void;
  close(code: number, reason: string): void;
}

export interface TestBenchOptions {
  key: string;
  livekitUrl: string | null;
  createToken(person: { id: string; name: string }): Promise<string>;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Server side of the M1 test page: decides who is connected to whom and tells everyone. */
export class TestBench {
  readonly #options: TestBenchOptions;
  readonly #people = new Map<string, BenchPerson>();
  readonly #connections = new Map<string, Connection>();
  readonly #near = new Set<string>();
  readonly #lastPeers = new Map<string, string>();

  constructor(options: TestBenchOptions) {
    this.#options = options;
  }

  /** Handles the first message of a connection. Returns the new person's id, or null if refused. */
  async join(connection: Connection, raw: string): Promise<string | null> {
    const message = parseClientMessage(raw);
    if (
      message?.type !== 'hello' ||
      !timingSafeEqual(digest(message.key), digest(this.#options.key))
    ) {
      connection.close(4401, 'Wrong key');
      return null;
    }
    if (this.#people.size >= MAX_PEOPLE) {
      connection.close(4429, 'Full');
      return null;
    }
    const person: BenchPerson = { id: randomUUID(), name: message.name, zone: null };
    const token = await this.#options.createToken(person);
    this.#people.set(person.id, person);
    this.#connections.set(person.id, connection);
    this.#send(person.id, {
      type: 'welcome',
      id: person.id,
      livekitUrl: this.#options.livekitUrl,
      token,
    });
    this.#broadcast();
    return person.id;
  }

  handle(raw: string): void {
    const message = parseClientMessage(raw);
    if (message) this.#apply(message);
  }

  leave(id: string): void {
    this.#people.delete(id);
    this.#connections.delete(id);
    this.#lastPeers.delete(id);
    for (const key of this.#near) if (key.split('|').includes(id)) this.#near.delete(key);
    this.#broadcast();
  }

  #apply(message: ClientMessage): void {
    if (message.type === 'near') {
      if (!this.#people.has(message.a) || !this.#people.has(message.b)) return;
      const key = pairKey(message.a, message.b);
      if (message.on) this.#near.add(key);
      else this.#near.delete(key);
    } else if (message.type === 'zone') {
      const person = this.#people.get(message.id);
      if (!person) return;
      person.zone = message.zone;
    } else {
      return;
    }
    this.#broadcast();
  }

  #broadcast(): void {
    const bench: ServerMessage = {
      type: 'bench',
      people: [...this.#people.values()],
      near: [...this.#near].map((key) => key.split('|') as [string, string]),
    };
    for (const id of this.#connections.keys()) {
      const peers: PeersMessage = {
        type: 'peers',
        peers: benchPeers(id, this.#people, this.#near),
        zone: this.#people.get(id)?.zone ?? null,
      };
      const text = JSON.stringify(peers);
      if (this.#lastPeers.get(id) !== text) {
        this.#lastPeers.set(id, text);
        this.#send(id, peers);
      }
      this.#send(id, bench);
    }
  }

  #send(id: string, message: ServerMessage): void {
    this.#connections.get(id)?.send(JSON.stringify(message));
  }
}
