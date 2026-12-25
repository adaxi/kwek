import type {
  Account,
  ApiError,
  Desk,
  DeskChange,
  Invitation,
  LinkInfo,
  Me,
  NewLink,
  Role,
  Settings,
} from '@kwek/shared';
import { Emitter } from './emitter.ts';

/** `unreachable`: no answer. `unexpected`: an answer that is not ours, such as a proxy's error page. */
export type FailureCode = ApiError | 'unreachable' | 'unexpected';

export class ApiFailure extends Error {
  readonly code: FailureCode;
  /** Seconds to wait, with `too-many-attempts`. */
  readonly retryAfter: number | null;

  constructor(code: FailureCode, retryAfter: number | null = null) {
    super(`The server answered: ${code}`);
    this.name = 'ApiFailure';
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** The routes in `shared/api.ts`. Every failure is an ApiFailure. */
export class Api {
  /** The session ended: signed out elsewhere, disabled or expired. */
  readonly onSignedOut = new Emitter();

  signIn(username: string, password: string): Promise<Me> {
    return this.#call('POST', '/sign-in', { username, password });
  }
  signOut(): Promise<void> {
    return this.#call('POST', '/sign-out');
  }
  me(): Promise<Me> {
    return this.#call('GET', '/me');
  }
  updateMe(change: { displayName?: string; avatar?: number }): Promise<Me> {
    return this.#call('PATCH', '/me', change);
  }
  changePassword(current: string, next: string): Promise<void> {
    return this.#call('POST', '/me/password', { current, next });
  }

  inspectLink(token: string): Promise<LinkInfo> {
    return this.#call('POST', '/links/inspect', { token });
  }
  acceptInvitation(token: string, username: string, password: string): Promise<Me> {
    return this.#call('POST', '/links/accept-invitation', { token, username, password });
  }
  acceptReset(token: string, password: string): Promise<Me> {
    return this.#call('POST', '/links/accept-reset', { token, password });
  }

  accounts(): Promise<Account[]> {
    return this.#call('GET', '/admin/accounts');
  }
  updateAccount(id: string, change: { disabled?: boolean; role?: Role }): Promise<Account> {
    return this.#call('PATCH', `/admin/accounts/${encodeURIComponent(id)}`, change);
  }
  deleteAccount(id: string): Promise<void> {
    return this.#call('DELETE', `/admin/accounts/${encodeURIComponent(id)}`);
  }
  createResetLink(id: string): Promise<NewLink> {
    return this.#call('POST', `/admin/accounts/${encodeURIComponent(id)}/reset-link`);
  }
  invitations(): Promise<Invitation[]> {
    return this.#call('GET', '/admin/invitations');
  }
  createInvitation(): Promise<NewLink> {
    return this.#call('POST', '/admin/invitations');
  }
  revokeInvitation(id: string): Promise<void> {
    return this.#call('DELETE', `/admin/invitations/${encodeURIComponent(id)}`);
  }
  desks(): Promise<Desk[]> {
    return this.#call('GET', '/admin/desks');
  }
  changeDesks(changes: DeskChange[]): Promise<Desk[]> {
    return this.#call('PATCH', '/admin/desks', { changes });
  }

  settings(): Promise<Settings> {
    return this.#call('GET', '/admin/settings');
  }
  updateSettings(settings: Settings): Promise<Settings> {
    return this.#call('PATCH', '/admin/settings', settings);
  }

  async #call<T>(method: Method, path: string, body?: object): Promise<T> {
    const init: RequestInit = { method, credentials: 'same-origin', cache: 'no-store' };
    if (body) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    let response: Response;
    let data: unknown;
    try {
      response = await fetch(`/api${path}`, init);
      const text = await response.text();
      data = text === '' ? undefined : parse(text);
    } catch {
      throw new ApiFailure('unreachable');
    }
    if (response.status === 204) return undefined as T;
    if (response.ok && data !== undefined) return data as T;

    const failure = toFailure(response, data);
    if (failure.code === 'signed-out') this.onSignedOut.emit();
    throw failure;
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const CODES: Record<ApiError, true> = {
  'signed-out': true,
  'wrong-credentials': true,
  forbidden: true,
  'not-found': true,
  'link-invalid': true,
  'username-taken': true,
  'last-admin': true,
  'desk-changed': true,
  'too-many-attempts': true,
  invalid: true,
};

function toFailure(response: Response, data: unknown): ApiFailure {
  // A proxy in front of a server that is restarting answers with one of these.
  if ([502, 503, 504].includes(response.status)) return new ApiFailure('unreachable');
  const code = (data as { error?: unknown } | null | undefined)?.error;
  if (response.ok || typeof code !== 'string' || !Object.hasOwn(CODES, code)) {
    return new ApiFailure('unexpected');
  }
  const seconds = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
  return new ApiFailure(code as ApiError, Number.isNaN(seconds) ? null : seconds);
}
