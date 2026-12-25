import type { SpaceStatus } from '../net/space.ts';

/** A one-time link that somebody opened. The token exists only in memory after this. */
export interface OpenedLink {
  kind: 'invitation' | 'reset';
  token: string;
}

/** Reads `#invite=TOKEN` and `#reset=TOKEN`. */
export function readLink(hash: string): OpenedLink | null {
  const match = /^#(invite|reset)=([^&]+)$/.exec(hash);
  if (!match) return null;
  return { kind: match[1] === 'invite' ? 'invitation' : 'reset', token: match[2]! };
}

export type OfficeView = 'entering' | 'office' | 'already-open' | 'full' | 'signed-out';

/** What to show for the state of the connection. Only `office` may run a game or use media. */
export function viewFor(status: SpaceStatus): OfficeView {
  switch (status.kind) {
    case 'connecting':
      return 'entering';
    case 'inside':
    case 'reconnecting':
      return 'office';
    case 'occupied':
      return 'already-open';
    case 'full':
      return 'full';
    case 'signed-out':
      return 'signed-out';
  }
}

const ENTERED_KEY = 'kwek.entered';

/** Remembers in this tab that we are inside, so a reload goes straight back in (FR-44). */
export const entered = {
  get(): boolean {
    try {
      return sessionStorage.getItem(ENTERED_KEY) !== null;
    } catch {
      return false;
    }
  },
  set(inside: boolean): void {
    try {
      if (inside) sessionStorage.setItem(ENTERED_KEY, '1');
      else sessionStorage.removeItem(ENTERED_KEY);
    } catch {
      // Without storage, a reload shows the join screen.
    }
  },
};

const LOCK = 'kwek.open';
/** Missing when the page is not secure. */
const locks = () => navigator.locks as LockManager | undefined;

/**
 * Whether another tab of this browser is in the office. Such a tab gets the "already open" screen
 * at once instead of the join screen. The server stays the one that decides (P-11).
 */
export async function openInOtherTab(): Promise<boolean> {
  const state = await locks()
    ?.query()
    .catch(() => null);
  return state?.held?.some((lock) => lock.name === LOCK) ?? false;
}

/** Tells other tabs that this one is in the office, until the returned function is called. */
export function holdTab(): () => void {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  // Shared, because during a takeover two tabs hold it for a moment.
  locks()
    ?.request(LOCK, { mode: 'shared' }, () => released)
    .catch(() => {});
  return release;
}
