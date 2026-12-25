import { UNAVAILABLE_MINUTES } from './constants.ts';
import type { Axis, Facing } from './movement.ts';
import {
  DECORATIONS,
  GROUPS,
  toDeskSetup,
  type Decoration,
  type DeskSetup,
  type Group,
} from './objects.ts';

/** Messages on the WebSocket `/ws`, which needs a session cookie. */

export interface MediaState {
  microphone: boolean;
  camera: boolean;
  screen: boolean;
}

export interface Player {
  id: string;
  displayName: string;
  avatar: number;
  x: number;
  y: number;
  facing: Facing;
  /** What they say they are sending. Shown to everyone; it gives no access (FR-13). */
  media: MediaState;
  /** False for a few seconds after someone's connection was lost. */
  online: boolean;
  dancing: boolean;
  /** Milliseconds until they are available again; null when they are (FR-47). */
  unavailableMs: number | null;
}

export interface Area {
  /** Zone id of a claimable zone. */
  id: string;
  ownerId: string | null;
  /** Also known when the owner is offline (FR-29). */
  ownerName: string | null;
  /** What the owner has on it. Without this it looks as it does on the map (FR-109). */
  setup?: DeskSetup;
}

/** Someone who is kept out of the receiver's own area (FR-30). */
export interface Block {
  personId: string;
  displayName: string;
  /** Milliseconds from now, so clocks need not agree. */
  remainingMs: number;
}

export type ToServer =
  /** Always first. `browserId` is kept in local storage, `instanceId` only in memory. */
  | { type: 'hello'; browserId: string; instanceId: string }
  /** After `occupied`: use Kwek here instead. */
  | { type: 'takeover' }
  /** One step of STEP_MS. `seq` goes up by one for each. Zeros mean: stopped. */
  | { type: 'input'; seq: number; dx: Axis; dy: Axis; run: boolean }
  | { type: 'dance'; on: boolean }
  /** Exactly one emoji (FR-68). */
  | { type: 'emoji'; emoji: string }
  /** One of UNAVAILABLE_MINUTES, or 0 to be available again. */
  | { type: 'unavailable'; minutes: number }
  | { type: 'media'; media: MediaState }
  | { type: 'claim'; area: string }
  | { type: 'release'; area: string }
  | { type: 'remove'; area: string; person: string }
  | { type: 'readmit'; area: string; person: string }
  /** Puts the sender beside someone (FR-119). */
  | { type: 'go-to'; person: string }
  /** Asks for someone's attention (FR-127). */
  | { type: 'wave'; person: string }
  /** Puts a decoration on a tile (FR-100). */
  | { type: 'decorate'; kind: string; x: number; y: number }
  /** Takes away one decoration, of anyone (FR-111). */
  | { type: 'take-away'; id: number }
  /** What the sender has on their desk (FR-106, FR-107). */
  | { type: 'set-up-desk'; setup: DeskSetup }
  /** Administrators only: takes a thing from a desk. */
  | { type: 'take-from-desk'; area: string; thing: string }
  /** Administrators only: takes away all decorations of a group or a person (FR-115). */
  | { type: 'clear-decorations'; group: Group }
  | { type: 'clear-decorations'; person: string | null };

export type ToClient =
  | { type: 'occupied'; sameBrowser: boolean }
  /** The other instance closed; send `takeover` to enter. */
  | { type: 'vacant' }
  | {
      type: 'welcome';
      id: string;
      players: Player[];
      areas: Area[];
      /** The office's time zone (FR-60). */
      timeZone: string;
      decorations: Decoration[];
      /** Areas this person is kept out of. */
      closedAreas: { area: string; remainingMs: number }[];
      livekit: { url: string | null; token: string };
    }
  /** Somebody else took over; the client must not reconnect by itself. */
  | { type: 'replaced'; sameBrowser: boolean }
  /** The account was disabled or deleted, or signed out. */
  | { type: 'signed-out' }
  /** All 30 places are taken. */
  | { type: 'full' }
  | { type: 'joined'; player: Player }
  | { type: 'left'; id: string }
  /** Name, avatar, media or online changed. */
  | { type: 'player'; player: Player }
  /** Someone shows an emoji above their head, for EMOJI_MS. */
  | { type: 'emoji'; id: string; emoji: string }
  /** Positions that changed. `ack` is the receiver's own last processed `seq`. */
  | { type: 'state'; ack: number; players: [id: string, x: number, y: number, facing: Facing][] }
  /** The receiver's own connections and zone. */
  | { type: 'peers'; peers: string[]; zone: string | null }
  /** All claimable areas, after any change. */
  | { type: 'areas'; areas: Area[] }
  /** All decorations in the shared space, after any change. */
  | { type: 'decorations'; decorations: Decoration[] }
  /** An administrator changed the time zone. */
  | { type: 'time-zone'; timeZone: string }
  /** An administrator gave the receiver a desk, or took theirs without another one (FR-97). */
  | { type: 'desk-assigned'; area: string | null }
  /** The owner of the chair took it, so the receiver stands beside it now (FR-56). */
  | { type: 'unseated'; ownerName: string }
  /** The receiver stands beside this person now, as they asked (FR-119). */
  | { type: 'arrived'; person: string }
  /** Someone asks for the receiver's attention (FR-128). */
  | { type: 'waved-at'; by: string }
  /** The receiver's own wave reached this person. */
  | { type: 'waved'; person: string }
  /** Who is kept out of the receiver's own area, after any change. */
  | { type: 'blocks'; blocks: Block[] }
  /** The receiver was put outside an area by its owner. */
  | { type: 'removed'; area: string; ownerName: string; remainingMs: number }
  /** The receiver may enter an area again. */
  | { type: 'readmitted'; area: string }
  /** Something they asked for was refused. */
  | {
      type: 'refused';
      reason:
        | 'taken'
        | 'already-own-one'
        | 'not-inside'
        | 'not-yours'
        /** A decoration cannot stand there, or there is one already (FR-101). */
        | 'no-room'
        /** They have MAX_DECORATIONS already (FR-110). */
        | 'too-many'
        /** The person they want to go to is somewhere they are kept out of (FR-121). */
        | 'kept-out'
        /** That person is not in the office any more. */
        | 'gone'
        /** They do not want to be disturbed now (FR-130). */
        | 'unavailable'
        /** The same person waved at them a moment ago (FR-131). */
        | 'just-waved';
    };

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const isKey = <T extends object>(object: T, value: unknown): value is keyof T & string =>
  typeof value === 'string' && Object.hasOwn(object, value);
