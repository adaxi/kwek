/**
 * What an avatar looks like (spec 003). It is stored and sent as one number, so that an account
 * needs no more than the number it always had. The client draws it.
 */

/** The heads that are something to wear, with its own colour. */
export const HEADWEAR = ['headscarf', 'turban', 'cap', 'woolly hat'] as const;
export const HEADS = [
  'short',
  'side part',
  'very short',
  'bald',
  'curls',
  'afro',
  'bob',
  'long',
  'bun',
  'ponytail',
  'braids',
  'mohawk',
  ...HEADWEAR,
] as const;
export const GLASSES = ['no glasses', 'glasses', 'sunglasses'] as const;
export const BODIES = [
  'T-shirt',
  'sweater',
  'stripes',
  'hoodie',
  'shirt and tie',
  'jacket',
  'cardigan',
  'dungarees',
] as const;
export const TROUSERS = ['trousers', 'turn-ups', 'shorts', 'skirt', 'long skirt'] as const;

export type Head = (typeof HEADS)[number];
export type Glasses = (typeof GLASSES)[number];
export type Body = (typeof BODIES)[number];
export type Trousers = (typeof TROUSERS)[number];

/** How many colours there are to choose from. */
export const COLOURS = { skin: 8, hair: 10, clothes: 12 } as const;

/** The unusual avatars, with the number of colours of each. */
export const UNUSUAL = {
  ghost: 4,
  alien: 4,
  robot: 4,
  panda: 2,
  cat: 4,
  dog: 4,
  fox: 3,
  rabbit: 4,
  frog: 3,
  penguin: 3,
  unicorn: 4,
  dinosaur: 4,
} as const;
export type Kind = keyof typeof UNUSUAL;
export const KINDS = Object.keys(UNUSUAL) as Kind[];

export interface PersonLook {
  kind: 'person';
  /** Colours are the index in their list. */
  skin: number;
  head: Head;
  hair: number;
  /** The colour of what is on the head, for HEADWEAR. */
  headwear: number;
  beard: boolean;
  glasses: Glasses;
  body: Body;
  bodyColour: number;
  trousers: Trousers;
  trousersColour: number;
}

export interface UnusualLook {
  kind: Kind;
  colour: number;
}

export type Look = PersonLook | UnusualLook;

function person(
  [skin, head, hair]: [number, Head, number],
  [body, bodyColour]: [Body, number],
  [trousers, trousersColour]: [Trousers, number],
  extra: Partial<PersonLook> = {},
): PersonLook {
  return {
    kind: 'person',
    skin,
    head,
    hair,
    headwear: 0,
    beard: false,
    glasses: 'no glasses',
    body,
    bodyColour,
    trousers,
    trousersColour,
    ...extra,
  };
}

/** The avatars of spec 001, which had the numbers 0 to 7 (FR-87). */
const FIRST: readonly PersonLook[] = [
  person([1, 'short', 1], ['sweater', 0], ['trousers', 6]),
  person([5, 'afro', 0], ['sweater', 2], ['trousers', 11]),
  person([0, 'long', 4], ['sweater', 4], ['trousers', 7]),
  person([3, 'bun', 0], ['sweater', 7], ['trousers', 11]),
  person([1, 'short', 7], ['sweater', 6], ['trousers', 10], { beard: true }),
  person([6, 'headscarf', 0], ['sweater', 8], ['trousers', 11], { headwear: 4 }),
  person([2, 'cap', 1], ['sweater', 3], ['trousers', 11]),
  person([4, 'ponytail', 6], ['sweater', 9], ['trousers', 6]),
];

