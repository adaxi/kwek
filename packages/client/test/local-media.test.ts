import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INTERRUPTED_AFTER_MS, LocalMedia, type MediaKind } from '../src/media/local-media.ts';

class FakeTrack extends EventTarget {
  stopped = false;
  muted = false;
  get readyState() {
    return this.stopped ? 'ended' : 'live';
  }
  stop() {
    this.stopped = true;
  }
}

describe('LocalMedia', () => {
  let log: string[];
  let tracks: FakeTrack[];
  let answerPrompt: (() => void) | null;
  let holdPrompt: boolean;
  let failures: string[];
  let media: LocalMedia;

  beforeEach(() => {
    log = [];
    tracks = [];
    holdPrompt = false;
    answerPrompt = null;
    failures = [];
    media = new LocalMedia(
      {
        publish: (kind) => Promise.resolve(void log.push(`publish ${kind}`)),
        unpublish: (kind) => Promise.resolve(void log.push(`unpublish ${kind}`)),
        replace: (kind) => Promise.resolve(void log.push(`replace ${kind}`)),
      },
      async () => {
        if (holdPrompt) await new Promise<void>((resolve) => (answerPrompt = resolve));
        const failure = failures.shift();
        if (failure) throw new DOMException('', failure);
        const track = new FakeTrack();
        tracks.push(track);
        return track as unknown as MediaStreamTrack;
      },
    );
    media.onChange = (kind: MediaKind, on, reason) =>
      log.push(`${kind} ${on ? 'on' : `off (${reason})`}`);
  });

  it('starts with everything off (FR-3)', () => {
    expect(media.isOn('microphone')).toBe(false);
    expect(media.isOn('camera')).toBe(false);
    expect(media.isOn('screen')).toBe(false);
  });

  it('closes the device when turned off', async () => {
    await media.turnOn('microphone');
    await media.turnOff('microphone');
    expect(tracks[0]?.stopped).toBe(true);
    expect(log.at(-1)).toBe('unpublish microphone');
  });

  it('closes every device at once when leaving a zone (FR-34)', async () => {
    await media.turnOn('microphone');
    await media.turnOn('camera');
    await media.turnOn('screen');
    const done = media.stopAll('left-zone');
    expect(tracks.every((track) => track.stopped)).toBe(true);
    await done;
    expect(log.filter((line) => line.startsWith('unpublish'))).toHaveLength(3);
  });

  it('starts nothing when a permission prompt is answered after leaving the zone', async () => {
    holdPrompt = true;
    const starting = media.turnOn('microphone');
    await media.stopAll('left-zone');
    answerPrompt?.();
    await starting;
    expect(tracks[0]?.stopped).toBe(true);
    expect(media.isOn('microphone')).toBe(false);
    expect(log).toEqual([]);
  });

  it('turns off, and does not switch, when the device disappears (FR-40)', async () => {
    await media.turnOn('microphone');
    tracks[0]?.dispatchEvent(new Event('ended'));
    expect(media.isOn('microphone')).toBe(false);
    expect(log).toContain('microphone off (device-lost)');
    expect(tracks).toHaveLength(1);
  });

  describe('changing device (FR-38, AC-27)', () => {
    it('sends the new device and closes the old one, without turning off', async () => {
      await media.turnOn('microphone');
      await media.switchDevice('microphone');
      expect(tracks.map((track) => track.stopped)).toEqual([true, false]);
      expect(log).toEqual([
        'publish microphone',
        'microphone on',
        'microphone on',
        'replace microphone',
      ]);
    });

    it('never turns on something that is off', async () => {
      await media.switchDevice('microphone');
      expect(tracks).toHaveLength(0);
    });

    it('keeps the old device when the new one fails', async () => {
      await media.turnOn('microphone');
      failures = ['NotFoundError'];
      await expect(media.switchDevice('microphone')).rejects.toThrow();
      expect(media.isOn('microphone')).toBe(true);
      expect(tracks[0]?.stopped).toBe(false);
    });

    it('closes the first camera when the phone can open only one', async () => {
      await media.turnOn('camera');
      failures = ['NotReadableError'];
      await media.switchDevice('camera');
      expect(tracks.map((track) => track.stopped)).toEqual([true, false]);
      expect(media.isOn('camera')).toBe(true);
    });

    it('turns off with a reason when neither device works', async () => {
      await media.turnOn('camera');
      failures = ['NotReadableError', 'NotReadableError'];
      await media.switchDevice('camera');
      expect(log).toContain('camera off (switch-failed)');
    });

    it('opens nothing when the zone was left meanwhile (FR-34)', async () => {
      await media.turnOn('microphone');
      holdPrompt = true;
      const switching = media.switchDevice('microphone');
      await media.stopAll('left-zone');
      answerPrompt?.();
      await switching;
      expect(tracks.every((track) => track.stopped)).toBe(true);
      expect(media.isOn('microphone')).toBe(false);
    });
  });

  describe('interruptions (FR-37, AC-25)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('turns off when the phone silences the device, and stays off', async () => {
      await media.turnOn('microphone');
      tracks[0]?.dispatchEvent(new Event('mute'));
      vi.advanceTimersByTime(INTERRUPTED_AFTER_MS);
      expect(log).toContain('microphone off (interrupted)');
      tracks[0]?.dispatchEvent(new Event('unmute'));
      expect(media.isOn('microphone')).toBe(false);
      expect(tracks[0]?.stopped).toBe(true);
    });

    it('ignores a short hiccup', async () => {
      await media.turnOn('camera');
      tracks[0]?.dispatchEvent(new Event('mute'));
      vi.advanceTimersByTime(500);
      tracks[0]?.dispatchEvent(new Event('unmute'));
      vi.advanceTimersByTime(INTERRUPTED_AFTER_MS);
      expect(media.isOn('camera')).toBe(true);
    });

    it('notices a long interruption although timers stood still', async () => {
      await media.turnOn('microphone');
      tracks[0]?.dispatchEvent(new Event('mute'));
      vi.setSystemTime(Date.now() + 60_000);
      tracks[0]?.dispatchEvent(new Event('unmute'));
      expect(media.isOn('microphone')).toBe(false);
    });
  });
});
