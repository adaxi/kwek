import { ApiFailure, type FailureCode } from '../net/api.ts';

const TEXTS: Record<FailureCode, string> = {
  'signed-out': 'You are signed out. Sign in again to go on.',
  'wrong-credentials': 'That username and password do not match. Check both and try again.',
  forbidden: 'Only an administrator can do this.',
  'not-found': 'This no longer exists. Somebody may have just removed it.',
  'link-invalid': 'This link has been used, has expired or is not complete. Ask for a new one.',
  'username-taken': 'Somebody already uses that username. Choose another one.',
  'last-admin': 'This is the last active administrator. Make somebody else an administrator first.',
  'desk-changed': 'Somebody just changed one of these desks. Check how it is now and try again.',
  'too-many-attempts': 'Too many attempts.',
  invalid: 'Something you filled in is not accepted. Check it and try again.',
  unreachable: 'Kwek cannot be reached. Check your connection and try again.',
  unexpected: 'Something went wrong on the server. Try again in a moment.',
};

/** What to tell the person about something that failed. */
export function errorText(error: unknown): string {
  if (!(error instanceof ApiFailure)) return 'Something went wrong. Try again.';
  if (error.code === 'too-many-attempts') return `${TEXTS[error.code]} ${waitText(error)}`;
  return TEXTS[error.code];
}

function waitText({ retryAfter }: ApiFailure): string {
  if (retryAfter === null) return 'Wait a moment and try again.';
  if (retryAfter > 90) return `Try again in ${Math.ceil(retryAfter / 60)} minutes.`;
  return `Try again in ${retryAfter} second${retryAfter === 1 ? '' : 's'}.`;
}

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short' });

export const formatDate = (time: number) => dateTime.format(time);
