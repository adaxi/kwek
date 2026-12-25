import {
  BODIES,
  GLASSES,
  HEADS,
  HEADWEAR,
  isPerson,
  KINDS,
  lookToNumber,
  randomLook,
  READY_MADE,
  TROUSERS,
  type Kind,
  type Look,
  type PersonLook,
  type UnusualLook,
} from '@kwek/shared';
import { CLOTHES, HAIRS, SKINS } from '../avatars/person.ts';
import { COLUMN, drawFrame, knownLook, paint } from '../avatars/sheet.ts';
import { UNUSUAL_COLOURS } from '../avatars/unusual.ts';
import { h } from '../ui/dom.ts';
import { uniqueId } from './form.ts';

type Colour = readonly [number, number, number];

interface Choice<T> {
  label: string;
  value: T;
  /** Shows a whole avatar (FR-76). */
  look?: () => Look;
  /** Shows only a colour, with the label for screen readers. */
  colour?: Colour;
}

interface Group {
  element: HTMLElement;
  /** Shows the current look, after any choice. */
  update(): void;
}

const css = ([r, g, b]: Colour) => `rgb(${r} ${g} ${b})`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Radio buttons that look like cards, tabs or colours. */
function choices<T>(options: {
  legend: string;
  layout?: 'tabs' | 'colours';
  choices: Choice<T>[];
  chosen: (value: T) => boolean;
  choose: (value: T) => void;
  visible?: () => boolean;
}): Group {
  const name = uniqueId('avatar');
  const items = options.choices.map(({ label, value, look, colour }, index) => {
    const input = h('input', {
      type: 'radio',
      class: 'visually-hidden',
      name,
      value: index,
      autocomplete: 'off',
      onChange: () => options.choose(value),
    });
    const canvas = look ? h('canvas', { 'aria-hidden': 'true' }) : null;
    const text = h('span', { class: colour ? 'visually-hidden' : '' }, capital(label));
    const element = h('label', { class: 'avatar', title: colour && label }, input, canvas, text);
    if (colour) element.style.setProperty('--colour', css(colour));
    let drawn = -1;
    return {
      element,
      update() {
        input.checked = options.chosen(value);
        const next = look?.();
        if (!canvas || !next || drawn === lookToNumber(next)) return;
        drawn = lookToNumber(next);
        paint(canvas, [drawFrame(next, COLUMN.down)]);
      },
    };
  });
  const element = h(
    'fieldset',
    { class: 'avatar-choices' },
    h('legend', { class: options.layout === 'tabs' ? 'visually-hidden' : '' }, options.legend),
    h(
      'div',
      { class: `avatar-options ${options.layout ?? ''}` },
      ...items.map((item) => item.element),
    ),
  );
  return {
    element,
    update() {
      element.hidden = options.visible?.() === false;
      if (!element.hidden) for (const item of items) item.update();
    },
  };
}

type Part = 'ready' | 'head' | 'body' | 'trousers';

