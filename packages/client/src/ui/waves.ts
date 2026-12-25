import type { DevicePreferences } from '../contracts.ts';
import type { Space } from '../net/space.ts';
import type { Notices } from './notices.ts';
import { hasMouse } from './shortcuts.ts';
import { playWave } from './sounds.ts';

const ASKED_KEY = 'kwek.asked-notifications';

/**
 * Waves of others (FR-128, FR-129). Whatever we are doing, we hear a sound and find a message in
 * Kwek. While we look at something else, the title of the tab says it too, and so does a
 * notification of the system if we allowed those.
 */
export class Waves {
  readonly #space: Space;
  readonly #devices: DevicePreferences;
  readonly #notices: Notices;
  readonly #onGo: (person: string) => void;
  readonly #title = document.title;
  readonly #cleanUp: (() => void)[];
  #notification: Notification | null = null;

  constructor(options: {
    space: Space;
    devices: DevicePreferences;
    notices: Notices;
    onGo: (person: string) => void;
  }) {
    const { space, devices, notices, onGo } = options;
    this.#space = space;
    this.#devices = devices;
    this.#notices = notices;
    this.#onGo = onGo;
    const seen = () => this.#seen();
    window.addEventListener('focus', seen);
    this.#cleanUp = [
      () => window.removeEventListener('focus', seen),
      space.onWavedAt.on((id) => this.#wavedAt(id)),
      space.onWaved.on((id) =>
        notices.show(`You waved at ${this.#name(id)}.`, { tone: 'good', about: 'wave-sent' }),
      ),
    ];
    if (Waves.canAsk && !wasAsked()) {
      notices.show(
        'Do you want to be notified when a colleague waves and you are in another tab?',
        {
          about: 'notifications',
          action: { label: 'Allow notifications', onSelect: () => this.ask() },
        },
      );
      rememberAsked();
    }
  }

  /**
   * Whether the person can still decide about notifications. Not on phones and tablets, whose
   * browsers have none for a page like this.
   */
  static get canAsk(): boolean {
    return hasMouse() && 'Notification' in window && Notification.permission === 'default';
  }

  /** Only from a click, because browsers ignore it otherwise. */
  ask(): void {
    void Notification.requestPermission().then((answer) => {
      if (answer === 'granted') {
        this.#notices.show('You will be notified when someone waves at you.', {
          tone: 'good',
          about: 'notifications',
        });
      }
    });
  }

  destroy(): void {
    for (const undo of this.#cleanUp) undo();
    this.#seen();
  }

  #name(id: string): string {
    return this.#space.people.get(id)?.displayName ?? 'Someone';
  }

  #wavedAt(id: string): void {
    const name = this.#name(id);
    this.#notices.show(`${name} waves at you.`, {
      about: `wave-${id}`,
      stays: true,
      action: { label: `Go to ${name}`, onSelect: () => this.#onGo(id) },
    });
    // Without a click since the page loaded, the browser may refuse to play it.
    void this.#devices
      .resolve('audiooutput')
      .then(({ deviceId = '' }) => playWave(deviceId))
      .catch(() => {});
    if (document.hasFocus()) return;
    document.title = `👋 ${name} – ${this.#title}`;
    this.#notify(name);
  }

  #notify(name: string): void {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      this.#notification?.close();
      const notification = new Notification(`${name} waves at you`, {
        body: 'Click to go to Kwek.',
        icon: '/duck.svg',
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      this.#notification = notification;
    } catch {
      // Chrome on Android has notifications, but not for pages. The sound and the title remain.
    }
  }

  /** We are back at Kwek, where the message still is. */
  #seen(): void {
    document.title = this.#title;
    this.#notification?.close();
    this.#notification = null;
  }
}

function wasAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) !== null;
  } catch {
    return true; // Asking at every visit would be worse than not asking.
  }
}

function rememberAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, 'yes');
  } catch {
    // See above.
  }
}
