import type { PersonLook } from '@kwek/shared';
import type { Figure, View } from './figure.ts';
import { BLACK, mix, shade, WHITE, type Colour, type Picture } from './picture.ts';

/** A colour with its name, which screen readers say. */
type Named = readonly [name: string, colour: Colour];

export const SKINS: readonly Named[] = [
  ['very light', [252, 222, 200]],
  ['light', [244, 200, 168]],
  ['light beige', [232, 180, 140]],
  ['beige', [206, 150, 112]],
  ['light brown', [180, 122, 88]],
  ['brown', [150, 98, 72]],
  ['dark brown', [120, 78, 60]],
  ['very dark brown', [88, 58, 48]],
];
export const HAIRS: readonly Named[] = [
  ['black', [38, 28, 36]],
  ['dark brown', [70, 44, 38]],
  ['brown', [120, 72, 46]],
  ['light brown', [170, 104, 58]],
  ['dark blond', [226, 164, 78]],
  ['blond', [246, 214, 130]],
  ['red', [196, 78, 50]],
  ['grey', [196, 198, 210]],
  ['pink', [224, 110, 160]],
  ['blue', [84, 130, 210]],
];
export const CLOTHES: readonly Named[] = [
  ['red', [224, 90, 78]],
  ['orange', [240, 150, 70]],
  ['yellow', [246, 200, 82]],
  ['green', [110, 180, 96]],
  ['teal', [70, 150, 134]],
  ['light blue', [86, 168, 210]],
  ['blue', [76, 110, 190]],
  ['purple', [150, 112, 200]],
  ['pink', [224, 120, 160]],
  ['white', [240, 238, 232]],
  ['grey', [140, 144, 158]],
  ['black', [62, 60, 78]],
];

const EYE: Colour = [48, 36, 52];
const SHOE: Colour = [66, 50, 54];
const BLUSH: Colour = [238, 140, 130];
const MOUTH: Colour = [170, 90, 84];
const GOLD: Colour = [246, 200, 100];
const TIE: Colour = [200, 70, 74];

const LEGWEAR = {
  trousers: 'long',
  'turn-ups': 'turn-ups',
  shorts: 'bare',
  skirt: 'skirt',
  'long skirt': 'long skirt',
} as const;

export function personFigure(look: PersonLook): Figure {
  const skin = SKINS[look.skin]![1];
  const top = CLOTHES[look.bodyColour]![1];
  const legs = CLOTHES[look.trousersColour]![1];
  const head: HeadParts = {
    look,
    skin,
    hair: HAIRS[look.hair]![1],
    cloth: CLOTHES[look.headwear]![1],
    top,
  };
  return {
    skin,
    top,
    legs,
    shoes: SHOE,
    shortSleeves: look.body === 'T-shirt',
    legwear: LEGWEAR[look.trousers],
    drawBody: (p, view, y, dance) => drawClothes(p, look, { top, legs }, view, y, dance),
    drawBehind: (p, y) => hairBehindArm(p, head, y),
    drawHead: (p, view, y) => HEAD_VIEWS[view](p, head, y),
  };
}

