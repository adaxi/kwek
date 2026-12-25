import { h } from './dom.ts';
import { icon } from './icons.ts';

const MOST = 3;
const SHOWN_MS = 9000;
/** Notices that ask for something stay longer. */
const SHOWN_WITH_ACTION_MS = 30_000;

export interface NoticeOptions {
  tone?: 'good' | 'warning' | 'problem';
  /** A new notice about the same thing takes the place of the old one. */
  about?: string;
  /** It stays until someone closes it, for who is not looking now. */
  stays?: boolean;
  action?: { label: string; onSelect(): void };
}

/** Short messages above the controls. They leave by themselves, and are read aloud. */
export class Notices {
  readonly element = h('div', { class: 'hud-notices', role: 'status' });
  readonly #shown = new Map<
    HTMLElement,
    { about: string; timer: ReturnType<typeof setTimeout> | undefined }
  >();

  show(text: string, { tone, about = text, action, stays }: NoticeOptions = {}): void {
    this.clear(about);
    const notice = h(
      'div',
      { class: `notice ${tone ?? ''}` },
      h('p', {}, text),
      action &&
        h(
          'button',
          {
            type: 'button',
            class: 'button',
            onClick: () => {
              this.#remove(notice);
              action.onSelect();
            },
          },
          action.label,
        ),
      h(
        'button',
        {
          type: 'button',
          class: 'icon-button quiet',
          'aria-label': 'Dismiss',
          onClick: () => this.#remove(notice),
        },
        icon('close'),
      ),
    );
    const shownFor = action ? SHOWN_WITH_ACTION_MS : SHOWN_MS + text.length * 30;
    const timer = stays ? undefined : setTimeout(() => this.#remove(notice), shownFor);
    this.#shown.set(notice, { about, timer });
    this.element.append(notice);
    if (this.#shown.size <= MOST) return;
    const [oldest] = this.#shown.keys();
    const leaving = [...this.#shown].find(([, { timer }]) => timer !== undefined)?.[0] ?? oldest;
    if (leaving) this.#remove(leaving);
  }

  clear(about: string): void {
    for (const [notice, shown] of this.#shown) if (shown.about === about) this.#remove(notice);
  }

  destroy(): void {
    for (const notice of [...this.#shown.keys()]) this.#remove(notice);
  }

  #remove(notice: HTMLElement): void {
    clearTimeout(this.#shown.get(notice)?.timer);
    this.#shown.delete(notice);
    notice.remove();
  }
}