const isAxis = (value: unknown): value is Axis => value === -1 || value === 0 || value === 1;

/** Not a literal, because this file is also read by browsers that do not know the `v` flag. */
let oneEmoji: RegExp | undefined;
function isEmoji(value: unknown): value is string {
  oneEmoji ??= new RegExp('^\\p{RGI_Emoji}$', 'v');
  return isText(value, 40) && oneEmoji.test(value);
}

/** Checks a message from a browser. Returns null for anything that is not exactly as expected. */
export function parseToServer(raw: string): ToServer | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case 'hello':
      return isText(m.browserId, 64) && isText(m.instanceId, 64)
        ? { type: 'hello', browserId: m.browserId, instanceId: m.instanceId }
        : null;
    case 'takeover':
      return { type: 'takeover' };
    case 'input':
      return Number.isSafeInteger(m.seq) && (m.seq as number) > 0 && isAxis(m.dx) && isAxis(m.dy)
        ? { type: 'input', seq: m.seq as number, dx: m.dx, dy: m.dy, run: m.run === true }
        : null;
    case 'dance':
      return typeof m.on === 'boolean' ? { type: 'dance', on: m.on } : null;
    case 'emoji':
      return isEmoji(m.emoji) ? { type: 'emoji', emoji: m.emoji } : null;
    case 'unavailable':
      return m.minutes === 0 || UNAVAILABLE_MINUTES.some((minutes) => minutes === m.minutes)
        ? { type: 'unavailable', minutes: m.minutes as number }
        : null;
    case 'media': {
      if (typeof m.media !== 'object' || m.media === null) return null;
      const { microphone, camera, screen } = m.media as Record<string, unknown>;
      return typeof microphone === 'boolean' &&
        typeof camera === 'boolean' &&
        typeof screen === 'boolean'
        ? { type: 'media', media: { microphone, camera, screen } }
        : null;
    }
    case 'claim':
    case 'release':
      return isText(m.area, 64) ? { type: m.type, area: m.area } : null;
    case 'remove':
    case 'readmit':
      return isText(m.area, 64) && isText(m.person, 64)
        ? { type: m.type, area: m.area, person: m.person }
        : null;
    case 'go-to':
    case 'wave':
      return isText(m.person, 64) ? { type: m.type, person: m.person } : null;
    case 'decorate':
      return isKey(DECORATIONS, m.kind) && Number.isSafeInteger(m.x) && Number.isSafeInteger(m.y)
        ? { type: 'decorate', kind: m.kind, x: m.x as number, y: m.y as number }
        : null;
    case 'take-away':
      return Number.isSafeInteger(m.id) ? { type: 'take-away', id: m.id as number } : null;
    case 'set-up-desk': {
      const setup = toDeskSetup(m.setup);
      return setup && { type: 'set-up-desk', setup };
    }
    case 'take-from-desk':
      return isText(m.area, 64) && isText(m.thing, 64)
        ? { type: 'take-from-desk', area: m.area, thing: m.thing }
        : null;
    case 'clear-decorations':
      if (isKey(GROUPS, m.group)) return { type: 'clear-decorations', group: m.group };
      return m.person === null || isText(m.person, 64)
        ? { type: 'clear-decorations', person: m.person }
        : null;
    default:
      return null;
  }
}