function drawClothes(
  p: Picture,
  { body }: PersonLook,
  { top, legs }: { top: Colour; legs: Colour },
  view: View,
  y: number,
  dance: boolean,
): void {
  const dark = shade(top, 0.7);
  const front = view === 'front';
  const [x, width] = view === 'side' ? [8, 8] : [7, 10];
  switch (body) {
    case 'T-shirt':
      return;
    case 'sweater':
      p.rect(x, y + 7, width, 1, dark);
      return;
    case 'stripes': {
      const arms = view === 'side' || dance ? 0 : 2;
      for (const row of [2, 5]) {
        p.rect(x - arms, y + row, width + 2 * arms, 1, mix(top, WHITE, 0.45));
      }
      return;
    }
    case 'hoodie':
      if (view === 'back') p.rounded(8, y, 8, 4, 1, dark);
      else if (view === 'side') {
        p.rect(8, y + 5, 4, 3, dark);
        p.rect(14, y, 3, 3, dark);
      } else {
        p.rect(8, y + 5, 8, 3, dark);
        p.rect(10, y + 1, 1, 3, WHITE);
        p.rect(13, y + 1, 1, 3, WHITE);
      }
      return;
    case 'shirt and tie':
      if (front) {
        p.rect(10, y, 4, 2, WHITE);
        p.rect(11, y + 1, 2, 6, TIE);
      } else if (view === 'side') {
        p.rect(8, y + 1, 1, 6, TIE);
      }
      return;
    case 'jacket':
      if (front) {
        p.rect(10, y, 4, 9, WHITE);
        p.rect(9, y, 1, 9, dark);
        p.rect(14, y, 1, 9, dark);
      } else if (view === 'side') {
        p.rect(8, y + 1, 1, 7, WHITE);
        p.rect(9, y, 1, 9, dark);
      }
      return;
    case 'cardigan':
      if (front) {
        p.line(9, y, 11, y + 3, WHITE);
        p.line(14, y, 12, y + 3, WHITE);
        for (const row of [4, 6]) p.dot(12, y + row, GOLD);
      } else if (view === 'side') {
        p.rect(8, y + 1, 1, 2, WHITE);
      }
      return;
    case 'dungarees':
      p.rect(x + 1, y + 3, width - 2, 6, legs);
      if (view === 'side') {
        p.rect(8, y + 3, 1, 5, legs);
        p.rect(10, y, 1, 3, legs);
      } else {
        p.rect(8, y, 1, 3, legs);
        p.rect(15, y, 1, 3, legs);
        if (front) {
          p.dot(8, y + 3, GOLD);
          p.dot(15, y + 3, GOLD);
        }
      }
  }
}

interface HeadParts {
  look: PersonLook;
  skin: Colour;
  hair: Colour;
  /** The colour of headwear. */
  cloth: Colour;
  top: Colour;
}

const HEAD_VIEWS = { front: headFront, back: headBack, side: headSide };

/** Shaved hair, through which the skin shows. */
const stubble = ({ hair, skin }: HeadParts) => mix(hair, skin, 0.3);
const darker = (colour: Colour) => shade(colour, 0.74);
const brighter = (colour: Colour) => mix(colour, [255, 255, 255], 0.28);

