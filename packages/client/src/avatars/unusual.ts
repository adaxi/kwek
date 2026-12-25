import type { Kind, UnusualLook } from '@kwek/shared';
import type { Figure, View } from './figure.ts';
import { BLACK, mix, shade, WHITE, type Colour, type Picture } from './picture.ts';

const EYE: Colour = [48, 36, 52];
const PINK: Colour = [240, 150, 160];
const GOLD: Colour = [250, 210, 110];
const RED: Colour = [236, 96, 90];
const SCREEN: Colour = [44, 48, 70];
const BEAK: Colour = [246, 170, 60];

/** The main and the second colour, with their name. The first is how most people know them. */
export const UNUSUAL_COLOURS: Record<Kind, readonly [string, Colour, Colour][]> = {
  ghost: [
    ['white', [246, 246, 252], [206, 212, 236]],
    ['blue', [196, 226, 250], [150, 186, 226]],
    ['pink', [250, 208, 222], [226, 160, 186]],
    ['green', [204, 240, 204], [150, 204, 160]],
  ],
  alien: [
    ['green', [140, 206, 110], [150, 160, 190]],
    ['blue', [120, 190, 220], [220, 150, 90]],
    ['purple', [190, 140, 220], [90, 170, 150]],
    ['pink', [240, 150, 170], [90, 100, 160]],
  ],
  robot: [
    ['grey', [176, 188, 204], [96, 230, 230]],
    ['yellow', [240, 180, 80], [120, 240, 160]],
    ['red', [224, 110, 100], [250, 230, 120]],
    ['dark blue', [96, 106, 136], [250, 130, 190]],
  ],
  panda: [
    ['black', WHITE, BLACK],
    ['brown', WHITE, [150, 78, 54]],
  ],
  cat: [
    ['orange', [240, 160, 84], [206, 112, 56]],
    ['black', [72, 66, 82], [52, 46, 62]],
    ['grey', [160, 164, 178], [118, 122, 140]],
    ['white', WHITE, [226, 200, 170]],
  ],
  dog: [
    ['brown', [206, 150, 96], [130, 82, 56]],
    ['white', WHITE, [90, 74, 76]],
    ['blond', [232, 196, 130], [200, 150, 86]],
    ['black', [90, 72, 72], [62, 48, 54]],
  ],
  fox: [
    ['orange', [234, 124, 62], BLACK],
    ['white', [236, 240, 248], [150, 164, 190]],
    ['grey', [128, 120, 136], BLACK],
  ],
  rabbit: [
    ['white', [236, 230, 226], PINK],
    ['brown', [170, 130, 104], PINK],
    ['grey', [150, 154, 168], PINK],
    ['black', [70, 64, 78], PINK],
  ],
  frog: [
    ['green', [120, 190, 90], [220, 236, 160]],
    ['blue', [90, 170, 200], [210, 236, 240]],
    ['orange', [236, 130, 80], [250, 220, 160]],
  ],
  penguin: [
    ['dark blue', [62, 70, 98], WHITE],
    ['blue', [84, 130, 190], WHITE],
    ['purple', [150, 110, 160], WHITE],
  ],
  unicorn: [
    ['pink', WHITE, [230, 130, 190]],
    ['blue', WHITE, [110, 170, 230]],
    ['purple', [206, 190, 236], GOLD],
    ['black', [80, 72, 100], [150, 220, 220]],
  ],
  dinosaur: [
    ['green', [110, 180, 120], [246, 180, 80]],
    ['blue', [120, 160, 220], [250, 220, 120]],
    ['pink', [220, 130, 160], [150, 110, 190]],
    ['orange', [236, 150, 80], [120, 80, 90]],
  ],
};

interface Creature {
  kind: Kind;
  a: Colour;
  b: Colour;
}

const isDark = (colour: Colour) => colour[0] + colour[1] + colour[2] < 260;

/** All but the ghost, which has no arms and legs. */
export function unusualFigure({ kind, colour }: UnusualLook): Figure {
  const [, a, b] = UNUSUAL_COLOURS[kind][colour]!;
  const creature: Creature = { kind, a, b };
  const top = kind === 'panda' || kind === 'alien' ? b : a;
  const shoes: Partial<Record<Kind, Colour>> = {
    penguin: BEAK,
    panda: b,
    fox: b,
    alien: shade(b, 0.6),
    robot: shade(a, 0.6),
    unicorn: b,
  };
  return {
    skin: kind === 'panda' || kind === 'fox' ? b : a,
    top,
    legs: shade(top, 0.92),
    shoes: shoes[kind] ?? shade(a, 0.8),
    shortSleeves: false,
    legwear: 'long',
    drawBody: (p, view, y) => drawBody(p, creature, view, y),
    drawBehind: (p, y) => tailSide(p, creature, y + 13),
    drawHead: (p, view, y) => {
      if (view === 'front') headFront(p, creature, y);
      else if (view === 'back') headBack(p, creature, y);
      else headSide(p, creature, y);
    },
  };
}

