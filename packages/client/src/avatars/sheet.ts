import { isPerson, lookFromNumber, READY_MADE, type Facing, type Look } from '@kwek/shared';
import {
  drawDancing,
  drawSideways,
  drawSitting,
  drawUpright,
  type Step,
  type View,
} from './figure.ts';
import { personFigure } from './person.ts';
import { Picture } from './picture.ts';
import { drawGhost, unusualFigure } from './unusual.ts';

/** Per direction the sheet has: standing, step A, step B. Then follow sitting and dancing. */
export const COLUMN: Record<Facing, number> = { down: 0, left: 3, right: 6, up: 9 };
export const SITTING: Record<Facing, number> = { down: 12, left: 13, right: 14, up: 15 };
export const DANCING = 16;
export const FRAMES = 18;

const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up'];
const VIEWS: Record<Facing, View> = { down: 'front', left: 'side', right: 'side', up: 'back' };
const STEPS: readonly Step[] = ['stand', 'a', 'b'];

/** An avatar as the server sent it. One that this page does not know yet becomes the first. */
export const knownLook = (number: number): Look => lookFromNumber(number) ?? READY_MADE[0]!;

/** One picture of an avatar; `frame` is its place in the sheet. */
export function drawFrame(look: Look, frame: number): Picture {
  const p = new Picture();
  const sitting = frame >= SITTING.down;
  const facing = FACINGS[sitting ? frame - SITTING.down : Math.floor(frame / 3)];
  if (frame >= DANCING) {
    const mirrored = frame > DANCING;
    if (look.kind === 'ghost') {
      drawGhost(p, look, 'front', 2, true);
      if (mirrored) p.flip();
    } else {
      drawDancing(p, isPerson(look) ? personFigure(look) : unusualFigure(look), mirrored);
    }
    return p.outline();
  }
  const view = VIEWS[facing!];
  const step = sitting ? 'stand' : STEPS[frame % 3]!;
  if (look.kind === 'ghost') {
    drawGhost(p, look, view, sitting ? 0 : { stand: 1, a: 2, b: 0 }[step]);
  } else {
    const figure = isPerson(look) ? personFigure(look) : unusualFigure(look);
    if (sitting) drawSitting(p, figure, view);
    else if (view === 'side') drawSideways(p, figure, step);
    else drawUpright(p, figure, view, step);
  }
  if (facing === 'right') p.flip();
  return p.outline();
}

export function paint(canvas: HTMLCanvasElement, pictures: Picture[]): void {
  const { WIDTH, HEIGHT } = Picture;
  canvas.width = WIDTH * pictures.length;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return;
  pictures.forEach((picture, i) =>
    context.putImageData(new ImageData(picture.data, WIDTH, HEIGHT), i * WIDTH, 0),
  );
}

/** All pictures of an avatar next to each other. */
export function drawSheet(look: Look): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  paint(
    canvas,
    Array.from({ length: FRAMES }, (_, frame) => drawFrame(look, frame)),
  );
  return canvas;
}
