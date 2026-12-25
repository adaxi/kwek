import type { Area, Place, Player, Zone } from '@kwek/shared';
import { EMOJI_MS, TILE_SIZE } from '@kwek/shared';
import { h } from '../ui/dom.ts';
import { icon } from './icons.ts';

/** From someone's feet to just above their hair, in pixels of art. */
const ABOVE_HEAD = 30;
/** How near a free desk must be, in tiles, before it says so. */
const NEAR = 1.5;

/**
 * Text on the map: ordinary elements over the canvas, so it is as sharp as all other text. The
 * layer moves with the view; a label itself only moves when what it belongs to moves.
 */
export class Labels {
  readonly element = h('div', { class: 'game-labels', 'aria-hidden': 'true' });
  /** CSS pixels per pixel of art. */
  #scale = 1;
  readonly #plates: Plate[] = [];

  constructor(zones: Iterable<Zone>) {
    for (const zone of zones) this.#plates.push(new Plate(this.element, zone));
  }

  /** `left` and `top` of the view in CSS pixels. */
  view(left: number, top: number, scale: number): void {
    this.element.style.transform = `translate(${-left}px, ${-top}px)`;
    if (scale === this.#scale) return;
    this.#scale = scale;
    for (const plate of this.#plates) plate.place(scale);
  }

  /** A name on the map that belongs to no private zone, such as the kitchen. */
  addPlace(place: Place): void {
    this.#plates.push(new Plate(this.element, { ...place, id: '', claimable: false }));
  }

  addTag(): Tag {
    return new Tag(this.element);
  }

  /** `x` and `y` of the feet in pixels of art. */
  placeTag(tag: Tag, x: number, y: number): void {
    tag.place(x * this.#scale, (y - ABOVE_HEAD) * this.#scale);
  }

  setAreas(areas: readonly Area[], selfId: string): void {
    for (const plate of this.#plates) {
      plate.setOwner(
        areas.find((area) => area.id === plate.zone.id),
        selfId,
      );
    }
  }

  /** Shows "Free desk" only where we are, because thirty of them would be noise. */
  near(x: number, y: number): void {
    for (const plate of this.#plates) {
      const { zone } = plate;
      const dx = Math.max(zone.x - x, 0, x - zone.x - zone.width);
      const dy = Math.max(zone.y - y, 0, y - zone.y - zone.height);
      plate.setNear(Math.hypot(dx, dy) < NEAR);
    }
  }
}

/**
 * A person's name with the state of their microphone, camera and screen share (FR-7, FR-13), or how
 * long they are unavailable (FR-50). Their emoji stands above it in a speech bubble (FR-69).
 */
export class Tag {
  readonly #name = h('div', { class: 'game-tag' });
  readonly #element = h('div', { class: 'game-person' }, this.#name);
  #bubble: HTMLElement | null = null;
  #bubbleTimer: ReturnType<typeof setTimeout> | undefined;
  #shown = '';
  #at = '';

  constructor(layer: HTMLElement) {
    layer.append(this.#element);
  }

  /** `minutes`: how long they are still unavailable, or null. */
  show(player: Player, self: boolean, speaking: boolean, minutes: number | null): void {
    const { displayName, media, online } = player;
    const shown = JSON.stringify([displayName, media, online, self, speaking, minutes]);
    if (shown === this.#shown) return;
    this.#shown = shown;
    const talking = speaking && media.microphone;
    this.#element.classList.toggle('is-self', self);
    this.#element.classList.toggle('is-speaking', talking);
    this.#element.classList.toggle('is-offline', !online);
    this.#element.classList.toggle('is-away', minutes !== null);
    if (minutes !== null) {
      this.#name.replaceChildren(
        icon('away'),
        h('span', {}, displayName),
        h('span', { class: 'game-away' }, `${minutes} min`),
      );
      return;
    }
    this.#name.replaceChildren(
      icon(talking ? 'speaking' : media.microphone ? 'microphone' : 'muted'),
      h('span', {}, displayName),
      ...(media.camera ? [icon('camera')] : []),
      ...(media.screen ? [icon('screen')] : []),
    );
  }

  /** For EMOJI_MS, in place of the one that is still there (FR-68). */
  say(emoji: string): void {
    clearTimeout(this.#bubbleTimer);
    this.#bubble?.remove();
    this.#bubble = h('div', { class: 'game-bubble' }, emoji);
    this.#element.prepend(this.#bubble);
    this.#bubbleTimer = setTimeout(() => this.#bubble?.remove(), EMOJI_MS);
  }

  place(x: number, y: number): void {
    const at = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    if (at === this.#at) return;
    this.#at = this.#element.style.transform = at;
  }

  remove(): void {
    clearTimeout(this.#bubbleTimer);
    this.#element.remove();
  }
}

/** The name of a meeting room, or of the person whose desk it is (FR-27, FR-29). */
class Plate {
  readonly zone: Zone;
  readonly #element = h('div', { class: 'game-plate' });
  #taken: boolean;
  #near = false;

  constructor(layer: HTMLElement, zone: Zone) {
    this.zone = zone;
    this.#taken = !zone.claimable;
    this.#element.textContent = zone.claimable ? 'Free desk' : zone.name;
    this.#element.classList.toggle('is-room', !zone.claimable);
    this.#update();
    layer.append(this.#element);
  }

  setOwner(area: Area | undefined, selfId: string): void {
    if (!this.zone.claimable) return;
    this.#taken = !!area?.ownerId;
    this.#element.textContent = area?.ownerName ?? 'Free desk';
    this.#element.classList.toggle('is-own', this.#taken && area?.ownerId === selfId);
    this.#update();
  }

  setNear(near: boolean): void {
    if (near === this.#near) return;
    this.#near = near;
    this.#update();
  }

  /** At the lower edge of the area, in front of the desk. */
  place(scale: number): void {
    const { x, y, width, height } = this.zone;
    const left = (x + width / 2) * TILE_SIZE * scale;
    const top = (y + height) * TILE_SIZE * scale;
    this.#element.style.maxWidth = `${width * TILE_SIZE * scale}px`;
    this.#element.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
  }

  #update(): void {
    this.#element.classList.toggle('is-free', !this.#taken);
    this.#element.hidden = !this.#taken && !this.#near;
  }
}
