import type { DeviceKind, DevicePreferences } from '../contracts.ts';

export interface DeviceOffer {
  text: string;
  use: () => void;
}

/** One question for one plugged-in thing: a headset is a microphone and a speaker (FR-40). */
export function offerDevices(
  devices: DevicePreferences,
  added: readonly MediaDeviceInfo[],
): DeviceOffer | null {
  const first = added[0];
  if (!first) return null;
  const together = added.filter(
    (device) => device === first || (first.groupId !== '' && device.groupId === first.groupId),
  );
  const perKind = new Map<DeviceKind, MediaDeviceInfo>();
  for (const device of together) {
    if (!perKind.has(device.kind)) perKind.set(device.kind, device);
  }
  return {
    text: `${first.label} is connected.`,
    use: () => {
      for (const [kind, device] of perKind) devices.choose(kind, device);
    },
  };
}