function drawBody(p: Picture, { kind, a, b }: Creature, view: View, y: number): void {
  if (kind === 'alien') {
    p.rect(view === 'side' ? 8 : 7, y + 6, view === 'side' ? 8 : 10, 1, shade(b, 0.7));
    if (view === 'front') p.rect(11, y + 2, 2, 2, GOLD);
    return;
  }
  if (view === 'back') return tailBack(p, { kind, a, b }, y);
  if (kind === 'robot') {
    if (view === 'side') return;
    p.rect(9, y + 3, 6, 3, SCREEN);
    p.dot(10, y + 4, RED);
    p.dot(12, y + 4, GOLD);
    p.dot(14, y + 4, b);
    return;
  }
  const belly = {
    panda: WHITE,
    penguin: WHITE,
    fox: WHITE,
    frog: b,
    dinosaur: mix(a, WHITE, 0.5),
  } as Partial<Record<Kind, Colour>>;
  const colour = belly[kind] ?? mix(a, WHITE, 0.6);
  if (view === 'side') p.rect(8, y + 2, 2, 5, colour);
  else p.rounded(9, y + 2, 6, 6, 2, colour);
}

function tailSide(p: Picture, { kind, a, b }: Creature, y: number): void {
  if (kind === 'cat') {
    p.rect(16, y + 6, 3, 2, a);
    p.rect(18, y + 1, 2, 6, a);
    p.rect(18, y + 1, 2, 2, b);
  } else if (kind === 'fox') {
    p.rounded(15, y + 3, 6, 5, 2, a);
    p.rect(19, y + 3, 2, 4, WHITE);
  } else if (kind === 'dinosaur') {
    p.rect(16, y + 5, 3, 3, a);
    p.rect(18, y + 6, 3, 2, a);
    p.rect(16, y + 1, 1, 2, b);
    p.rect(17, y + 4, 1, 1, b);
  } else if (kind === 'dog') {
    p.rect(16, y + 4, 2, 2, a);
    p.rect(17, y + 2, 2, 3, b);
  } else if (kind === 'unicorn') {
    p.rounded(16, y + 3, 3, 6, 1, b);
  } else if (kind === 'rabbit' || kind === 'panda') {
    p.rounded(15, y + 5, 3, 3, 1, WHITE);
  }
}

function tailBack(p: Picture, { kind, a, b }: Creature, y: number): void {
  if (kind === 'cat') {
    p.rect(11, y + 3, 2, 6, b);
  } else if (kind === 'fox') {
    p.rounded(9, y + 2, 6, 7, 2, shade(a, 0.86));
    p.rect(10, y + 6, 4, 2, WHITE);
  } else if (kind === 'dinosaur') {
    for (const row of [0, 3, 6]) p.rect(11, y + row, 2, 2, b);
  } else if (kind === 'dog') {
    p.rect(11, y + 4, 2, 4, b);
  } else if (kind === 'unicorn') {
    p.rounded(10, y + 2, 4, 7, 1, b);
  } else if (kind === 'rabbit' || kind === 'panda') {
    p.rounded(10, y + 4, 4, 4, 1, WHITE);
  } else if (kind === 'robot') {
    p.rect(9, y + 2, 6, 4, shade(a, 0.7));
  }
}

/** Pointed ears of 4 pixels wide. */
function ears(p: Picture, y: number, colour: Colour, inner: Colour | null, tip = colour): void {
  for (const [x, right] of [
    [5, false],
    [15, true],
  ] as const) {
    for (let row = 0; row < 4; row++) {
      const width = row + 1;
      p.rect(right ? x + 4 - width : x, y - 3 + row, width, 1, row < 2 ? tip : colour);
    }
    if (inner) p.rect(x + (right ? 2 : 1), y, 1, 2, inner);
  }
}