function headFront(p: Picture, parts: HeadParts, y: number): void {
  const { look, skin, hair, cloth, top } = parts;
  const [dark, bright] = [darker(hair), brighter(hair)];
  // Behind the face.
  if (look.head === 'long') {
    p.rounded(4, y + 1, 16, 16, 4, dark);
    // The top shows between the two sides of the hair, so it does not look like a beard.
    p.rounded(8, y + 13, 8, 4, 1, top);
  }
  if (look.head === 'ponytail') {
    p.rect(18, y + 6, 3, 9, dark);
    p.rect(18, y + 6, 1, 7, hair);
  }
  if (look.head === 'bob') p.rounded(3, y + 1, 18, 12, 4, dark);
  if (look.head === 'braids') {
    for (const [x, colour] of [
      [3, hair],
      [19, dark],
    ] as const) {
      p.rect(x, y + 7, 2, 10, colour);
      p.rect(x, y + 9, 2, 1, dark);
      p.rect(x, y + 14, 2, 1, GOLD);
    }
  }
  if (look.head === 'headscarf') {
    p.rounded(4, y - 1, 16, 17, 5, cloth);
    p.rect(17, y + 4, 3, 9, darker(cloth));
  }

  const shaved = ['bald', 'very short', 'mohawk'].includes(look.head);
  if (look.head === 'headscarf') p.rounded(6, y + 3, 12, 10, 3, skin);
  else p.rounded(5, y + (shaved ? 0 : 1), 14, shaved ? 13 : 12, 4, skin);
  if (look.head !== 'headscarf') p.rect(17, y + 5, 2, 6, shade(skin, 0.9));
  for (const x of [9, 14]) p.rect(x, y + 7, 1, 3, EYE);
  for (const x of [7, 16]) p.dot(x, y + 10, mix(skin, BLUSH, 0.75));
  p.rect(11, y + 11, 2, 1, shade(skin, 0.72));

  switch (look.head) {
    case 'bald':
      p.rect(8, y + 1, 4, 1, mix(skin, WHITE, 0.5));
      break;
    case 'very short': {
      const soft = stubble(parts);
      p.rounded(5, y, 14, 5, 3, soft);
      p.rect(5, y + 4, 1, 3, soft);
      p.rect(18, y + 4, 1, 3, soft);
      break;
    }
    case 'mohawk':
      p.rounded(9, y - 4, 6, 8, 2, hair);
      p.rect(13, y - 3, 2, 6, dark);
      p.rect(10, y - 3, 1, 4, bright);
      break;
    case 'curls':
      curls(p, hair, y);
      break;
    case 'afro':
      p.oval(11.5, y + 1, 10, 5, hair);
      p.rect(3, y + 2, 3, 7, hair);
      p.rect(18, y + 2, 3, 7, dark);
      p.rect(7, y - 2, 6, 2, bright);
      break;
    case 'headscarf':
      p.rect(8, y, 6, 1, brighter(cloth));
      p.rounded(6, y + 12, 12, 4, 2, cloth);
      p.rect(8, y + 14, 7, 1, darker(cloth));
      break;
    case 'turban':
      p.rounded(4, y - 3, 16, 8, 4, cloth);
      p.line(5, y + 3, 11, y - 1, darker(cloth));
      p.line(11, y - 1, 18, y + 3, darker(cloth));
      p.line(6, y, 11, y - 3, brighter(cloth));
      break;
    case 'cap':
      p.rounded(5, y - 2, 14, 7, 4, cloth);
      p.rect(4, y + 4, 16, 2, darker(cloth));
      p.rect(8, y - 1, 5, 1, brighter(cloth));
      p.rect(5, y + 6, 1, 3, hair);
      p.rect(18, y + 6, 1, 3, hair);
      break;
    case 'woolly hat':
      woollyHat(p, cloth, y);
      p.rect(5, y + 5, 1, 3, hair);
      p.rect(18, y + 5, 1, 3, hair);
      break;
    default:
      p.rounded(4, y - 1, 16, 6, 4, hair);
      p.rect(7, y, 7, 1, bright);
      if (look.head === 'side part') {
        p.rect(5, y + 4, 9, 2, hair);
        p.rect(4, y + 3, 2, 4, hair);
        p.rect(18, y + 3, 2, 4, dark);
        p.rect(14, y - 1, 1, 4, dark);
      } else if (look.head === 'bob') {
        p.rect(6, y + 4, 12, 2, hair);
        p.rect(3, y + 3, 3, 9, hair);
        p.rect(18, y + 3, 3, 9, dark);
      } else if (look.head === 'braids') {
        p.rect(4, y + 3, 2, 5, hair);
        p.rect(18, y + 3, 2, 5, dark);
        p.rect(11, y - 1, 1, 5, dark);
      } else {
        p.rect(4, y + 3, 3, 5, hair);
        p.rect(17, y + 3, 3, 5, dark);
        p.rect(7, y + 4, 4, 2, hair);
        p.rect(14, y + 4, 3, 1, hair);
      }
      if (look.head === 'long') {
        p.rect(4, y + 5, 2, 10, hair);
        p.rect(18, y + 5, 2, 10, dark);
      }
      if (look.head === 'bun') {
        p.rounded(8, y - 4, 8, 5, 2, hair);
        p.rect(10, y - 3, 3, 1, bright);
      }
  }
  if (look.beard) {
    p.rounded(6, y + 10, 12, 4, 2, hair);
    p.rect(10, y + 11, 4, 1, MOUTH);
  }
  if (look.glasses !== 'no glasses') {
    for (const x of [7, 13]) glass(p, x, y + 6, 5, look.glasses === 'sunglasses');
    p.dot(12, y + 7, BLACK);
  }
}

