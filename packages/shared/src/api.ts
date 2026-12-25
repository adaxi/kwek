/** The HTTP API. All bodies are JSON; errors are `{ error: ApiError }` with a 4xx status. */
export type Role = 'member' | 'admin';

export interface Me {
  id: string;
  username: string;
  displayName: string;
  /** What they look like, as `lookToNumber` gives it. */
  avatar: number;
  role: Role;
}

export interface Account extends Me {
  disabled: boolean;
  createdAt: number;
  /** The claimed area, if any. */
  area: { id: string; name: string } | null;
}

/** What an administrator sets for everyone. */
export interface Settings {
  /** A name from `TIME_ZONES`, such as `Europe/Brussels` (FR-60). */
  timeZone: string;
}

export interface Invitation {
  id: string;
  createdAt: number;
  expiresAt: number;
}

/** A desk that people can claim. */
export interface Desk {
  id: string;
  name: string;
  owner: { id: string; displayName: string } | null;
}

/** An administrator gives a desk to someone, or to nobody (FR-91 to FR-95). */
export interface DeskChange {
  desk: string;
  /** Who has it as far as the administrator knows. */
  from: string | null;
  to: string | null;
}

/** A link is shown once, right after it is made; the server keeps only a hash. */
export interface NewLink {
  /** `https://host/#invite=TOKEN` or `https://host/#reset=TOKEN`. */
  url: string;
  expiresAt: number;
}

export type LinkInfo = { kind: 'invitation' } | { kind: 'reset'; username: string };

export type ApiError =
  | 'signed-out' // 401
  | 'wrong-credentials' // 401, the same for an unknown username (AC-1)
  | 'forbidden' // 403
  | 'not-found' // 404
  | 'link-invalid' // 410: used, expired or unknown
  | 'username-taken' // 409
  | 'last-admin' // 409 (FR-26)
  | 'desk-changed' // 409: the desks are not as the administrator saw them (FR-99)
  | 'too-many-attempts' // 429, with Retry-After
  | 'invalid'; // 400

/*
 * POST   /api/sign-in              { username, password }            -> Me, sets the session cookie
 * POST   /api/sign-out                                               -> 204
 * GET    /api/me                                                     -> Me
 * PATCH  /api/me                   { displayName?, avatar? }         -> Me
 * POST   /api/me/password          { current, next }                 -> 204, signs out other browsers
 * POST   /api/links/inspect        { token }                         -> LinkInfo
 * POST   /api/links/accept-invitation { token, username, password }  -> Me, signed in
 * POST   /api/links/accept-reset   { token, password }               -> Me, signed in
 *
 * Administrators only:
 * GET    /api/admin/accounts                                         -> Account[]
 * PATCH  /api/admin/accounts/:id   { disabled?, role? }              -> Account
 * DELETE /api/admin/accounts/:id                                     -> 204
 * POST   /api/admin/accounts/:id/reset-link                          -> NewLink
 * GET    /api/admin/invitations                                      -> Invitation[] (open ones)
 * POST   /api/admin/invitations                                      -> NewLink
 * DELETE /api/admin/invitations/:id                                  -> 204
 * GET    /api/admin/desks                                            -> Desk[]
 * PATCH  /api/admin/desks          { changes: DeskChange[] }         -> Desk[], all changes or none
 * GET    /api/admin/settings                                         -> Settings
 * PATCH  /api/admin/settings       { timeZone }                      -> Settings
 */
