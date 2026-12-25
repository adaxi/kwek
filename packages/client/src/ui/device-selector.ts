import { supportsAudioOutputSelection } from 'livekit-client';
import type { CreateDeviceSelector, DeviceKind, DevicePreferences } from '../contracts.ts';
import { listDevices, watchDevices, watchNewDevices } from '../media/devices.ts';
import { explainError } from '../media/errors.ts';
import './device-selector.css';
import { offerDevices } from './device-offer.ts';
import { testCamera, testMicrophone, type DeviceTest } from './device-tests.ts';
import { playTestSound } from './sounds.ts';
import { h } from './dom.ts';
import { redraw } from './text.ts';

const LABELS: Record<DeviceKind, string> = {
  audioinput: 'Microphone',
  audiooutput: 'Speaker',
  videoinput: 'Camera',
};
const TEST_LABELS: Record<DeviceKind, string> = {
  audioinput: 'Test microphone',
  audiooutput: 'Play a test sound',
  videoinput: 'Show a preview',
};
let count = 0;

/** Firefox shows speakers only through this window of its own. */
type WithOutputPicker = MediaDevices & { selectAudioOutput?: () => Promise<MediaDeviceInfo> };

/** One kind of device: its list, what is wrong with it, and a test that runs only on request. */
class Section {
  readonly element: HTMLElement;
  readonly #kind: DeviceKind;
  readonly #devices: DevicePreferences;
  readonly #select: HTMLSelectElement;
  readonly #hint = h('p', { class: 'hint' });
  readonly #error = h('p', { class: 'error', role: 'alert' });
  readonly #testButton: HTMLButtonElement;
  readonly #testArea = h('div');
  readonly #canChoose: boolean;
  #list: MediaDeviceInfo[] = [];
  #test: DeviceTest | null = null;
  /** Goes up on every start and stop, so a device that opens too late is closed again. */
  #run = 0;

  constructor(kind: DeviceKind, devices: DevicePreferences) {
    this.#kind = kind;
    this.#devices = devices;
    this.#canChoose = kind !== 'audiooutput' || supportsAudioOutputSelection();
    const id = `device-${++count}`;
    this.#select = h('select', { id, onChange: () => this.#choose() });
    this.#testButton = h(
      'button',
      { type: 'button', class: 'button', onClick: () => void this.#toggleTest() },
      TEST_LABELS[kind],
    );
    const picker = navigator.mediaDevices as WithOutputPicker | undefined;
    this.element = h(
      'div',
      { class: 'field' },
      this.#canChoose ? h('label', { for: id }, LABELS[kind]) : h('strong', {}, LABELS[kind]),
      this.#canChoose
        ? this.#select
        : h(
            'p',
            {},
            'This browser does not let a page choose the speaker. Sound follows the setting of your device: choose the speaker or headset there.',
          ),
      this.#hint,
      this.#error,
      h(
        'div',
        { class: 'device-actions' },
        this.#testButton,
        kind === 'audiooutput' &&
          this.#canChoose &&
          !!picker?.selectAudioOutput &&
          h(
            'button',
            {
              type: 'button',
              class: 'button',
              onClick: () =>
                void picker.selectAudioOutput!().then(
                  (device) => {
                    devices.choose(kind, device);
                  },
                  () => {}, // Closed without choosing.
                ),
            },
            'Choose another speaker',
          ),
      ),
      this.#testArea,
    );
  }

  showError(error: unknown): void {
    const kind = this.#kind === 'videoinput' ? 'camera' : 'microphone';
    this.#error.textContent = error === null ? '' : explainError(kind, error);
  }

