import type { DeskSetup, Facing } from '@kwek/shared';
import { h } from '../ui/dom.ts';
import sheet from './sheet.json';

/** The drawings of all decorations, things and computers, made by `tools/art/build.py`. */
export const SHEET = '/art/objects.png';

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}
export const FRAMES: ReadonlyMap<string, Frame> = new Map(
  Object.entries(sheet.frames).map(([name, [x, y, width, height]]) => [
    name,
    { x: x!, y: y!, width: width!, height: height! },
  ]),
);

export interface Part {
  frame: string;
  /** The top left corner, from the one of the desk, in pixels of art. */
  x: number;
  y: number;
}

/** What to draw for a desk, from back to front: the desk itself, the computer and the things. */
export function deskParts(view: Facing, { computer, things }: DeskSetup, on: boolean): Part[] {
  const [left, top] = sheet.margins[view] as [number, number];
  const standing = things
    .map((thing, i) => {
      const [x, y] = sheet.places[view][i] as [number, number];
      return { frame: `thing-${thing}`, x, y };
    })
    .sort((a, b) => a.y - b.y)
    .map(({ frame, x, y }) => {
      const { width, height } = FRAMES.get(frame)!;
      return { frame, x: x - Math.floor(width / 2), y: Math.max(-top, y - height + 1) };
    });
  return [
    { frame: `desk-${view}`, x: 0, y: 0 },
    { frame: `${computer}-${view}${on ? '-on' : ''}`, x: -left, y: -top },
    ...standing,
  ];
}

/** One drawing as an element, `scale` times as large. */
export function picture(frame: string, scale: number): HTMLElement {
  const { x, y, width, height } = FRAMES.get(frame)!;
  const element = h('span', { class: 'object', 'aria-hidden': 'true' });
  Object.assign(element.style, {
    width: `${width * scale}px`,
    height: `${height * scale}px`,
    backgroundPosition: `${-x * scale}px ${-y * scale}px`,
    backgroundSize: `${sheet.size[0]! * scale}px auto`,
  });
  return element;
}

/** A desk as its owner sees it, with everything on it. */
export function deskPicture(setup: DeskSetup, scale: number): HTMLElement {
  const [left, top] = sheet.margins.up as [number, number];
  const desk = FRAMES.get('desk-up')!;
  const element = h('div', { class: 'desk-picture', role: 'img', 'aria-label': 'Your desk' });
  element.style.width = `${(desk.width + 2 * left) * scale}px`;
  element.style.height = `${(desk.height + top) * scale}px`;
  for (const { frame, x, y } of deskParts('up', setup, true)) {
    const part = picture(frame, scale);
    part.style.left = `${(x + left) * scale}px`;
    part.style.top = `${(y + top) * scale}px`;
    element.append(part);
  }
  return element;
}
