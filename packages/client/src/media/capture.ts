import { VideoPresets } from 'livekit-client';
import type { DeviceKind } from '../contracts.ts';
import type { MediaKind } from './local-media.ts';

export const DEVICE_OF: Record<Exclude<MediaKind, 'screen'>, DeviceKind> = {
  microphone: 'audioinput',
  camera: 'videoinput',
};

/** Whether this browser can share a screen at all (FR-36). */
export const canShareScreen = (): boolean => !!navigator.mediaDevices?.getDisplayMedia;

/**
 * Opens a device. A chosen one is asked for exactly, because Chrome may ignore a mere preference.
 * When it is gone, the system's default is used instead (FR-42).
 */
export async function capture(kind: MediaKind, deviceId?: string): Promise<MediaStreamTrack> {
  try {
    return await open(kind, deviceId);
  } catch (error) {
    // Not every browser makes these a DOMException, so only the name counts.
    const { name } = error as { name?: string };
    if (!deviceId || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw error;
    return open(kind);
  }
}

async function open(kind: MediaKind, deviceId?: string): Promise<MediaStreamTrack> {
  if (!navigator.mediaDevices) throw new Error('This page is not secure.');
  const device = deviceId ? { deviceId: { exact: deviceId } } : {};
  let stream: MediaStream;
  if (kind === 'microphone') {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { ...device, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } else if (kind === 'camera') {
    const { width, height } = VideoPresets.h360;
    stream = await navigator.mediaDevices.getUserMedia({
      video: { ...device, width, height, frameRate: 20 },
    });
  } else {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: 15 },
    });
  }
  const track = stream.getTracks()[0];
  if (!track) throw new Error('The browser gave no track.');
  return track;
}
