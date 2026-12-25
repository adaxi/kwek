import { capture } from '../media/capture.ts';
import { h } from './dom.ts';

/*
 * Trying out a device (FR-39). Nothing here is ever published: these streams are not known to the
 * call at all.
 */

export interface DeviceTest {
  element: HTMLElement;
  stop(): void;
}

const METER_MS = 60;

/** A level meter. */
export async function testMicrophone(deviceId?: string): Promise<DeviceTest> {
  const track = await capture('microphone', deviceId);
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
  void context.resume();
  const samples = new Float32Array(analyser.fftSize);
  const bar = h('div', { class: 'meter-level' });
  const element = h(
    'div',
    { class: 'device-test' },
    h('p', { class: 'hint' }, 'Say something. The bar moves when your microphone hears you.'),
    h('div', { class: 'meter', role: 'img', 'aria-label': 'Microphone level' }, bar),
  );
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
    // From -60 dB, a quiet room, to -10 dB, loud speech.
    const level = Math.min(1, Math.max(0, (10 * Math.log10(power + 1e-10) + 60) / 50));
    bar.style.transform = `scaleX(${level.toFixed(2)})`;
  }, METER_MS);
  return {
    element,
    stop() {
      clearInterval(timer);
      track.stop();
      void context.close();
    },
  };
}

/** A preview, mirrored as people expect of themselves. */
export async function testCamera(deviceId?: string): Promise<DeviceTest> {
  const track = await capture('camera', deviceId);
  const video = h('video', { class: 'camera-preview', playsinline: true, autoplay: true });
  video.muted = true;
  video.srcObject = new MediaStream([track]);
  return {
    element: h('div', { class: 'device-test' }, video),
    stop() {
      track.stop();
      video.srcObject = null;
    },
  };
}