/** What stands on the head, which looks nearly the same from the front and the back. */
function onTop(p: Picture, { kind, a, b }: Creature, y: number, front: boolean): void {
  switch (kind) {
    case 'rabbit':
      for (const x of [7, 14]) {
        p.rounded(x, y - 5, 3, 9, 1, a);
        if (front) p.rect(x + 1, y - 3, 1, 5, b);
      }
      break;
    case 'dinosaur':
      for (const x of front ? [8, 11, 14] : [11]) {
        p.rect(x, y - 2, 2, 3, b);
        p.rect(x, y - 3, 1, 1, b);
      }
      break;
    case 'cat':
      ears(p, y, a, front ? PINK : null);
      break;
    case 'fox':
      ears(p, y, a, front ? WHITE : null, b);
      break;
    case 'unicorn':
      ears(p, y + 1, a, front ? PINK : null);
      break;
    case 'panda':
      p.oval(6, y + 0.5, 2.6, 2.6, b);
      p.oval(17, y + 0.5, 2.6, 2.6, b);
      break;
    case 'frog':
      p.oval(7.5, y + 0.5, 3, 3, a);
      p.oval(15.5, y + 0.5, 3, 3, a);
      break;
    case 'alien':
      for (const x of [7, 16]) {
        p.rect(x, y - 3, 1, 4, shade(a, 0.84));
        p.rect(x < 12 ? x - 1 : x, y - 4, 2, 2, GOLD);
      }
      break;
    case 'robot':
      p.rect(11, y - 3, 1, 4, shade(a, 0.7));
      p.rect(10, y - 4, 3, 2, RED);
      p.rect(3, y + 5, 2, 4, shade(a, 0.7));
      p.rect(19, y + 5, 2, 4, shade(a, 0.6));
  }
}

function skull(p: Picture, { kind, a }: Creature, y: number): void {
  if (kind === 'alien') {
    p.rounded(4, y, 16, 10, 5, a);
    p.rounded(6, y + 4, 12, 9, 4, a);
    return;
  }
  p.rounded(5, y, 14, 13, kind === 'robot' ? 2 : 4, a);
  p.rect(17, y + 4, 2, 6, shade(a, 0.84));
}

function headFront(p: Picture, creature: Creature, y: number): void {
  const { kind, a, b } = creature;
  const pale = mix(a, WHITE, 0.65);
  const eye = isDark(a) ? ([250, 240, 220] as const) : EYE;
  onTop(p, creature, y, true);
  skull(p, creature, y);
  if (!['alien', 'robot', 'panda', 'frog'].includes(kind) && kind !== 'penguin') {
    for (const x of [9, 14])
      p.rect(x, y + 6, 1, 3, kind === 'cat' && isDark(a) ? [120, 210, 120] : eye);
  }
  switch (kind) {
    case 'alien':
      for (const x of [7, 13]) {
        p.rounded(x, y + 5, 4, 5, 1, BLACK);
        p.dot(x + 1, y + 6, WHITE);
      }
      p.rect(11, y + 11, 2, 1, shade(a, 0.6));
      break;
    case 'robot':
      p.rounded(7, y + 3, 10, 8, 1, SCREEN);
      for (const x of [9, 13]) p.rect(x, y + 5, 2, 2, b);
      p.rect(9, y + 9, 6, 1, b);
      break;
    case 'panda':
      for (const x of [7, 13]) {
        p.rounded(x, y + 5, 4, 5, 1, b);
        p.rect(x + (x < 12 ? 2 : 1), y + 6, 1, 2, WHITE);
      }
      p.rect(11, y + 10, 2, 1, BLACK);
      break;
    case 'cat':
      for (const x of [9, 11, 13]) p.rect(x, y, 1, 3, b);
      p.rounded(9, y + 9, 6, 3, 1, pale);
      p.rect(11, y + 9, 2, 1, PINK);
      for (const x of [5, 17]) p.rect(x, y + 9, 2, 1, b);
      break;
    case 'dog':
      p.rounded(3, y + 1, 4, 9, 1, b);
      p.rounded(17, y + 1, 4, 9, 1, shade(b, 0.85));
      p.rounded(9, y + 8, 6, 5, 2, pale);
      p.rect(11, y + 8, 2, 2, BLACK);
      p.rect(11, y + 11, 2, 1, PINK);
      break;
    case 'fox':
      p.rounded(5, y + 8, 5, 5, 2, WHITE);
      p.rounded(14, y + 8, 5, 5, 2, WHITE);
      p.rect(9, y + 10, 6, 3, WHITE);
      p.rect(11, y + 10, 2, 1, BLACK);
      break;
    case 'rabbit':
      p.rect(11, y + 9, 2, 1, PINK);
      p.rect(11, y + 11, 2, 2, WHITE);
      for (const x of [7, 16]) p.dot(x, y + 10, PINK);
      break;
    case 'frog':
      for (const x of [7, 15]) {
        p.rect(x - 1, y - 1, 3, 3, WHITE);
        p.rect(x, y, 1, 2, BLACK);
      }
      p.rect(8, y + 8, 8, 1, shade(a, 0.55));
      for (const x of [7, 16]) p.dot(x, y + 7, shade(a, 0.55));
      p.rounded(7, y + 9, 10, 4, 2, b);
      break;
    case 'penguin':
      p.rounded(7, y + 4, 5, 8, 2, b);
      p.rounded(12, y + 4, 5, 8, 2, b);
      for (const x of [9, 14]) p.rect(x, y + 6, 1, 3, EYE);
      p.rect(10, y + 9, 4, 2, BEAK);
      p.rect(11, y + 11, 2, 1, shade(BEAK, 0.8));
      break;
    case 'unicorn':
      p.dot(11, y - 4, GOLD);
      p.rect(11, y - 3, 2, 3, GOLD);
      p.rounded(7, y - 1, 8, 4, 2, b);
      p.rect(4, y + 3, 2, 9, b);
      p.rect(18, y + 3, 2, 9, shade(b, 0.8));
      p.rounded(8, y + 9, 8, 4, 2, mix(a, PINK, 0.35));
      for (const x of [10, 13]) p.dot(x, y + 10, shade(PINK, 0.6));
      break;
    case 'dinosaur':
      p.rounded(7, y + 8, 10, 5, 2, mix(a, WHITE, 0.3));
      for (const x of [10, 13]) {
        p.dot(x, y + 9, shade(a, 0.5));
        p.dot(x, y + 12, WHITE);
      }
      p.rect(9, y + 11, 6, 1, shade(a, 0.5));
  }
}

