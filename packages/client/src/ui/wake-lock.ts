/** Keeps a phone's screen on while we are talking with someone (plan P-9). */
export class WakeLock {
  #wanted = false;
  #lock: WakeLockSentinel | null = null;
  #asking = false;

  constructor() {
    document.addEventListener('visibilitychange', this.#update);
  }

  set(wanted: boolean): void {
    this.#wanted = wanted;
    this.#update();
  }

  destroy(): void {
    document.removeEventListener('visibilitychange', this.#update);
    this.set(false);
  }

  // The browser itself releases the lock when the page is hidden.
  readonly #update = () => void this.#apply();

  async #apply(): Promise<void> {
    if (!this.#wanted || document.hidden) {
      const lock = this.#lock;
      this.#lock = null;
      await lock?.release().catch(() => {});
      return;
    }
    // Not every browser has it, and only secure pages do.
    if (this.#asking || (this.#lock && !this.#lock.released) || !('wakeLock' in navigator)) return;
    this.#asking = true;
    try {
      this.#lock = await navigator.wakeLock.request('screen');
    } catch {
      // For example when the battery is low. The page works without it.
    } finally {
      this.#asking = false;
    }
    if (!this.#wanted) await this.#apply();
  }
}
