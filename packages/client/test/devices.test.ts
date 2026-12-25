// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDevicePreferences, watchNewDevices } from '../src/media/devices.ts';

const device = (kind: MediaDeviceKind, deviceId: string, label: string) =>
  ({ kind, deviceId, label, groupId: '' }) as MediaDeviceInfo;
const BUILT_IN = device('audioinput', 'built-in', 'Built-in microphone');
const HEADSET = device('audioinput', 'headset', 'Headset');

describe('devices', () => {
  let present: MediaDeviceInfo[];
  let media: EventTarget;

  beforeEach(() => {
    localStorage.clear();
    present = [BUILT_IN, HEADSET];
    media = Object.assign(new EventTarget(), { enumerateDevices: () => Promise.resolve(present) });
    vi.stubGlobal('navigator', { mediaDevices: media });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('remembers a choice until the next visit (FR-42, AC-31)', async () => {
    createDevicePreferences().choose('audioinput', HEADSET);
    const nextVisit = createDevicePreferences();
    expect(await nextVisit.resolve('audioinput')).toEqual({ deviceId: 'headset' });
    expect(await nextVisit.resolve('videoinput')).toEqual({});
  });

  it('finds a device by name when the browser changed its id (FR-42)', async () => {
    createDevicePreferences().choose('audioinput', HEADSET);
    present = [BUILT_IN, device('audioinput', 'new-id', 'Headset')];
    expect(await createDevicePreferences().resolve('audioinput')).toEqual({ deviceId: 'new-id' });
  });

  it('names a missing device, and uses it again on the visit after it is back (AC-31)', async () => {
    createDevicePreferences().choose('audioinput', HEADSET);
    present = [BUILT_IN];
    const without = createDevicePreferences();
    expect(await without.resolve('audioinput')).toEqual({ missing: 'Headset' });
    present = [BUILT_IN, HEADSET];
    // Back during the same visit: offered, not selected by itself (FR-40).
    expect(await without.resolve('audioinput')).toEqual({});
    expect(await createDevicePreferences().resolve('audioinput')).toEqual({ deviceId: 'headset' });
  });

  it('does not call a device missing while the browser hides the names', async () => {
    createDevicePreferences().choose('audioinput', HEADSET);
    present = [device('audioinput', '', '')];
    expect(await createDevicePreferences().resolve('audioinput')).toEqual({ deviceId: 'headset' });
  });

  it('goes back to the system default and tells listeners', async () => {
    const devices = createDevicePreferences();
    const listener = vi.fn();
    devices.onChoice(listener);
    devices.choose('audioinput', HEADSET);
    devices.choose('audioinput', null);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(await devices.resolve('audioinput')).toEqual({});
  });

  it('survives damaged or forbidden storage', async () => {
    localStorage.setItem('kwek.devices', '{"audioinput":3');
    expect(await createDevicePreferences().resolve('audioinput')).toEqual({});
    localStorage.setItem('kwek.devices', '{"audioinput":null}');
    expect(await createDevicePreferences().resolve('audioinput')).toEqual({});
  });

  it('reports only devices that were plugged in (FR-40, AC-29)', async () => {
    vi.useFakeTimers();
    present = [BUILT_IN];
    const added = vi.fn();
    const { stop } = watchNewDevices(added);
    await vi.advanceTimersByTimeAsync(0);
    present = [BUILT_IN, HEADSET];
    media.dispatchEvent(new Event('devicechange'));
    media.dispatchEvent(new Event('devicechange'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(added.mock.calls).toEqual([[[HEADSET]]]);
    present = [BUILT_IN];
    media.dispatchEvent(new Event('devicechange'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(added).toHaveBeenCalledTimes(1);
    stop();
    vi.useRealTimers();
  });
});