function headBack(p: Picture, creature: Creature, y: number): void {
  const { kind, a, b } = creature;
  onTop(p, creature, y, false);
  skull(p, creature, y);
  if (kind === 'cat') for (const x of [8, 11, 14]) p.rect(x, y, 1, 5, b);
  if (kind === 'dog') {
    p.rounded(3, y + 1, 4, 9, 1, b);
    p.rounded(17, y + 1, 4, 9, 1, shade(b, 0.85));
  }
  if (kind === 'robot') p.rect(8, y + 4, 8, 5, shade(a, 0.84));
  if (kind === 'unicorn') {
    p.rect(11, y - 3, 2, 3, GOLD);
    p.rounded(9, y - 1, 6, 14, 2, b);
    p.rect(13, y + 1, 2, 11, shade(b, 0.8));
  }
  if (kind === 'dinosaur') for (const row of [2, 6, 10]) p.rect(11, y + row, 2, 2, b);
}

/** Looking to the left. */
function headSide(p: Picture, creature: Creature, y: number): void {
  const { kind, a, b } = creature;
  const dark = shade(a, 0.84);
  const pale = mix(a, WHITE, 0.65);
  const eye = (colour: Colour = isDark(a) ? [250, 240, 220] : EYE) =>
    p.rect(8, y + 6, 1, 3, colour);

  // One ear or antenna is behind the head.
  if (kind === 'rabbit') {
    p.rounded(9, y - 4, 3, 8, 1, dark);
    p.rounded(13, y - 5, 3, 9, 1, a);
    p.rect(14, y - 3, 1, 4, b);
  } else if (kind === 'cat' || kind === 'fox' || kind === 'unicorn') {
    const top = kind === 'unicorn' ? y + 1 : y;
    for (let row = 0; row < 4; row++) {
      const colour = kind === 'fox' && row < 2 ? b : a;
      p.rect(8, top - 2 + row, Math.min(3, row + 1), 1, dark);
      p.rect(12, top - 3 + row, row + 1, 1, colour);
    }
  } else if (kind === 'panda') {
    p.oval(13, y + 0.5, 2.6, 2.6, b);
  } else if (kind === 'frog') {
    p.oval(9, y + 0.5, 3, 3, a);
  } else if (kind === 'dinosaur') {
    for (const x of [10, 14]) {
      p.rect(x, y - 2, 2, 3, b);
      p.rect(x + 1, y - 3, 1, 1, b);
    }
    p.rect(18, y + 3, 2, 2, b);
    p.rect(18, y + 8, 2, 2, b);
  } else if (kind === 'alien') {
    p.rect(9, y - 3, 1, 4, dark);
    p.rect(8, y - 4, 2, 2, GOLD);
    p.rect(14, y - 3, 1, 4, dark);
    p.rect(14, y - 4, 2, 2, GOLD);
  } else if (kind === 'robot') {
    p.rect(11, y - 3, 1, 4, shade(a, 0.7));
    p.rect(10, y - 4, 3, 2, RED);
  }
  skull(p, creature, y);

  switch (kind) {
    case 'alien':
      p.rounded(5, y + 5, 4, 5, 1, BLACK);
      p.dot(6, y + 6, WHITE);
      p.rect(7, y + 11, 2, 1, shade(a, 0.6));
      break;
    case 'robot':
      p.rect(5, y + 3, 5, 8, SCREEN);
      p.rect(6, y + 5, 2, 2, b);
      p.rect(5, y + 9, 3, 1, b);
      p.rounded(12, y + 5, 4, 4, 1, shade(a, 0.7));
      break;
    case 'panda':
      p.rounded(6, y + 5, 4, 5, 1, b);
      p.rect(7, y + 6, 1, 2, WHITE);
      p.rect(4, y + 9, 2, 3, a);
      p.rect(4, y + 9, 1, 1, BLACK);
      break;
    case 'cat':
      for (const x of [9, 12, 15]) p.rect(x, y, 1, 3, b);
      eye(isDark(a) ? [120, 210, 120] : EYE);
      p.rect(4, y + 9, 4, 3, pale);
      p.rect(4, y + 9, 1, 1, PINK);
      p.rect(12, y + 9, 3, 1, b);
      break;
    case 'dog':
      eye();
      p.rounded(2, y + 8, 7, 4, 1, pale);
      p.rect(2, y + 8, 2, 2, BLACK);
      p.rounded(12, y + 1, 5, 10, 1, b);
      break;
    case 'fox':
      eye();
      p.rect(3, y + 9, 3, 2, a);
      p.rounded(4, y + 10, 9, 3, 1, WHITE);
      p.rect(2, y + 9, 2, 1, BLACK);
      break;
    case 'rabbit':
      eye();
      p.rect(4, y + 9, 1, 2, PINK);
      p.rect(9, y + 10, 2, 1, PINK);
      p.rect(5, y + 12, 1, 1, WHITE);
      break;
    case 'frog':
      p.rect(7, y - 1, 3, 3, WHITE);
      p.rect(7, y, 1, 2, BLACK);
      p.rounded(4, y + 8, 9, 5, 2, b);
      p.rect(4, y + 8, 9, 1, shade(a, 0.55));
      break;
    case 'penguin':
      p.rounded(5, y + 4, 6, 8, 2, b);
      eye(EYE);
      p.rect(2, y + 8, 4, 2, BEAK);
      p.rect(3, y + 10, 3, 1, shade(BEAK, 0.8));
      break;
    case 'unicorn':
      p.rect(7, y - 4, 1, 2, GOLD);
      p.rect(7, y - 2, 2, 3, GOLD);
      p.rounded(10, y - 1, 9, 4, 2, b);
      p.rounded(15, y, 5, 14, 2, b);
      p.rect(18, y + 3, 2, 10, shade(b, 0.8));
      eye();
      p.rounded(3, y + 8, 6, 5, 2, mix(a, PINK, 0.35));
      p.dot(4, y + 9, shade(PINK, 0.6));
      break;
    case 'dinosaur':
      eye();
      p.rounded(2, y + 7, 8, 5, 2, mix(a, WHITE, 0.3));
      p.dot(3, y + 8, shade(a, 0.5));
      p.rect(3, y + 10, 6, 1, shade(a, 0.5));
      p.dot(5, y + 11, WHITE);
  }
}

