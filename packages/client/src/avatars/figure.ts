import { mix, shade, WHITE, type Colour, type Picture } from './picture.ts';

/** From where we see someone. To the right is the mirror image of to the left. */
export type View = 'front' | 'back' | 'side';

/** What differs from one avatar to another. The poses below are the same for everyone. */
export interface Figure {
  skin: Colour;
  top: Colour;
  legs: Colour;
  shoes: Colour;
  /** Below the sleeve of a T-shirt we see the arm. */
  shortSleeves: boolean;
  legwear: 'long' | 'turn-ups' | 'bare' | 'skirt' | 'long skirt';
  /** What is on the body, whose top is at `y`. Not on the arms while they `dance`. */
  drawBody(p: Picture, view: View, y: number, dance: boolean): void;
  /** What hangs behind the arm, seen from the side: long hair, a tail. */
  drawBehind(p: Picture, y: number): void;
  /** The head, whose top is at `y`. */
  drawHead(p: Picture, view: View, y: number): void;
}

export type Step = 'stand' | 'a' | 'b';

const bareLegs = ({ legwear }: Figure) => legwear !== 'long' && legwear !== 'turn-ups';

/** What shows between the trousers and the shoe, over the lowest `height` rows of a leg. */
function lowerLeg(
  p: Picture,
  figure: Figure,
  [x, bottom, width, height]: [number, number, number, number],
  factor = 1,
): void {
  if (bareLegs(figure)) {
    p.rect(x, bottom - height, width, height, shade(figure.skin, factor));
  } else if (figure.legwear === 'turn-ups') {
    p.rect(x, bottom - 1, width, 1, shade(mix(figure.legs, WHITE, 0.5), factor));
  }
}

function skirt(p: Picture, figure: Figure, x: number, y: number, width: number): void {
  if (figure.legwear !== 'skirt' && figure.legwear !== 'long skirt') return;
  const height = figure.legwear === 'skirt' ? 2 : 4;
  p.rect(x + 1, y, width - 2, 1, figure.legs);
  p.rect(x, y + 1, width, height - 1, figure.legs);
  p.rect(x + width - 4, y + 1, 4, height - 1, shade(figure.legs, 0.8));
}

const sleeve = (figure: Figure, factor: number) => shade(figure.top, factor);
const forearm = (figure: Figure, factor: number) =>
  shade(figure.shortSleeves ? figure.skin : figure.top, factor);

function arm(p: Picture, f: Figure, x: number, y: number, length: number, factor: number): void {
  p.rect(x, y, 2, length, forearm(f, factor));
  p.rect(x, y, 2, 2, sleeve(f, factor));
  p.rect(x, y + length, 2, 2, shade(f.skin, factor < 1 ? 0.88 : 1));
}

export function drawUpright(p: Picture, f: Figure, view: 'front' | 'back', step: Step): void {
  const down = step === 'stand' ? 0 : 1;
  const y = 18 + down;
  // In a step one foot stands and the other is lifted; the arms swing the other way.
  const lifted = { stand: [0, 0], a: [0, 2], b: [2, 0] }[step] as [number, number];
  for (const [x, lift, factor] of [
    [8, lifted[0], 1],
    [13, lifted[1], 0.85],
  ] as const) {
    p.rect(x, 25, 3, 4 - lift, shade(f.legs, factor));
    lowerLeg(p, f, [x, 29 - lift, 3, 2], factor);
    p.rect(x, 29 - lift, 3, 2, f.shoes);
    if (view === 'front' && lift) p.rect(x, 29 - lift, 3, 1, mix(f.shoes, WHITE, 0.14));
  }
  p.rounded(7, y, 10, 9, 2, f.top);
  p.rect(14, y + 1, 3, 7, shade(f.top, 0.8));
  for (const [x, lift, factor] of [
    [5, lifted[0], 1],
    [17, lifted[1], 0.8],
  ] as const) {
    // The arm on the side of the standing foot swings to the back, so it looks shorter.
    arm(p, f, x, y + 1, step === 'stand' ? 5 : lift ? 6 : 3, factor);
  }
  f.drawBody(p, view, y, false);
  skirt(p, f, 6, 25, 12);
  f.drawHead(p, view, 5 + down);
}

/** Stride: 0 stands, -1 steps forward, 1 pushes off. */
function sideLeg(p: Picture, f: Figure, stride: number, factor: number): void {
  const legs = shade(f.legs, factor);
  const shoes = shade(f.shoes, factor < 1 ? 0.8 : 1);
  if (stride === 0) {
    p.rect(10, 25, 4, 4, legs);
    lowerLeg(p, f, [10, 29, 4, 2], factor);
    p.rect(9, 29, 5, 2, shoes);
  } else if (stride < 0) {
    p.rect(9, 25, 4, 2, legs);
    p.rect(7, 27, 4, 2, legs);
    lowerLeg(p, f, [7, 29, 4, 2], factor);
    p.rect(5, 29, 5, 2, shoes);
  } else {
    p.rect(11, 25, 4, 2, legs);
    p.rect(13, 27, 3, 2, legs);
    lowerLeg(p, f, [13, 29, 3, 2], factor);
    p.rect(14, 28, 4, 2, shoes);
  }
}

