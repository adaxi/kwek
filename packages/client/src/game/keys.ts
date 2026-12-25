import type { Axis, Direction } from '@kwek/shared';

/** By place on the keyboard, so WASD is ZQSD on a French or Belgian one. */
const KEYS: Record<string, 'left' | 'right' | 'up' | 'down'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
};
/** Places where these keys already have a meaning. */
const BUSY =
  'input, textarea, select, [contenteditable], dialog, [role=dialog], [role=menu], [role=listbox], [role=radiogroup], [role=slider], [role=tablist]';
const OPEN_DIALOG = 'dialog[open], [role=dialog][aria-modal=true]';

/** The movement keys that are held down (FR-6). */
export class Keys {
  readonly #held = new Set<string>();
  #shift = false;
  readonly #listening = new AbortController();

  /** `onPress` is called when a movement key goes down. */
  constructor(onPress: () => void) {
    const options = { signal: this.#listening.signal };
    window.addEventListener(
      'keydown',
      (event) => {
        // On a Mac, no key-up arrives for other keys while Command is held.
        this.#shift = event.shiftKey;
        if (event.ctrlKey || event.metaKey || event.altKey) return this.release();
        if (!(event.code in KEYS) || event.defaultPrevented) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest(BUSY) || document.querySelector(OPEN_DIALOG)) return;
        event.preventDefault();
        if (event.repeat) return;
        this.#held.add(event.code);
        onPress();
      },
      options,
    );
    window.addEventListener(
      'keyup',
      (event) => {
        this.#shift = event.shiftKey;
        this.#held.delete(event.code);
      },
      { ...options, capture: true },
    );
    window.addEventListener('blur', () => this.release(), options);
  }

  /** Opposite keys cancel each other out. Shift makes it run (FR-53). */
  get direction(): Direction {
    const on = { left: 0, right: 0, up: 0, down: 0 };
    for (const code of this.#held) on[KEYS[code]!] = 1;
    return { dx: (on.right - on.left) as Axis, dy: (on.down - on.up) as Axis, run: this.#shift };
  }

  release(): void {
    this.#held.clear();
    this.#shift = false;
  }

  destroy(): void {
    this.#listening.abort();
    this.release();
  }
}
