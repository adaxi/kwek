export type Colour = readonly [number, number, number];

export const WHITE: Colour = [250, 248, 244];
export const BLACK: Colour = [52, 46, 58];
const LINE: Colour = [58, 50, 52];

export const shade = (colour: Colour, factor: number): Colour =>
  mapColour((i) => colour[i]! * factor);
export const mix = (a: Colour, b: Colour, amount: number): Colour =>
  mapColour((i) => a[i]! * (1 - amount) + b[i]! * amount);

function mapColour(value: (index: number) => number): Colour {
  const part = (i: number) => Math.max(0, Math.min(255, Math.floor(value(i))));
  return [part(0), part(1), part(2)];
}

/** How far each row of a rounded corner is set in, for a radius of 0 to 6. */
const CORNERS = [[], [1], [1], [2, 1], [3, 1, 1], [3, 2, 1], [4, 3, 2, 1]];

/** Pixel art of 24 × 32, without the smooth edges that a canvas gives. */
export class Picture {
  static readonly WIDTH = 24;
  static readonly HEIGHT = 32;
  data = new Uint8ClampedArray(Picture.WIDTH * Picture.HEIGHT * 4);

  dot(x: number, y: number, [r, g, b]: Colour): void {
    if (x < 0 || y < 0 || x >= Picture.WIDTH || y >= Picture.HEIGHT) return;
    this.data.set([r, g, b, 255], (y * Picture.WIDTH + x) * 4);
  }

  rect(x: number, y: number, width: number, height: number, colour: Colour): void {
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) this.dot(column, row, colour);
    }
  }

  rounded(x: number, y: number, width: number, height: number, radius: number, c: Colour): void {
    const corner = CORNERS[Math.min(radius, Math.floor(Math.min(width, height) / 2))]!;
    for (let row = 0; row < height; row++) {
      const inset = corner[Math.min(row, height - 1 - row)] ?? 0;
      this.rect(x + inset, y + row, width - 2 * inset, 1, c);
    }
  }

  oval(x: number, y: number, radiusX: number, radiusY: number, colour: Colour): void {
    for (let row = Math.ceil(y - radiusY); row <= y + radiusY; row++) {
      const half = radiusX * Math.sqrt(Math.max(0, 1 - ((row - y) / (radiusY + 0.4)) ** 2));
      for (let column = Math.ceil(x - half); column <= x + half; column++) {
        this.dot(column, row, colour);
      }
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, colour: Colour): void {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= steps; i++) {
      const at = i / steps;
      this.dot(Math.round(x1 + (x2 - x1) * at), Math.round(y1 + (y2 - y1) * at), colour);
    }
  }

  /** Left becomes right. */
  flip(): this {
    const before = this.data.slice();
    for (let i = 0; i < Picture.WIDTH * Picture.HEIGHT; i++) {
      const column = i % Picture.WIDTH;
      const from = i - column + Picture.WIDTH - 1 - column;
      this.data.set(before.subarray(from * 4, from * 4 + 4), i * 4);
    }
    return this;
  }

  /** A line of one pixel around everything that is drawn. */
  outline(): this {
    const drawn = this.data.slice();
    const filled = (x: number, y: number) =>
      x >= 0 &&
      y >= 0 &&
      x < Picture.WIDTH &&
      y < Picture.HEIGHT &&
      drawn[(y * Picture.WIDTH + x) * 4 + 3]! > 0;
    for (let y = 0; y < Picture.HEIGHT; y++) {
      for (let x = 0; x < Picture.WIDTH; x++) {
        if (filled(x, y)) continue;
        if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) {
          this.dot(x, y, LINE);
        }
      }
    }
    return this;
  }
}
