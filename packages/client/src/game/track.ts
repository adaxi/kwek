import type { Facing, Point } from '@kwek/shared';

/** Others are drawn this far in the past, so there is nearly always a next position to move to. */
export const DELAY_MS = 100;
/** The server sends positions 15 times per second while someone moves (P-2). */
const INTERVAL_MS = 1000 / 15;
/** Beyond this many tiles it is a jump, not a walk. */
const SNAP = 3;
/** Keeps the legs moving when the next position is a little late. */
const GRACE_MS = 80;

interface Sample extends Point {
  at: number;
  facing: Facing;
}

/** Someone else's movement, drawn smoothly between the positions that arrived. */
export class Track {
  #samples: Sample[];
  #movingUntil = -Infinity;

  constructor(at: Point, facing: Facing) {
    this.#samples = [{ x: at.x, y: at.y, facing, at: 0 }];
  }

  push(to: Point, facing: Facing, now: number): void {
    // Also when nothing is drawn, so a hidden page does not collect positions.
    this.#forget(now - DELAY_MS);
    const last = this.#samples.at(-1)!;
    const sample = { x: to.x, y: to.y, facing, at: now };
    const distance = Math.hypot(to.x - last.x, to.y - last.y);
    if (distance > SNAP) {
      this.#samples = [sample];
      this.#movingUntil = -Infinity;
      return;
    }
    // After standing still the last position is old; they only just left it.
    if (now - last.at > 2 * INTERVAL_MS) this.#samples.push({ ...last, at: now - INTERVAL_MS });
    this.#samples.push(sample);
    if (distance > 0) this.#movingUntil = now + DELAY_MS + GRACE_MS;
  }

  /** Where to draw them at `now`. `active` while that can still change. */
  at(now: number): Point & { facing: Facing; moving: boolean; active: boolean } {
    const time = now - DELAY_MS;
    this.#forget(time);
    const from = this.#samples[0]!;
    const to = this.#samples[1];
    const moving = now < this.#movingUntil;
    if (!to) return { x: from.x, y: from.y, facing: from.facing, moving, active: moving };
    const part = Math.max(0, Math.min(1, (time - from.at) / (to.at - from.at)));
    return {
      x: from.x + (to.x - from.x) * part,
      y: from.y + (to.y - from.y) * part,
      facing: to.facing,
      moving,
      active: true,
    };
  }

  #forget(time: number): void {
    while (this.#samples[1] && this.#samples[1].at <= time) this.#samples.shift();
  }
}
