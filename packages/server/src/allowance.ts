/**
 * Lets something happen in bursts, but not all the time: every person has an allowance that is used
 * up and grows back.
 */
export class Allowance {
  readonly #most: number;
  readonly #perSecond: number;
  readonly #now: () => number;
  readonly #people = new Map<string, { left: number; at: number }>();

  constructor(options: { most: number; perSecond: number; now: () => number }) {
    this.#most = options.most;
    this.#perSecond = options.perSecond;
    this.#now = options.now;
  }

  /** Uses `cost` of someone's allowance. False when too little is left. */
  use(id: string, cost = 1): boolean {
    const now = this.#now();
    const before = this.#people.get(id) ?? { left: this.#most, at: now };
    const left = Math.min(this.#most, before.left + ((now - before.at) / 1000) * this.#perSecond);
    const enough = left >= cost;
    this.#people.set(id, { left: enough ? left - cost : left, at: now });
    return enough;
  }

  forget(id: string): void {
    this.#people.delete(id);
  }
}
