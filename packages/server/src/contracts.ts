import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Decoration, DeskChange, DeskSetup, Me, Settings } from '@kwek/shared';

/*
 * How the parts of the server fit together. `app.ts` creates the database, then the claims store,
 * accounts and world, and connects them.
 */

/** Who a request belongs to. */
export interface SignedIn {
  me: Me;
  sessionId: string;
}

/** Tells the world about account changes. Implemented by the world, called by accounts. */
export interface AccountEvents {
  /** Display name, avatar or role changed. */
  profileChanged(me: Me): void;
  /** These sessions ended (sign-out, password change or reset). Their connections must close. */
  sessionsEnded(userId: string, sessionIds: readonly string[]): void;
  /** Disabled or deleted: out of the space within 5 seconds, LiveKit included (FR-25). */
  accessRemoved(userId: string): void;
  /** The owner of an area was disabled or deleted (FR-31). */
  claimsChanged(): void;
  /** An administrator gave these people another desk, or took theirs (FR-97). */
  desksAssigned(userIds: readonly string[]): void;
  /** An administrator changed a setting (FR-60). */
  settingsChanged(): void;
}

/** Accounts, sessions, links and the /api routes. */
export interface Accounts {
  /** Reads the session cookie. Null when signed out, expired or disabled. */
  authenticate(request: IncomingMessage): SignedIn | null;
  /** Answers every request under /api/. */
  handle(request: IncomingMessage, response: ServerResponse): Promise<void>;
}

export interface Claim {
  areaId: string;
  userId: string;
  ownerName: string;
}

/** Claims in the database. An area has one owner and a person one area; the database enforces it. */
export interface ClaimStore {
  all(): Claim[];
  claim(areaId: string, userId: string): 'ok' | 'taken' | 'already-own-one';
  /** Returns whether there was a claim of theirs. */
  release(areaId: string, userId: string): boolean;
  /** All changes or none. False when an area or a person has another claim than `changes` expects. */
  assign(changes: readonly DeskChange[]): boolean;
  /** Ends claims on areas that are not in the list (FR-32). */
  keepOnly(areaIds: readonly string[]): void;
}

/** Decorations and what people have on their desks, in the database (FR-104). */
export interface ObjectStore {
  decorations(): Decoration[];
  /** False when there is one on that tile already. */
  add(kind: string, x: number, y: number, userId: string): boolean;
  remove(ids: readonly number[]): void;
  /** By person. Only people who changed something have one. */
  setups(): Map<string, DeskSetup>;
  setUp(userId: string, setup: DeskSetup): void;
}

/** What an administrator sets for everyone, in the database (FR-60). */
export interface SettingsStore {
  read(): Settings;
  write(settings: Settings): void;
}

/** What the world needs from LiveKit. */
export interface MediaServer {
  createToken(person: { id: string; name: string }): Promise<string>;
  /** Takes someone out of the room and makes tokens they already have useless. */
  removePerson(id: string): Promise<void>;
}
