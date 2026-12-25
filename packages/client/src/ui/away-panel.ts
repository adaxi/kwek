import { UNAVAILABLE_MINUTES } from '@kwek/shared';
import { h } from './dom.ts';

const duration = (minutes: number) => (minutes === 60 ? '1 hour' : `${minutes} minutes`);

/** Chooses for how long to be unavailable (FR-47). `onChoose` gets 0 for being available again. */
export function createAwayPanel(options: {
  away: boolean;
  onChoose: (minutes: number) => void;
}): HTMLElement {
  const { away, onChoose } = options;
  const choice = (text: string, minutes: number, kind = '') =>
    h(
      'button',
      { type: 'button', class: `button ${kind}`, onClick: () => onChoose(minutes) },
      text,
    );
  return h(
    'div',
    { class: 'away-panel' },
    h(
      'p',
      {},
      'Nobody hears or sees you, and you do not hear or see anyone. Your microphone, camera and screen share turn off. Your avatar shows how much time is left.',
    ),
    away && choice('Be available again', 0, 'primary'),
    h(
      'div',
      { class: 'away-choices', role: 'group', 'aria-label': 'How long' },
      ...UNAVAILABLE_MINUTES.map((minutes) => choice(duration(minutes), minutes)),
    ),
    h('p', { class: 'hint' }, 'The key B does this at once, for 15 minutes.'),
  );
}
