import { TILE_SIZE, type Facing, type Point, type Seat } from '@kwek/shared';
import { COLUMN, DANCING, SITTING } from '../avatars/sheet.ts';
import type { Labels, Tag } from './labels.ts';
import type { Office } from './office.ts';
import { Depth } from './office.ts';

const WALK = [1, 0, 2, 0];
/** Tiles from one picture of the walk to the next. Runners take longer strides. */
const STRIDE = { walking: 0.65, running: 1.05 };
/** Tiles per second; between walking and running. */
const RUNNING = 8.5;
const BEAT_MS = 260;
/** Between a seat and what stands just before or behind it, in pixels of art. */
const SEAT_DEPTH = { before: -3.5, behind: -4.5 };
/** Lifts the name of someone who works with their back to us above their screens, in pixels. */
const OVER_SCREENS = 15;
/** Greyed out while unavailable (FR-50). */
const AWAY_TINT = 0x9a9ab0;

/** Size of a frame and where the feet are in it. */
const FRAME = { width: 24, height: 32, feetX: 12, feetY: 29 };

export interface Pose {
  at: Point;
  facing: Facing;
  moving: boolean;
  dancing: boolean;
  /** Where they sit, if they do. */
  seat: Seat | null;
}

/** Someone on the map: the drawing, their shadow, the ring and their name. */
export class Avatar {
  readonly tag: Tag;
  readonly #office: Office;
  readonly #labels: Labels;
  readonly #sprite: Phaser.GameObjects.Image;
  readonly #shadow: Phaser.GameObjects.Image;
  readonly #ring: Phaser.GameObjects.Image;
  #look = -1;
  /** How far through the pictures of the walk they are, while they walk. */
  #strides = 0;
  #last: { at: Point; now: number } | null = null;

  constructor(office: Office, labels: Labels) {
    this.#office = office;
    this.#labels = labels;
    this.tag = labels.addTag();
    this.#ring = office.add.image(0, 0, 'ring').setDepth(Depth.ring).setVisible(false);
    this.#shadow = office.add.image(0, 0, 'shadow').setDepth(Depth.shadow);
    this.#sprite = office.add
      .image(0, 0, office.avatarTexture(0), 0)
      .setOrigin(FRAME.feetX / FRAME.width, FRAME.feetY / FRAME.height);
  }

  /** What we last showed; see `lookFromNumber`. */
  get look(): number {
    return this.#look;
  }

  show(look: number, online: boolean, connected: boolean, unavailable: boolean): void {
    if (look !== this.#look) {
      this.#look = look;
      this.#sprite.setTexture(this.#office.avatarTexture(look), 0);
    }
    if (unavailable) this.#sprite.setTint(AWAY_TINT);
    else this.#sprite.clearTint();
    this.#sprite.setAlpha(online ? 1 : 0.45);
    this.#shadow.setAlpha(online ? 1 : 0.45);
    this.#ring.setVisible(connected);
  }

  place({ at, facing, moving, dancing, seat }: Pose, now: number, zoom: number): void {
    const feet = seat ? seat.feet : at;
    // On whole device pixels, so that the art stays crisp.
    const x = Math.round(feet.x * TILE_SIZE * zoom) / zoom;
    let y = Math.round(feet.y * TILE_SIZE * zoom) / zoom;
    let depth = Depth.standing + y;
    let frame = COLUMN[facing];
    if (seat) {
      frame = SITTING[seat.facing];
      depth += seat.behind ? SEAT_DEPTH.behind : SEAT_DEPTH.before;
    } else if (moving) {
      frame += WALK[Math.floor(this.#stride(at, now)) % WALK.length]!;
    } else if (dancing) {
      const beat = now / BEAT_MS;
      frame = DANCING + (Math.floor(beat) % 2);
      // Up in the first half of each beat.
      if (beat % 1 < 0.5) y -= 1;
    }
    this.#last = moving ? { at, now } : null;
    this.#sprite.setFrame(frame).setPosition(x, y).setDepth(depth);
    this.#shadow.setPosition(x, feet.y * TILE_SIZE).setVisible(!seat);
    this.#ring.setPosition(x, feet.y * TILE_SIZE);
    const lift = seat?.behind && seat.screens !== null ? OVER_SCREENS : 0;
    this.#labels.placeTag(this.tag, x, feet.y * TILE_SIZE - lift);
  }

  #stride(at: Point, now: number): number {
    if (!this.#last) return (this.#strides = 0);
    const distance = Math.hypot(at.x - this.#last.at.x, at.y - this.#last.at.y);
    const speed = (distance / Math.max(1, now - this.#last.now)) * 1000;
    return (this.#strides += distance / (speed > RUNNING ? STRIDE.running : STRIDE.walking));
  }

  destroy(): void {
    this.tag.remove();
    this.#sprite.destroy();
    this.#shadow.destroy();
    this.#ring.destroy();
  }
}
