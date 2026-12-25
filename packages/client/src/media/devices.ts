import type { DeviceKind, DevicePreferences } from '../contracts.ts';

const STORAGE_KEY = 'kwek.devices';
export const DEVICE_KINDS: DeviceKind[] = ['audioinput', 'audiooutput', 'videoinput'];

/** One plugged-in device can fire several events; wait until they are over. */
const SETTLE_MS = 300;

interface Remembered {
  id: string;
  name: string;
}

/** The real devices of one kind, without the browser's own "default" entries. */
export async function listDevices(kind: DeviceKind): Promise<MediaDeviceInfo[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
  return all.filter(
    (device) => device.kind === kind && !['default', 'communications'].includes(device.deviceId),
  );
}

/** Calls the listener after devices were plugged in or removed. */
export function watchDevices(listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(listener, SETTLE_MS);
  };
  navigator.mediaDevices?.addEventListener('devicechange', changed);
  return () => {
    clearTimeout(timer);
    navigator.mediaDevices?.removeEventListener('devicechange', changed);
  };
}

/**
 * Tells which devices appear while the page is open, so that they can be offered (FR-40). Call
 * `look` when the browser has just started to show names.
 */
export function watchNewDevices(listener: (added: MediaDeviceInfo[]) => void): {
  look: () => void;
  stop: () => void;
} {
  let known: Map<DeviceKind, MediaDeviceInfo[]> | undefined;
  let queue = Promise.resolve();
  const compare = async () => {
    const now = new Map<DeviceKind, MediaDeviceInfo[]>();
    for (const kind of DEVICE_KINDS) now.set(kind, await listDevices(kind));
    const before = known;
    known = now;
    if (!before) return;
    const added = DEVICE_KINDS.flatMap((kind) => {
      const old = before.get(kind)!;
      // Before permission the browser lists one nameless device, which says nothing about new ones.
      if (old.some((device) => !device.label)) return [];
      return now
        .get(kind)!
        .filter((device) => device.label && !old.some((o) => o.deviceId === device.deviceId));
    });
    if (added.length > 0) listener(added);
  };
  const look = () => {
    queue = queue.then(compare).catch(() => {});
  };
  look();
  return { look, stop: watchDevices(look) };
}

function read(): Partial<Record<DeviceKind, Remembered>> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (typeof stored !== 'object' || stored === null) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(([, value]) => {
        const device = value as Partial<Remembered> | null;
        return typeof device?.id === 'string' && typeof device.name === 'string';
      }),
    );
  } catch {
    return {}; // Storage is off or damaged; choices then last as long as the page.
  }
}

/** The person's choices, kept in this browser (FR-42). */
export function createDevicePreferences(): DevicePreferences {
  const choices = read();
  /**
   * Chosen devices that were missing at some moment of this visit. When one comes back it is
   * offered, like any other new device, and used by itself only on the next visit (FR-40, FR-42).
   */
  const lost = new Set<DeviceKind>();
  const listeners = new Set<(kind: DeviceKind) => void>();

  return {
    async resolve(kind) {
      const choice = choices[kind];
      if (!choice) return {};
      const devices = await listDevices(kind).catch((): MediaDeviceInfo[] => []);
      const match =
        devices.find((device) => device.deviceId && device.deviceId === choice.id) ??
        devices.find((device) => device.label && device.label === choice.name);
      if (match) return lost.has(kind) ? {} : { deviceId: match.deviceId };
      // Without permission nothing has a name (and Firefox lists no speakers), so we cannot know.
      // The id is only a wish, which does no harm when the device is gone.
      const mayBeHidden = devices.length > 0 || kind === 'audiooutput';
      if (mayBeHidden && devices.every((device) => !device.label)) {
        return lost.has(kind) ? {} : { deviceId: choice.id };
      }
      lost.add(kind);
      return { missing: choice.name };
    },
    choose(kind, device) {
      lost.delete(kind);
      if (device) choices[kind] = { id: device.deviceId, name: device.label };
      else delete choices[kind];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
      } catch {
        // Not remembered, but used now.
      }
      for (const listener of [...listeners]) listener(kind);
    },
    onChoice(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