  async refresh(): Promise<void> {
    if (!this.#canChoose) return;
    const [all, list, { deviceId, missing }] = await Promise.all([
      navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? [],
      listDevices(this.#kind).catch(() => []),
      this.#devices.resolve(this.#kind),
    ]);
    this.#list = list.filter((device) => device.label);
    const system = all.find(
      (device) => device.kind === this.#kind && device.deviceId === 'default',
    );
    // Chrome calls it "Default - Name of the device".
    const systemName = system?.label.replace(/^[^-]*- /, '');
    const options = [
      { value: '', text: systemName ? `System default (${systemName})` : 'System default' },
      ...this.#list.map((device) => ({ value: device.deviceId, text: device.label })),
    ];
    redraw(this.#select, options, () =>
      options.map(({ value, text }) => h('option', { value }, text)),
    );
    this.#select.value = this.#list.some((device) => device.deviceId === deviceId) ? deviceId! : '';
    this.#hint.textContent =
      missing !== undefined
        ? `${missing} is not connected, so the system default is used. Your choice is kept for when it is back.`
        : list.length === 0 && this.#kind !== 'audiooutput'
          ? `No ${LABELS[this.#kind].toLowerCase()} was found. You can still come in, see and hear.`
          : '';
  }

  stopTest(): void {
    this.#run++;
    this.#test?.stop();
    this.#test = null;
    this.#testArea.replaceChildren();
    this.#testButton.textContent = TEST_LABELS[this.#kind];
    this.#testButton.disabled = false;
  }

  /** After a choice: the list shows it, and a running test moves along. */
  async chosen(): Promise<void> {
    const testing = this.#test !== null;
    if (testing) this.stopTest();
    this.showError(null);
    await this.refresh();
    if (testing) await this.#startTest();
  }

  #choose(): void {
    const device = this.#list.find((item) => item.deviceId === this.#select.value) ?? null;
    this.#devices.choose(this.#kind, device);
  }

  async #toggleTest(): Promise<void> {
    if (this.#test) this.stopTest();
    else await this.#startTest();
  }

  async #startTest(): Promise<void> {
    const run = ++this.#run;
    this.showError(null);
    this.#testButton.disabled = true;
    try {
      const deviceId = (await this.#devices.resolve(this.#kind)).deviceId;
      if (this.#kind === 'audiooutput') {
        await playTestSound(this.#canChoose ? (deviceId ?? '') : '');
      } else {
        const start = this.#kind === 'audioinput' ? testMicrophone : testCamera;
        const test = await start(deviceId);
        if (run !== this.#run) {
          test.stop();
          return;
        }
        this.#test = test;
        this.#testArea.replaceChildren(test.element);
        this.#testButton.textContent = 'Stop the test';
      }
    } catch (error) {
      if (run !== this.#run) return;
      if (this.#kind === 'audiooutput') {
        this.#error.textContent = 'The sound did not play. Try another speaker.';
      } else {
        this.showError(error);
      }
    }
    if (run === this.#run) this.#testButton.disabled = false;
  }
}

/** Asks for access, only to learn the names, and closes the devices again at once. */
async function askForNames(kinds: DeviceKind[]): Promise<Map<DeviceKind, unknown>> {
  const errors = new Map<DeviceKind, unknown>();
  const ask = async (constraints: MediaStreamConstraints) => {
    if (!navigator.mediaDevices) throw new Error('This page is not secure.');
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    for (const track of stream.getTracks()) track.stop();
  };
  const audio = kinds.includes('audioinput');
  const video = kinds.includes('videoinput');
  try {
    await ask({ audio, video });
  } catch (error) {
    // With two kinds, one can be missing or blocked while the other works.
    for (const [kind, constraints] of [
      ['audioinput', { audio: true }],
      ['videoinput', { video: true }],
    ] as const) {
      if (!kinds.includes(kind)) continue;
      if (audio && video) await ask(constraints).catch((reason) => errors.set(kind, reason));
      else errors.set(kind, error);
    }
  }
  return errors;
}

/** Kinds whose names the browser hides until it has asked the person. */
async function hiddenKinds(kinds: DeviceKind[]): Promise<DeviceKind[]> {
  const hidden: DeviceKind[] = [];
  for (const kind of kinds) {
    // Permission for the microphone also shows the speakers.
    if (kind === 'audiooutput') continue;
    const devices = await listDevices(kind).catch((): MediaDeviceInfo[] => []);
    if (!navigator.mediaDevices || devices.some((device) => !device.label)) hidden.push(kind);
  }
  return hidden;
}

export const createDeviceSelector: CreateDeviceSelector = ({ devices, kinds }) => {
  const intro = h('p', { class: 'notice', hidden: true });
  const offer = h('div', { role: 'status' });
  const sections = new Map(kinds.map((kind) => [kind, new Section(kind, devices)]));
  const element = h(
    'div',
    { class: 'device-selector' },
    intro,
    offer,
    ...[...sections.values()].map((section) => section.element),
  );
  let gone = false;

  const refresh = () => {
    for (const section of sections.values()) void section.refresh();
  };
  const stopTests = () => {
    for (const section of sections.values()) section.stopTest();
  };
  const hidden = () => {
    if (document.hidden) stopTests();
  };

  const open = async () => {
    refresh();
    const nameless = await hiddenKinds(kinds);
    if (nameless.length === 0 || gone) return;
    intro.textContent =
      'Your browser asks for access, so that Kwek can show the names of your devices. Nothing is turned on or sent to anyone.';
    intro.hidden = false;
    const errors = await askForNames(nameless);
    if (gone) return;
    intro.hidden = true;
    for (const [kind, error] of errors) sections.get(kind)?.showError(error);
    newDevices.look();
    refresh();
  };

  const newDevices = watchNewDevices((added) => {
    const found = offerDevices(
      devices,
      added.filter((device) => kinds.includes(device.kind)),
    );
    if (!found) return;
    offer.replaceChildren(
      h(
        'div',
        { class: 'notice device-offer' },
        h('p', {}, found.text),
        h('button', { type: 'button', class: 'button', onClick: () => found.use() }, 'Use it'),
      ),
    );
  });
  const cleanUp = [
    devices.onChoice((kind) => {
      offer.replaceChildren();
      void sections.get(kind)?.chosen();
    }),
    watchDevices(refresh),
    newDevices.stop,
  ];
  document.addEventListener('visibilitychange', hidden);
  void open();

  return {
    element,
    destroy() {
      gone = true;
      document.removeEventListener('visibilitychange', hidden);
      for (const stop of cleanUp) stop();
      stopTests();
    },
  };
};
