import './emoji-picker.css';
import { h } from './dom.ts';
import { recentEmojis } from './recent-emojis.ts';

/** The emoji, its name, and other words that find it. */
type Emoji = readonly [emoji: string, name: string, words: string];
interface Group {
  name: string;
  emojis: readonly Emoji[];
}

const MOST_RESULTS = 80;

/** Every emoji in groups, with a search field and the last used ones (FR-70). */
export function createEmojiPicker(onPick: (emoji: string) => void): {
  element: HTMLElement;
  focus(): void;
} {
  let groups: readonly Group[] = [];
  const search = h('input', {
    type: 'search',
    placeholder: 'Search',
    'aria-label': 'Search for an emoji',
    autocomplete: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
  });
  const jumps = h('div', { class: 'emoji-jumps', role: 'group', 'aria-label': 'Groups' });
  const list = h(
    'div',
    { class: 'emoji-list', tabindex: -1 },
    h('p', { class: 'hint' }, 'Loading…'),
  );
  const element = h(
    'div',
    { class: 'emoji-picker' },
    h('div', { class: 'field' }, search),
    jumps,
    list,
  );

  list.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-emoji]');
    if (button) onPick(button.dataset.emoji!);
  });
  search.addEventListener('input', () => show());
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    const first = list.querySelector<HTMLElement>('[data-emoji]');
    if (search.value.trim() !== '' && first) onPick(first.dataset.emoji!);
  });

  function show(): void {
    if (groups.length === 0) return;
    const query = search.value.trim().toLowerCase();
    jumps.hidden = query !== '';
    list.scrollTop = 0;
    if (query !== '') {
      const found = find(groups, query);
      list.replaceChildren(
        found.length === 0
          ? h('p', { class: 'hint', role: 'status' }, 'Nothing found.')
          : section('Found', found),
      );
      return;
    }
    const all = new Map<string, Emoji>();
    for (const { emojis } of groups) for (const item of emojis) all.set(item[0], item);
    const recent = recentEmojis()
      .map((emoji) => all.get(emoji))
      .filter((item) => item !== undefined);
    const sections = groups.map(({ name, emojis }) => section(name, emojis));
    list.replaceChildren(...(recent.length > 0 ? [section('Last used', recent)] : []), ...sections);
    jumps.replaceChildren(
      ...groups.map(({ name, emojis }, index) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': name,
            title: name,
            onClick: () => sections[index]!.scrollIntoView({ block: 'start' }),
          },
          emojis[0]![0],
        ),
      ),
    );
  }

  import('./emojis.json').then(
    (data) => {
      groups = data.default as unknown as Group[];
      show();
    },
    () => {
      list.replaceChildren(
        h(
          'p',
          { class: 'hint', role: 'status' },
          'The emojis did not load. Close this and try again.',
        ),
      );
    },
  );

  return {
    element,
    focus: () => {
      // On a phone this would open the keyboard over the emojis.
      if (window.matchMedia('(pointer: fine)').matches) search.focus();
    },
  };
}

function section(name: string, emojis: readonly Emoji[]): HTMLElement {
  const element = h(
    'section',
    { 'aria-label': name },
    h('h3', {}, name),
    h(
      'div',
      { class: 'emoji-grid' },
      ...emojis.map(([emoji, label]) =>
        h(
          'button',
          { type: 'button', 'data-emoji': emoji, 'aria-label': label, title: label },
          emoji,
        ),
      ),
    ),
  );
  // An estimate for groups that are not drawn yet, so that the scroll bar is about right.
  element.style.setProperty('--rows', String(Math.ceil(emojis.length / 7)));
  return element;
}

/** Those of which the name starts with the query come first, then the name, then other words. */
export function find(groups: readonly Group[], query: string): Emoji[] {
  const parts = query.split(/\s+/);
  const ranked: Emoji[][] = [[], [], []];
  for (const { emojis } of groups) {
    for (const item of emojis) {
      const [, name, words] = item;
      const text = `${name} ${words}`.toLowerCase();
      if (!parts.every((part) => text.includes(part))) continue;
      const lower = name.toLowerCase();
      ranked[lower.startsWith(query) ? 0 : lower.includes(query) ? 1 : 2]!.push(item);
    }
  }
  return ranked.flat().slice(0, MOST_RESULTS);
}