function sideArm(p: Picture, f: Figure, swing: number, y: number, factor: number): void {
  const hand = shade(f.skin, factor < 0.7 ? 0.8 : 1);
  if (swing === 0) {
    p.rect(11, y + 2, 3, 5, forearm(f, factor));
    p.rect(11, y + 2, 3, 2, sleeve(f, factor));
    p.rect(11, y + 7, 3, 2, hand);
  } else if (swing < 0) {
    p.rect(10, y + 2, 3, 3, sleeve(f, factor));
    p.rect(8, y + 4, 3, 2, forearm(f, factor));
    p.rect(6, y + 5, 2, 2, hand);
  } else {
    p.rect(12, y + 2, 3, 3, sleeve(f, factor));
    p.rect(14, y + 4, 2, 2, forearm(f, factor));
    p.rect(16, y + 5, 2, 2, hand);
  }
}

function sideBody(p: Picture, f: Figure, y: number, swing: number): void {
  p.rounded(8, y, 8, 9, 2, f.top);
  p.rect(14, y + 1, 2, 7, shade(f.top, 0.86));
  f.drawBody(p, 'side', y, false);
  f.drawBehind(p, y - 13);
  sideArm(p, f, swing, y, 0.74);
}

export function drawSideways(p: Picture, f: Figure, step: Step): void {
  const down = step === 'stand' ? 0 : 1;
  const stride = { stand: 0, a: -1, b: 1 }[step];
  sideLeg(p, f, -stride, 0.72);
  if (stride) sideArm(p, f, stride, 18 + down, 0.66);
  sideLeg(p, f, stride, 1);
  skirt(p, f, 7, 25, 10);
  sideBody(p, f, 18 + down, -stride);
  f.drawHead(p, 'side', 5 + down);
}

/**
 * On a chair: the lap in front of the body, and the feet on the floor. The feet of the picture are
 * at the line where the chair touches the floor.
 */
export function drawSitting(p: Picture, f: Figure, view: View): void {
  if (view === 'side') {
    p.rect(5, 26, 3, 3, shade(bareLegs(f) ? f.skin : f.legs, 0.72));
    sideBody(p, f, 18, 0);
    // Nothing of the body is lower than the chair.
    p.data.fill(0, 27 * 24 * 4);
    p.rect(5, 27, 3, 2, shade(bareLegs(f) ? f.skin : f.legs, 0.72));
    f.drawHead(p, 'side', 5);
    p.rect(6, 24, 3, 5, f.legs);
    lowerLeg(p, f, [6, 28, 3, f.legwear === 'long skirt' ? 0 : 2]);
    p.rect(6, 24, 9, 3, f.legs);
    p.rect(4, 28, 5, 2, f.shoes);
    p.rect(6, 23, 3, 2, f.skin);
    return;
  }
  p.rounded(7, 18, 10, view === 'front' ? 8 : 9, 2, f.top);
  p.rect(14, 19, 3, view === 'front' ? 6 : 7, shade(f.top, 0.8));
  if (view === 'back') {
    for (const [x, factor] of [
      [5, 1],
      [17, 0.8],
    ] as const) {
      p.rect(x, 19, 2, 5, forearm(f, factor));
      p.rect(x, 19, 2, 2, sleeve(f, factor));
    }
    f.drawBody(p, view, 18, false);
    f.drawHead(p, view, 5);
    return;
  }
  f.drawBody(p, view, 18, true);
  for (const [x, factor] of [
    [7, 1],
    [13, 0.85],
  ] as const) {
    const legs = shade(f.legs, factor);
    p.rounded(x, 23, 4, 5, 1, legs);
    p.rect(x, 23, 4, 2, mix(legs, [255, 255, 255], 0.14));
    lowerLeg(p, f, [x, 27, 4, 2], factor);
    p.rect(x, 27, 4, 2, f.shoes);
  }
  if (f.legwear === 'skirt' || f.legwear === 'long skirt') {
    p.rect(7, 23, 10, f.legwear === 'skirt' ? 2 : 4, f.legs);
    p.rect(14, 23, 3, f.legwear === 'skirt' ? 2 : 4, shade(f.legs, 0.8));
  }
  for (const [x, handX, factor] of [
    [5, 6, 1],
    [17, 16, 0.8],
  ] as const) {
    p.rect(x, 19, 2, 4, forearm(f, factor));
    p.rect(x, 19, 2, 2, sleeve(f, factor));
    p.rect(handX, 23, 2, 2, shade(f.skin, factor < 1 ? 0.88 : 1));
  }
  f.drawHead(p, view, 5);
}

/** One arm up and one to the side, with a leg out. The other step is the other way round. */
export function drawDancing(p: Picture, f: Figure, mirrored: boolean): void {
  p.rect(9, 26, 3, 3, f.legs);
  lowerLeg(p, f, [9, 29, 3, 2]);
  p.rect(9, 29, 3, 2, f.shoes);
  p.rect(14, 25, 3, 2, shade(f.legs, 0.85));
  p.rect(16, 26, 3, 2, shade(bareLegs(f) ? f.skin : f.legs, 0.85));
  p.rect(18, 27, 3, 2, f.shoes);
  p.rounded(7, 18, 10, 9, 2, f.top);
  p.rect(14, 19, 3, 7, shade(f.top, 0.8));
  p.rect(4, 17, 3, 3, f.top);
  p.rect(2, 13, 2, 5, forearm(f, 1));
  p.rect(2, 10, 2, 3, f.skin);
  p.rect(17, 19, 3, 2, shade(f.top, 0.8));
  p.rect(20, 20, 2, 2, shade(f.skin, 0.88));
  if (mirrored) p.flip();
  f.drawBody(p, 'front', 18, true);
  skirt(p, f, 7, 25, 11);
  f.drawHead(p, 'front', 6);
}