function glass(p: Picture, x: number, y: number, width: number, dark: boolean): void {
  if (dark) return p.rect(x, y, width, 4, BLACK);
  p.rect(x, y, width, 1, BLACK);
  p.rect(x, y + 4, width, 1, BLACK);
  p.rect(x, y, 1, 5, BLACK);
  p.rect(x + width - 1, y, 1, 5, BLACK);
}

function curls(p: Picture, hair: Colour, y: number): void {
  for (const [x, down] of [
    [5, 2],
    [8, 0],
    [12, -1],
    [16, 0],
    [4.5, 5],
  ] as const) {
    p.oval(x, y + down, 2.6, 2.6, hair);
  }
  p.oval(18.5, y + 2, 2.6, 2.6, darker(hair));
  p.oval(19, y + 5, 2.6, 2.6, darker(hair));
  p.rect(7, y, 9, 3, hair);
  for (const [x, down] of [
    [7, -1],
    [11, -2],
    [15, -1],
  ] as const) {
    p.rect(x, y + down, 2, 1, brighter(hair));
  }
}

function woollyHat(p: Picture, cloth: Colour, y: number): void {
  p.rounded(5, y - 3, 14, 8, 4, cloth);
  p.rect(4, y + 2, 16, 3, brighter(cloth));
  for (let x = 6; x < 20; x += 3) p.rect(x, y + 2, 1, 3, cloth);
  p.rounded(10, y - 5, 4, 3, 1, brighter(cloth));
}

function headBack(p: Picture, parts: HeadParts, y: number): void {
  const { look, skin, hair, cloth } = parts;
  const [dark, bright] = [darker(hair), brighter(hair)];
  const back = shade(skin, 0.92);
  p.rounded(5, y + 1, 14, 12, 4, back);
  switch (look.head) {
    case 'bald':
    case 'mohawk':
      p.rounded(5, y, 14, 13, 4, back);
      p.rect(17, y + 4, 2, 6, shade(skin, 0.84));
      if (look.head === 'bald') return p.rect(8, y + 1, 4, 1, mix(skin, WHITE, 0.4));
      p.rounded(9, y - 4, 6, 14, 2, hair);
      p.rect(13, y - 3, 2, 12, dark);
      return p.rect(10, y - 3, 1, 4, bright);
    case 'very short':
      p.rounded(5, y, 14, 10, 4, stubble(parts));
      return p.rect(17, y + 3, 2, 5, shade(stubble(parts), 0.86));
    case 'curls':
      p.rounded(4, y, 16, 11, 4, hair);
      curls(p, hair, y);
      for (const [x, down] of [
        [5, 9],
        [9, 10],
        [13, 10],
      ] as const) {
        p.oval(x, y + down, 2, 2, hair);
      }
      p.oval(18, y + 9, 2, 2, dark);
      for (const [x, down] of [
        [8, 4],
        [13, 5],
        [10, 8],
        [15, 8],
      ] as const) {
        p.rect(x, y + down, 2, 1, dark);
      }
      return;
    case 'afro':
      p.rounded(2, y - 3, 20, 15, 6, hair);
      p.rect(19, y + 2, 3, 6, dark);
      p.rect(7, y - 2, 6, 2, bright);
      return p.rect(6, y + 10, 12, 1, dark);
    case 'cap':
      p.rounded(5, y + 3, 14, 9, 3, hair);
      p.rounded(5, y - 2, 14, 8, 4, cloth);
      p.rect(5, y + 5, 14, 1, darker(cloth));
      p.rect(10, y + 4, 4, 2, hair);
      p.rect(10, y + 6, 4, 1, darker(cloth));
      return p.rect(8, y - 1, 5, 1, brighter(cloth));
    case 'woolly hat':
      p.rounded(5, y + 3, 14, 9, 3, hair);
      p.rect(7, y + 10, 10, 1, dark);
      return woollyHat(p, cloth, y);
    case 'turban':
      p.rounded(4, y - 3, 16, 13, 4, cloth);
      p.line(5, y + 1, 18, y + 6, darker(cloth));
      p.line(6, y + 6, 17, y, darker(cloth));
      return p.line(6, y, 11, y - 3, brighter(cloth));
    case 'headscarf':
      p.rounded(4, y - 1, 16, 17, 4, cloth);
      p.rect(18, y + 3, 2, 10, darker(cloth));
      p.rect(7, y, 7, 1, brighter(cloth));
      p.line(6, y + 11, 11, y + 14, darker(cloth));
      return p.line(12, y + 14, 17, y + 11, darker(cloth));
  }
  const length = look.head === 'long' ? 17 : look.head === 'bob' ? 13 : 12;
  p.rounded(4, y - 1, 16, length, length === 12 ? 5 : 4, hair);
  if (look.head === 'bob') p.rounded(3, y + 3, 18, 9, 2, hair);
  p.rect(18, y + 3, 2, length - 7, dark);
  p.rect(7, y, 7, 1, bright);
  if (look.head === 'long') {
    for (const x of [8, 12, 15]) p.rect(x, y + 8, 1, 7, dark);
  } else if (look.head === 'ponytail') {
    p.rect(9, y + 4, 6, 2, GOLD);
    p.rounded(9, y + 6, 6, 11, 2, hair);
    p.rect(13, y + 6, 2, 10, dark);
  } else {
    p.rect(7, y + 9, 10, 1, dark);
  }
  if (look.head === 'braids') {
    p.rect(11, y - 1, 1, 10, dark);
    for (const [x, colour] of [
      [6, hair],
      [16, dark],
    ] as const) {
      p.rect(x, y + 9, 2, 9, colour);
      p.rect(x, y + 12, 2, 1, dark);
      p.rect(x, y + 15, 2, 1, GOLD);
    }
  }
  if (look.head === 'bun') {
    p.rounded(8, y - 4, 8, 6, 2, hair);
    p.rect(10, y - 3, 3, 1, bright);
    p.rect(9, y + 2, 6, 1, dark);
  }
}