/** Floats `lift` pixels higher or lower. With an arm up while dancing. */
export function drawGhost(
  p: Picture,
  { kind, colour }: UnusualLook,
  view: View,
  lift: number,
  dance = false,
): void {
  const [, a, b] = UNUSUAL_COLOURS[kind][colour]!;
  const y = 6 - lift;
  p.rounded(5, y, 14, 18, 6, a);
  p.rect(5, y + 10, 14, 11, a);
  p.rect(16, y + 5, 3, 16, b);
  for (const x of [5, 10, 15]) p.rect(x, y + 21, x === 15 ? 4 : 3, 2, x === 15 ? b : a);
  if (view === 'side') {
    p.rounded(11, y + 12, 3, 4, 1, b);
  } else {
    p.rect(3, y + (dance ? 7 : 11), 2, 4, a);
    p.rect(19, y + 11, 2, 4, b);
  }
  if (view === 'back') return;
  for (const x of view === 'front' ? [9, 13] : [6, 10]) {
    p.rect(x, y + 6, 2, 4, BLACK);
    p.dot(x, y + 6, WHITE);
  }
  p.rect(view === 'front' ? 11 : 8, y + 12, 2, 2, BLACK);
  for (const x of view === 'front' ? [8, 15] : [12]) p.dot(x, y + 11, PINK);
}
