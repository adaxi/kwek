/** Shorter side in CSS pixels below which a screen counts as small (P-5). */
const SMALL = 600;

/**
 * Device pixels per pixel of art: a whole number, so that every pixel of art has the same size.
 * About 3 CSS pixels, and 2 on phones.
 */
export function chooseZoom(width: number, height: number, ratio: number): number {
  const wanted = Math.min(width, height) < SMALL ? 2 : 3;
  return Math.max(1, Math.round(wanted * ratio));
}

/** How far people can zoom out and in, in CSS pixels per pixel of art (FR-71). */
const RANGE = { min: 1, max: 6 };

/** `steps` further in, or out when negative. Whole steps stay on whole device pixels. */
export function changeZoom(zoom: number, steps: number, ratio: number): number {
  const step = Math.max(1, Math.round(ratio));
  const least = Math.max(1, Math.round(RANGE.min * ratio));
  const most = Math.max(least, Math.round(RANGE.max * ratio));
  return Math.min(most, Math.max(least, zoom + steps * step));
}

/** How far to scroll for one step. A pinch on a touchpad arrives as much smaller distances. */
const STEP_DISTANCE = { scroll: 100, pinch: 25 };
/** With Shift, one click of the wheel makes everything this much larger. */
const FINE_FACTOR = 1.04;
/** After this long without scrolling, the zoom comes to rest. */
const REST_MS = 120;
/** Time in which about two thirds of the way to the wanted zoom is done. */
const EASE_MS = 85;
/** So much of a step, in device pixels, still counts as scrolled by accident. */
const ACCIDENT = 0.15;

/**
 * The zoom while someone scrolls (FR-71): it glides after the wheel, and rests on a whole number of
 * device pixels, where the drawing is sharpest. With Shift it rests wherever they stop.
 */
export class Zoom {
  /** Device pixels per pixel of art now, to draw with. */
  value = 1;
  #wanted = 1;
  #inwards = true;
  #fine = false;
  /** When they scrolled last; null at rest. */
  #scrolledAt: number | null = null;

  /** Goes there at once. */
  set(zoom: number): void {
    this.value = this.#wanted = zoom;
    this.#scrolledAt = null;
  }

  get resting(): boolean {
    return this.#scrolledAt === null && this.value === this.#wanted;
  }

  /** `distance` as in a `wheel` event, in CSS pixels: negative is inwards. */
  scroll(distance: number, by: 'wheel' | 'pinch' | 'fine', ratio: number, now: number): void {
    const step = by === 'pinch' ? STEP_DISTANCE.pinch : STEP_DISTANCE.scroll;
    // One click of a wheel is one step, however far the system says that it scrolled.
    const steps = Math.min(1, Math.max(-1, -distance / step));
    this.#inwards = steps > 0;
    this.#fine = by === 'fine';
    if (this.#fine) {
      this.#wanted = changeZoom(this.#wanted * FINE_FACTOR ** steps, 0, ratio);
    } else {
      // From between two whole numbers, the first step goes to the next one.
      const round = this.#inwards ? Math.floor : Math.ceil;
      const from = this.#scrolledAt === null ? round(this.#wanted) : this.#wanted;
      this.#wanted = changeZoom(from, steps, ratio);
    }
    this.#scrolledAt = now;
  }

  /** Lets time pass. Returns the zoom when it has just been decided where to rest, or null. */
  advance(elapsed: number, now: number): number | null {
    let rest: number | null = null;
    if (this.#scrolledAt !== null && now - this.#scrolledAt >= REST_MS) {
      this.#scrolledAt = null;
      // Onwards in the same direction, because going back would feel like a refusal.
      if (this.#fine) rest = this.#wanted;
      else if (this.#inwards) rest = Math.ceil(this.#wanted - ACCIDENT);
      else rest = Math.floor(this.#wanted + ACCIDENT);
      this.#wanted = rest;
    }
    this.value += (this.#wanted - this.value) * (1 - Math.exp(-elapsed / EASE_MS));
    if (Math.abs(this.#wanted - this.value) < 0.01) this.value = this.#wanted;
    return rest;
  }
}

const ZOOM_KEY = 'kwek.zoom';
const PRECISE_KEY = 'kwek.zoom-precise';

/** The zoom that this browser used last, for a screen with this ratio; null without one. */
export function rememberedZoom(ratio: number): number | null {
  try {
    const zoom = Number(localStorage.getItem(ZOOM_KEY)) * ratio;
    if (!(zoom > 0)) return null;
    // A whole number on another screen can be a broken one here; one that was chosen precisely stays.
    const precise = localStorage.getItem(PRECISE_KEY) !== null;
    return changeZoom(precise ? zoom : Math.round(zoom), 0, ratio);
  } catch {
    return null;
  }
}

export function rememberZoom(zoom: number, ratio: number): void {
  try {
    localStorage.setItem(ZOOM_KEY, String(zoom / ratio));
    if (Number.isInteger(zoom)) localStorage.removeItem(PRECISE_KEY);
    else localStorage.setItem(PRECISE_KEY, 'yes');
  } catch {
    // Without storage it lasts until the page closes.
  }
}

/**
 * Where the view starts on one axis, all in device pixels: `focus` in the middle, without showing
 * anything outside the map. A map that is smaller than the view is centred.
 */
export function viewStart(focus: number, view: number, map: number): number {
  if (map <= view) return -Math.floor((view - map) / 2);
  return Math.max(0, Math.min(map - view, Math.round(focus - view / 2)));
}
