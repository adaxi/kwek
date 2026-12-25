import { openDialog } from '../app/dialog.ts';
import { h } from './dom.ts';

/** What each key does, in the order of the overview. Several keys in a list do the same. */
const SHORTCUTS: [title: string, rows: [keys: string[], does: string][]][] = [
  [
    'Moving',
    [
      [['←', '↑', '↓', '→'], 'Walk'],
      [['W', 'A', 'S', 'D'], 'Walk too. On an AZERTY keyboard: Z, Q, S, D'],
      [['Shift'], 'Run, while you walk'],
      [['Scroll wheel'], 'Zoom in and out'],
      [['Shift', 'Scroll'], 'Zoom precisely, to any size'],
    ],
  ],
  [
    'Talking',
    [
      [['M'], 'Microphone on or off'],
      [['V'], 'Camera on or off'],
      [['B'], 'Unavailable for 15 minutes, or available again'],
    ],
  ],
  [
    'Together',
    [
      [['P'], 'Who is in the office, and go to them'],
      [['E'], 'Show an emoji'],
      [['X'], 'Dance, or stop'],
    ],
  ],
  [
    'Kwek',
    [
      [['?'], 'This overview'],
      [['Esc'], 'Close what is open'],
    ],
  ],
];

/** Opens the overview of all keys (FR-124). */
export function openShortcuts(): void {
  openDialog({
    title: 'Keyboard shortcuts',
    class: 'shortcuts',
    content: SHORTCUTS.map(([title, rows]) =>
      h(
        'section',
        {},
        h('h3', {}, title),
        h(
          'dl',
          {},
          ...rows.map(([keys, does]) =>
            h('div', {}, h('dt', {}, ...keys.map((key) => h('kbd', {}, key))), h('dd', {}, does)),
          ),
        ),
      ),
    ),
  });
}

/** Without a mouse or touchpad it is a phone or tablet, which seldom has a keyboard (FR-125). */
export const hasMouse = (): boolean => window.matchMedia('(any-pointer: fine)').matches;