/** Ready to use, or to start from (FR-73). */
export const READY_MADE: readonly PersonLook[] = [
  person([1, 'short', 1], ['hoodie', 0], ['turn-ups', 6]),
  person([5, 'afro', 0], ['T-shirt', 2], ['trousers', 11]),
  person([0, 'long', 4], ['cardigan', 4], ['long skirt', 7]),
  person([3, 'bun', 0], ['dungarees', 8], ['trousers', 6], { glasses: 'glasses' }),
  person([1, 'side part', 7], ['shirt and tie', 5], ['trousers', 10], { beard: true }),
  person([6, 'headscarf', 0], ['sweater', 8], ['long skirt', 11], { headwear: 4 }),
  person([2, 'cap', 1], ['stripes', 3], ['shorts', 11]),
  person([4, 'curls', 6], ['jacket', 6], ['turn-ups', 10]),
  person([7, 'braids', 0], ['stripes', 1], ['skirt', 6]),
  person([3, 'turban', 0], ['shirt and tie', 9], ['trousers', 6], { headwear: 1, beard: true }),
  person([0, 'bob', 8], ['hoodie', 7], ['shorts', 11], { glasses: 'glasses' }),
  person([2, 'mohawk', 9], ['jacket', 11], ['trousers', 0], { glasses: 'sunglasses' }),
];

/** Room for each unusual avatar in the numbers, more than the colours that it has now. */
const UNUSUAL_COLOURS = 8;
const UNUSUAL_START = 100;
const PERSON_START = 1000;

/** The number of choices for each part of a person, in the order of `digits`. */
const BASES = [
  COLOURS.skin,
  HEADS.length,
  COLOURS.hair,
  COLOURS.clothes,
  2,
  GLASSES.length,
  BODIES.length,
  COLOURS.clothes,
  TROUSERS.length,
  COLOURS.clothes,
];

const digits = (look: PersonLook): number[] => [
  look.skin,
  HEADS.indexOf(look.head),
  look.hair,
  look.headwear,
  look.beard ? 1 : 0,
  GLASSES.indexOf(look.glasses),
  BODIES.indexOf(look.body),
  look.bodyColour,
  TROUSERS.indexOf(look.trousers),
  look.trousersColour,
];

export const isPerson = (look: Look): look is PersonLook => look.kind === 'person';

export function lookToNumber(look: Look): number {
  if (!isPerson(look)) {
    return UNUSUAL_START + KINDS.indexOf(look.kind) * UNUSUAL_COLOURS + look.colour;
  }
  return PERSON_START + digits(look).reduce((sum, digit, i) => sum * BASES[i]! + digit, 0);
}

/** Null for a number that no avatar has. */
export function lookFromNumber(number: unknown): Look | null {
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 0) return null;
  if (number < UNUSUAL_START) return FIRST[number] ?? null;
  if (number < PERSON_START) {
    const kind = KINDS[Math.floor((number - UNUSUAL_START) / UNUSUAL_COLOURS)];
    const colour = (number - UNUSUAL_START) % UNUSUAL_COLOURS;
    return kind && colour < UNUSUAL[kind] ? { kind, colour } : null;
  }
  let rest = number - PERSON_START;
  const parts = BASES.toReversed().map((base) => {
    const digit = rest % base;
    rest = Math.floor(rest / base);
    return digit;
  });
  if (rest > 0) return null;
  const [skin, head, hair, headwear, beard, glasses, body, bodyColour, trousers, trousersColour] =
    parts.toReversed() as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
  return {
    kind: 'person',
    skin,
    head: HEADS[head]!,
    hair,
    headwear,
    beard: beard === 1,
    glasses: GLASSES[glasses]!,
    body: BODIES[body]!,
    bodyColour,
    trousers: TROUSERS[trousers]!,
    trousersColour,
  };
}

/** Any person, or any unusual avatar (FR-75). */
export function randomLook(kind: 'person' | 'unusual'): Look {
  const below = (count: number) => Math.floor(Math.random() * count);
  if (kind === 'unusual') {
    const unusual = KINDS[below(KINDS.length)]!;
    return { kind: unusual, colour: below(UNUSUAL[unusual]) };
  }
  // Most people have no beard and no glasses.
  const parts = BASES.map((base, i) => (i === 4 || i === 5 ? 0 : below(base)));
  if (below(5) === 0) parts[4] = 1;
  if (below(3) === 0) parts[5] = 1 + below(2);
  return lookFromNumber(PERSON_START + parts.reduce((sum, part, i) => sum * BASES[i]! + part, 0))!;
}