/** Someone makes their avatar here (FR-72 to FR-82). Nothing is saved until the form is. */
export function avatarEditor(saved: number): { element: HTMLElement; value(): number } {
  const start = knownLook(saved);
  let kind: 'person' | 'unusual' = isPerson(start) ? 'person' : 'unusual';
  // Both are kept while someone goes back and forth.
  let person: PersonLook = isPerson(start) ? start : READY_MADE[0]!;
  let unusual: UnusualLook = isPerson(start) ? { kind: 'ghost', colour: 0 } : start;
  let part: Part = 'ready';
  let changed = false;
  let turned = 0;

  const look = (): Look => (kind === 'person' ? person : unusual);
  const change = (values: Partial<PersonLook>) => {
    person = { ...person, ...values };
    changed = true;
    update();
  };
  const changeUnusual = (next: UnusualLook) => {
    unusual = next;
    changed = true;
    update();
  };

  const styles = <K extends 'head' | 'body' | 'trousers' | 'glasses'>(
    key: K,
    legend: string,
    values: readonly PersonLook[K][],
    visible: () => boolean,
  ) =>
    choices<PersonLook[K]>({
      legend,
      visible,
      choices: values.map((value) => ({
        label: value,
        value,
        look: () => ({ ...person, [key]: value }),
      })),
      chosen: (value) => person[key] === value,
      choose: (value) => change({ [key]: value }),
    });
  const colours = (
    key: 'skin' | 'hair' | 'headwear' | 'bodyColour' | 'trousersColour',
    legend: string,
    list: readonly (readonly [string, Colour])[],
    visible: () => boolean,
  ) =>
    choices<number>({
      legend,
      layout: 'colours',
      visible,
      choices: list.map(([label, colour], value) => ({ label, value, colour })),
      chosen: (value) => person[key] === value,
      choose: (value) => change({ [key]: value }),
    });
  const on = (wanted: Part) => () => kind === 'person' && part === wanted;
  const wearsSomething = () => (HEADWEAR as readonly string[]).includes(person.head);
  const showsHair = () => person.beard || !['bald', 'headscarf', 'turban'].includes(person.head);

  const groups: Group[] = [
    choices<'person' | 'unusual'>({
      legend: 'Kind of avatar',
      layout: 'tabs',
      choices: [
        { label: 'Person', value: 'person' },
        { label: 'Unusual', value: 'unusual' },
      ],
      chosen: (value) => kind === value,
      choose: (value) => {
        kind = value;
        changed = true;
        update();
      },
    }),
    choices<Part>({
      legend: 'What to change',
      layout: 'tabs',
      visible: () => kind === 'person',
      choices: [
        { label: 'Ready-made', value: 'ready' },
        { label: 'Head', value: 'head' },
        { label: 'Body', value: 'body' },
        { label: 'Trousers', value: 'trousers' },
      ],
      chosen: (value) => part === value,
      choose: (value) => {
        part = value;
        update();
      },
    }),
    choices<PersonLook>({
      legend: 'Use one of these, or change it',
      visible: on('ready'),
      choices: READY_MADE.map((ready, index) => ({
        label: `Person ${index + 1}`,
        value: ready,
        look: () => ready,
      })),
      chosen: (ready) => lookToNumber(ready) === lookToNumber(person),
      choose: (ready) => change(ready),
    }),
    colours('skin', 'Skin', SKINS, on('head')),
    styles('head', 'Hair or headwear', HEADS, on('head')),
    colours('headwear', 'Colour of the headwear', CLOTHES, () => on('head')() && wearsSomething()),
    colours('hair', 'Colour of the hair', HAIRS, () => on('head')() && showsHair()),
    choices<boolean>({
      legend: 'Beard',
      visible: on('head'),
      choices: [false, true].map((beard) => ({
        label: beard ? 'beard' : 'no beard',
        value: beard,
        look: () => ({ ...person, beard }),
      })),
      chosen: (beard) => person.beard === beard,
      choose: (beard) => change({ beard }),
    }),
    styles('glasses', 'Glasses', GLASSES, on('head')),
    styles('body', 'Clothes', BODIES, on('body')),
    colours('bodyColour', 'Colour', CLOTHES, on('body')),
    styles('trousers', 'Trousers', TROUSERS, on('trousers')),
    colours('trousersColour', 'Colour', CLOTHES, on('trousers')),
    choices<Kind>({
      legend: 'Who do you want to be?',
      visible: () => kind === 'unusual',
      choices: KINDS.map((value) => ({
        label: value,
        value,
        look: () => ({ kind: value, colour: unusual.kind === value ? unusual.colour : 0 }),
      })),
      chosen: (value) => unusual.kind === value,
      choose: (value) => changeUnusual({ kind: value, colour: 0 }),
    }),
    ...KINDS.map((of) =>
      choices<number>({
        legend: 'Colour',
        visible: () => kind === 'unusual' && unusual.kind === of,
        choices: UNUSUAL_COLOURS[of].map(([label], colour) => ({
          label,
          value: colour,
          look: () => ({ kind: of, colour }),
        })),
        chosen: (colour) => unusual.colour === colour,
        choose: (colour) => changeUnusual({ kind: of, colour }),
      }),
    ),
  ];

  // Around to the left: from the front, the side, the back and the other side.
  const sides = ['down', 'left', 'up', 'right'] as const;
  const example = h('canvas', { role: 'img', 'aria-label': 'Your avatar' });
  const turn = (by: number) => () => {
    turned = (turned + by + sides.length) % sides.length;
    drawExample();
  };
  const drawExample = () => paint(example, [drawFrame(look(), COLUMN[sides[turned]!])]);
  function update(): void {
    drawExample();
    for (const group of groups) group.update();
  }

  const button = (label: string, text: string, onClick: () => void) =>
    h(
      'button',
      { type: 'button', class: 'button', 'aria-label': label === text ? null : label, onClick },
      text,
    );
  const element = h(
    'section',
    { class: 'avatar-editor' },
    h('h3', {}, 'Your avatar'),
    h(
      'div',
      { class: 'avatar-preview' },
      h(
        'div',
        { class: 'avatar-turn' },
        button('Turn left', '◀', turn(1)),
        example,
        button('Turn right', '▶', turn(-1)),
      ),
      button('Surprise me', 'Surprise me', () => {
        const next = randomLook(kind);
        if (isPerson(next)) change(next);
        else changeUnusual(next);
      }),
    ),
    ...groups.map((group) => group.element),
  );
  update();
  return {
    element,
    // An old number stays as it is until someone chooses.
    value: () => (changed ? lookToNumber(look()) : saved),
  };
}