function hairBehindArm(p: Picture, { look, hair, cloth }: HeadParts, y: number): void {
  const dark = darker(hair);
  if (look.head === 'long') p.rounded(11, y + 2, 9, 15, 3, dark);
  if (look.head === 'ponytail') {
    p.rounded(18, y + 4, 4, 12, 1, hair);
    p.rect(20, y + 6, 2, 9, dark);
    p.rect(18, y + 4, 2, 2, GOLD);
  }
  if (look.head === 'braids') {
    p.rect(14, y + 9, 2, 9, dark);
    p.rect(14, y + 15, 2, 1, GOLD);
  }
  if (look.head === 'headscarf') p.rounded(6, y + 9, 13, 7, 3, cloth);
}

/** Looking to the left. */
function headSide(p: Picture, parts: HeadParts, y: number): void {
  const { look, skin, hair, cloth } = parts;
  const [dark, bright] = [darker(hair), brighter(hair)];
  const ear = shade(skin, 0.85);
  p.rounded(5, y + 1, 13, 12, 4, skin);
  p.rect(4, y + 8, 1, 2, skin); // Nose.
  p.rect(7, y + 7, 1, 3, EYE);
  p.rect(9, y + 10, 2, 1, mix(skin, BLUSH, 0.75));
  p.rect(6, y + 11, 2, 1, shade(skin, 0.72));
  switch (look.head) {
    case 'bald':
    case 'mohawk':
      p.rounded(5, y, 14, 7, 4, skin);
      p.rect(7, y + 7, 1, 3, EYE);
      p.rounded(12, y + 3, 7, 9, 3, skin);
      p.rect(17, y + 4, 2, 6, shade(skin, 0.88));
      p.rect(12, y + 7, 2, 2, ear);
      if (look.head === 'bald') {
        p.rect(8, y + 1, 4, 1, mix(skin, WHITE, 0.5));
      } else {
        p.rounded(7, y - 4, 12, 5, 2, hair);
        p.rect(17, y - 2, 3, 10, dark);
        p.rect(9, y - 3, 6, 1, bright);
      }
      break;
    case 'very short': {
      const soft = stubble(parts);
      p.rounded(5, y, 14, 5, 3, soft);
      p.rounded(12, y + 1, 7, 9, 3, soft);
      p.rect(17, y + 3, 2, 5, shade(soft, 0.86));
      p.rect(12, y + 7, 2, 2, ear);
      break;
    }
    case 'curls':
      for (const [x, down] of [
        [6, 2],
        [9, 0],
        [13, -1],
        [17, 1],
        [14, 4],
        [15, 8],
      ] as const) {
        p.oval(x, y + down, 2.6, 2.6, hair);
      }
      p.oval(18.5, y + 4, 2.6, 2.6, dark);
      p.oval(18, y + 8, 2.6, 2.6, dark);
      p.rect(8, y, 9, 4, hair);
      p.rect(8, y - 1, 2, 1, bright);
      p.rect(12, y - 2, 2, 1, bright);
      p.rect(11, y + 7, 2, 2, ear);
      break;
    case 'afro':
      p.oval(12, y + 1, 9.5, 5, hair);
      p.rounded(11, y + 1, 11, 10, 4, hair);
      p.rect(19, y + 4, 3, 5, dark);
      p.rect(8, y - 2, 6, 2, bright);
      p.rect(11, y + 7, 2, 3, ear);
      break;
    case 'headscarf':
      p.rounded(5, y - 1, 15, 6, 4, cloth);
      p.rounded(11, y + 1, 9, 13, 3, cloth);
      p.rect(5, y + 3, 1, 3, cloth);
      p.rect(7, y + 13, 7, 2, cloth);
      p.rect(8, y, 6, 1, brighter(cloth));
      p.rect(11, y + 5, 1, 7, darker(cloth));
      p.rect(18, y + 4, 2, 9, darker(cloth));
      break;
    case 'turban':
      p.rounded(4, y - 3, 16, 8, 4, cloth);
      p.rounded(12, y, 8, 9, 3, cloth);
      p.line(5, y + 2, 18, y - 1, darker(cloth));
      p.line(9, y + 4, 18, y + 5, darker(cloth));
      p.rect(8, y - 2, 6, 1, brighter(cloth));
      p.rect(12, y + 8, 2, 2, ear);
      break;
    case 'cap':
      p.rounded(11, y + 3, 8, 8, 2, hair);
      p.rect(10, y + 6, 2, 3, ear);
      p.rounded(5, y - 2, 14, 7, 4, cloth);
      p.rect(1, y + 4, 9, 2, darker(cloth));
      p.rect(10, y + 4, 9, 1, darker(cloth));
      p.rect(8, y - 1, 5, 1, brighter(cloth));
      break;
    case 'woolly hat':
      p.rounded(12, y + 3, 7, 8, 2, hair);
      p.rect(11, y + 7, 2, 2, ear);
      woollyHat(p, cloth, y);
      break;
    default: {
      const length = look.head === 'long' ? 13 : look.head === 'bob' ? 12 : 10;
      p.rounded(4, y - 1, 16, 6, 4, hair);
      p.rounded(
        look.head === 'bob' ? 10 : 12,
        y + 1,
        look.head === 'bob' ? 10 : 8,
        length,
        3,
        hair,
      );
      p.rect(5, y + 4, 4, look.head === 'side part' ? 1 : 2, hair);
      p.rect(9, y + 4, 4, 1, hair);
      p.rect(18, y + 3, 2, length - 4, dark);
      p.rect(8, y, 7, 1, bright);
      if (look.head !== 'bob') p.rect(11, y + 7, 2, 2, ear);
      if (look.head === 'bun') {
        p.rounded(12, y - 4, 8, 6, 2, hair);
        p.rect(14, y - 3, 3, 1, bright);
      }
    }
  }
  if (look.beard) {
    p.rounded(5, y + 10, 9, 4, 2, hair);
    p.rect(10, y + 8, 2, 3, hair);
    p.rect(6, y + 11, 2, 1, MOUTH);
  }
  if (look.glasses !== 'no glasses') {
    glass(p, 5, y + 6, 4, look.glasses === 'sunglasses');
    p.rect(9, y + 7, 3, 1, BLACK);
  }
}
