const MAX_ENTRIES = 10_000;
const FORGET_MS = 15 * 60_000;

interface Rule {
  /** Failures before the first delay. */
  free: number;
  maxDelayMs: number;
}
// Many people can share one office address, so an address gets more free attempts.
const BY_ADDRESS: Rule = { free: 10, maxDelayMs: 60_000 };
// Short, because someone else's failures can cause this one.
const BY_USERNAME: Rule = { free: 5, maxDelayMs: 10_000 };

interface Entry {
  failures: number;
  lastAt: number;
  blockedUntil: number;
}

/**
 * Slows down guessing passwords with growing delays, by address and by username. It never locks an
 * account, and someone who signed in before from the same address skips the delay by username, so
 * nobody can keep a colleague out. Everything stays in memory and is limited in size.
 */
export class SignInLimiter {
  readonly #entries = new Map<string, Entry>();
  readonly #known = new Set<string>();
  readonly #now: () => number;

  constructor(now: () => number) {
    this.#now = now;
  }

  /**
   * Returns how many milliseconds to wait, or 0 to go ahead. An attempt counts as failed until
   * `succeeded` is called, so that many attempts at the same moment cannot slip through.
   */
  attempt(address: string, username: string): number {
    const now = this.#now();
    const keys = this.#keys(address, username);
    const wait = Math.max(
      ...keys.map(([key]) => (this.#entries.get(key)?.blockedUntil ?? 0) - now),
    );
    if (wait > 0) return wait;
    for (const [key, rule] of keys) {
      const old = this.#entries.get(key);
      const failures = (old && now - old.lastAt < FORGET_MS ? old.failures : 0) + 1;
      const delay =
        failures < rule.free ? 0 : Math.min(1000 * 2 ** (failures - rule.free), rule.maxDelayMs);
      // Taking it out first moves it to the end, so the oldest is always at the front.
      this.#entries.delete(key);
      this.#entries.set(key, { failures, lastAt: now, blockedUntil: now + delay });
      dropOldest(this.#entries);
    }
    return 0;
  }

  succeeded(address: string, username: string): void {
    // Earlier failures from this address still count: they may be guesses at other accounts.
    const entry = this.#entries.get(`address ${address}`);
    if (entry) {
      entry.failures--;
      entry.blockedUntil = 0;
    }
    this.#entries.delete(`username ${username}`);
    this.#known.add(`${address} ${username}`);
    dropOldest(this.#known);
  }

  #keys(address: string, username: string): [string, Rule][] {
    const keys: [string, Rule][] = [[`address ${address}`, BY_ADDRESS]];
    if (!this.#known.has(`${address} ${username}`)) {
      keys.push([`username ${username}`, BY_USERNAME]);
    }
    return keys;
  }
}

function dropOldest(items: Map<string, Entry> | Set<string>): void {
  if (items.size <= MAX_ENTRIES) return;
  for (const key of items.keys()) {
    items.delete(key);
    return;
  }
}
