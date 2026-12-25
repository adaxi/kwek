import type { MediaKind } from './local-media.ts';

/**
 * Says in plain words why a device or share did not start and what to do about it (FR-41).
 * Null when the person simply closed the browser's window for choosing a screen.
 */
export function explainError(kind: MediaKind, error: unknown): string | null {
  const name = error instanceof DOMException ? error.name : '';
  const text = error instanceof Error ? error.message : '';
  if (kind === 'screen') {
    if (name === 'NotAllowedError' && !/system/i.test(text)) return null;
    if (name === 'NotAllowedError') {
      return 'Your computer does not let the browser record the screen. Allow it in the system’s privacy settings, then restart the browser.';
    }
    return 'Sharing did not start. Please try again.';
  }
  const the = `The ${kind}`;
  if (!navigator.mediaDevices) {
    return `${the} works only on a secure page. Open Kwek with an address that starts with https.`;
  }
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `${the} is blocked. Click the icon beside the web address, allow the ${kind}, and try again. If that does not help, check your device’s privacy settings.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `No ${kind} was found. Connect one and try again. You can still see and hear everyone.`;
    case 'NotReadableError':
    case 'AbortError':
      return `Another program is using the ${kind}. Close that program, or choose another ${kind}, and try again.`;
    default:
      return `${the} did not start. Please try again.`;
  }
}
