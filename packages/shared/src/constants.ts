/** Movement runs in fixed steps, so that the browser and the server compute the same position. */
export const STEP_MS = 1000 / 30;
/** Walking speed in tiles per second (FR-52). */
export const SPEED = 6;
/** Running takes this many steps at once, so it can never pass through anything (FR-53). */
export const RUN_FACTOR = 2;
export const TILE_SIZE = 16;

/** FR-10: people connect within 3 tiles and disconnect beyond 4. */
export const CONNECT_DISTANCE = 3;
export const DISCONNECT_DISTANCE = 4;

export const MAX_PEOPLE = 30;
export const MAX_CAMERAS = 9;
/** FR-9: how long a lost connection keeps its place on the map. */
export const RESUME_MS = 30_000;
/** FR-8: how long people still see someone whose connection was lost. */
export const GONE_AFTER_MS = 10_000;
/** FR-30: how long a removed person stays out. */
export const BLOCK_MS = 10 * 60_000;

/** FR-46: a forgotten dance does not keep every screen drawing. */
export const DANCE_MS = 60_000;
/** FR-68: how long an emoji stays above someone's head. */
export const EMOJI_MS = 5000;
/** FR-131: how long to wait before waving at the same person again. */
export const WAVE_PAUSE_MS = 10_000;
/** FR-47: how long someone can be unavailable, shortest first. */
export const UNAVAILABLE_MINUTES = [15, 30, 60] as const;
export const DEFAULT_TIME_ZONE = 'Europe/Brussels';

export const MAX_DISPLAY_NAME = 24;
export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;
export const USERNAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,31}$/;
