import type { Point } from '@kwek/shared';
import type { MediaKind } from './media/local-media.ts';
import type { MediaSession } from './media/media-session.ts';
import type { Space } from './net/space.ts';

/*
 * How the parts of the browser app fit together. `app/` shows one screen at a time. Its office
 * screen creates a Space, a MediaSession, a Game in one element and a Hud in another.
 */

/** The map with everyone on it. Implemented by `game/game.ts` as `createGame`. */
export interface Game {
  /** Who is speaking right now (FR-13); a ring or mark on their avatar. */
  setSpeaking(ids: ReadonlySet<string>): void;
  /** Our avatar walks there by itself (FR-45). */
  walkTo(place: Point): void;
  /**
   * While someone decorates, the map marks where nothing can stand and shows the object where it
   * would go. Clicks and taps then go to `onPoint` and we do not walk there. Null ends it (FR-102).
   */
  decorate(
    state: Decorating | null,
    isFree: (x: number, y: number) => boolean,
    onPoint: (point: DecorationPoint) => void,
  ): void;
  destroy(): void;
}
export interface Decorating {
  /** What is about to be put down, and on which tile. */
  kind: string | null;
  aim: { x: number; y: number } | null;
  /** The decoration that was chosen in the office. */
  selected: number | null;
  /** How much of the lower part of the window is covered, in CSS pixels. We stay above that. */
  covered: number;
}
export interface DecorationPoint {
  /** The tile. */
  x: number;
  y: number;
  /** The decoration of which the drawing is there. */
  on: number | null;
  by: 'hover' | 'mouse' | 'touch';
}
export interface GameOptions {
  parent: HTMLElement;
  space: Space;
}
export type CreateGame = (options: GameOptions) => Promise<Game>;

/** Controls, video tiles, zone and area panels. Implemented by `ui/hud.ts` as `createHud`. */
export interface Hud {
  destroy(): void;
}
export interface HudOptions {
  parent: HTMLElement;
  space: Space;
  media: MediaSession;
  devices: DevicePreferences;
  /** For the administrator's area actions. */
  isAdmin: boolean;
  onSpeaking(ids: ReadonlySet<string>): void;
  walkTo: Game['walkTo'];
  decorate: Game['decorate'];
  /** Items for the menu: profile, administration, sign out. Made by `app/`. */
  menu: { label: string; onSelect(): void }[];
}
export type CreateHud = (options: HudOptions) => Hud;

export type DeviceKind = 'audioinput' | 'audiooutput' | 'videoinput';

/**
 * Remembered devices (FR-42). Implemented by `media/devices.ts`. `resolve` looks a stored device up
 * by id, then by name; without a match it returns no id, and `missing` names the device.
 */
export interface DevicePreferences {
  resolve(kind: DeviceKind): Promise<{ deviceId?: string; missing?: string }>;
  /** Null chooses the system's default. */
  choose(kind: DeviceKind, device: MediaDeviceInfo | null): void;
  /** Called after a choice, so what is on can switch at once (FR-38). */
  onChoice(listener: (kind: DeviceKind) => void): () => void;
}

/** The selector itself, for the join screen and the controls. Implemented by `ui/device-selector.ts`. */
export type CreateDeviceSelector = (options: {
  devices: DevicePreferences;
  /** Which sections to show. */
  kinds: DeviceKind[];
}) => { element: HTMLElement; destroy(): void };

/** What the join screen passes on: devices to turn on by the click on Enter (FR-3). */
export type StartWith = ReadonlySet<Exclude<MediaKind, 'screen'>>;
