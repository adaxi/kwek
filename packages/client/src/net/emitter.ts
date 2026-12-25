/** A list of listeners. `on` returns the function that removes the listener again. */
export class Emitter<T extends unknown[] = []> {
  readonly #listeners = new Set<(...args: T) => void>();

  on(listener: (...args: T) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  emit(...args: T): void {
    for (const listener of [...this.#listeners]) {
      // An earlier listener may have removed this one, for example by leaving the office.
      if (this.#listeners.has(listener)) listener(...args);
    }
  }
}
