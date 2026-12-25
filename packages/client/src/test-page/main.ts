import { BENCH_ZONES, pairKey, type BenchPerson, type ServerMessage } from '@kwek/shared';
import { Track, type RemoteTrack } from 'livekit-client';
import { canShareScreen } from '../media/capture.ts';
import type { MediaKind, OffReason } from '../media/local-media.ts';
import { MediaSession } from '../media/media-session.ts';

/** Test page for M1. It proves the media path without a map; it is not part of the product. */

const MAX_CAMERAS = 9;
const STATS_INTERVAL_MS = 1000;

const LABELS: Record<MediaKind, string> = {
  microphone: 'Microphone',
  camera: 'Camera',
  screen: 'Share screen',
};
const REASONS: Record<OffReason, string> = {
  user: 'by you',
  'left-zone': 'because you left a private area',
  'device-lost': 'because the device disappeared or was taken away',
  interrupted: 'because the device stopped',
  'connection-lost': 'because the connection was lost',
  'switch-failed': 'because the other device did not work',
};

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`#${id} is missing`);
  return element as T;
};

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

const log = (text: string) => {
  const item = make('li', `${new Date().toLocaleTimeString()} ${text}`);
  $('log').prepend(item);
  while ($('log').childElementCount > 100) $('log').lastElementChild?.remove();
};

interface Received {
  track: RemoteTrack;
  from: string;
  element: HTMLMediaElement;
  tile: HTMLElement | null;
  row: HTMLTableRowElement;
  askedAt: number;
  startedAfter: number | null;
  bytes: number;
  at: number;
}

class TestPage {
  readonly #socket: WebSocket;
  readonly #session: MediaSession;
  readonly #received = new Map<RemoteTrack, Received>();
  readonly #linkedAt = new Map<string, number>();
  #id = '';
  #people: BenchPerson[] = [];
  #near = new Set<string>();

  constructor(name: string, key: string, rogue: boolean) {
    this.#session = new MediaSession({ ignoreRules: rogue });
    this.#session.onTrack.on(({ track, from }) => this.#addTrack(track, from));
    this.#session.onTrackGone.on(({ track }) => this.#removeTrack(track));
    this.#session.onConnection.on((state) => log(`LiveKit: ${state}`));
    this.#session.onLocal.on((kind, on, reason) => {
      if (!on && reason && reason !== 'user') {
        $('notice').textContent = `${LABELS[kind]} turned off ${REASONS[reason]}.`;
      }
      log(`${LABELS[kind]} ${on ? 'on' : `off${reason ? ` ${REASONS[reason]}` : ''}`}`);
      this.#drawControls();
    });

    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    this.#socket = new WebSocket(`${scheme}://${location.host}/ws/test`);
    this.#socket.onopen = () => this.#send({ type: 'hello', key, name });
    this.#socket.onmessage = (event) =>
      this.#handle(JSON.parse(event.data as string) as ServerMessage);
    this.#socket.onclose = (event) => {
      if (this.#id === '') {
        $('join-error').textContent =
          event.code === 4401
            ? 'That key is not right.'
            : 'Could not connect. Is the test page on?';
        $<HTMLFormElement>('join').querySelector('button')!.disabled = false;
      } else {
        log('The server connection closed. Reload the page.');
        void this.#session.close();
      }
    };
    setInterval(() => void this.#measure(), STATS_INTERVAL_MS);
  }

  #send(message: object): void {
    this.#socket.send(JSON.stringify(message));
  }

  #handle(message: ServerMessage): void {
    if (message.type === 'welcome') {
      this.#id = message.id;
      document.body.dataset.id = message.id;
      $('join').hidden = true;
      $('space').hidden = false;
      this.#drawControls();
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      void this.#session.connect(
        message.livekitUrl ?? `${scheme}://${location.host}`,
        message.token,
      );
    } else if (message.type === 'peers') {
      const now = performance.now();
      for (const id of message.peers) if (!this.#linkedAt.has(id)) this.#linkedAt.set(id, now);
      for (const id of this.#linkedAt.keys()) {
        if (!message.peers.includes(id)) this.#linkedAt.delete(id);
      }
      void this.#session.setPeers(message);
    } else {
      this.#people = message.people;
      this.#near = new Set(message.near.map(([a, b]) => pairKey(a, b)));
      this.#drawPeople();
    }
  }

  #nameOf(id: string): string {
    return this.#people.find((person) => person.id === id)?.name ?? 'Someone';
  }

  #drawControls(): void {
    const buttons = (Object.keys(LABELS) as MediaKind[])
      .filter((kind) => kind !== 'screen' || canShareScreen())
      .map((kind) => {
        const on = this.#session.local.isOn(kind);
        const button = make('button', `${LABELS[kind]}: ${on ? 'on' : 'off'}`);
        button.dataset.kind = kind;
        button.setAttribute('aria-pressed', String(on));
        button.onclick = () => {
          button.disabled = true;
          $('notice').textContent = '';
          const { local } = this.#session;
          (on ? local.turnOff(kind) : local.turnOn(kind))
            .catch((error: unknown) => {
              $('notice').textContent = `${LABELS[kind]} did not start: ${String(error)}`;
            })
            .finally(() => this.#drawControls());
        };
        return button;
      });
    $('controls').replaceChildren(...buttons);
  }

  #drawPeople(): void {
    const toggle = (text: string, pressed: boolean, onclick: () => void) => {
      const button = make('button', text);
      button.setAttribute('aria-pressed', String(pressed));
      button.onclick = onclick;
      return button;
    };
    const rows = this.#people.map((person) => {
      const row = make('div');
      row.className = 'person';
      row.append(make('strong', person.id === this.#id ? `${person.name} (you)` : person.name));
      const zones = make('div');
      for (const zone of [null, ...BENCH_ZONES]) {
        zones.append(
          toggle(zone ?? 'Open space', person.zone === zone, () =>
            this.#send({ type: 'zone', id: person.id, zone }),
          ),
        );
      }
      const near = make('div');
      for (const other of this.#people) {
        if (other.id === person.id) continue;
        const on = this.#near.has(pairKey(person.id, other.id));
        near.append(
          toggle(`Near ${other.name}`, on, () =>
            this.#send({ type: 'near', a: person.id, b: other.id, on: !on }),
          ),
        );
      }
      row.append(zones, near);
      return row;
    });
    $('people').replaceChildren(...rows);
  }

  #addTrack(track: RemoteTrack, from: string): void {
    const element = track.attach();
    let tile: HTMLElement | null = null;
    if (track.kind === Track.Kind.Video) {
      const cameras = [...this.#received.values()].filter((item) => item.tile).length;
      tile = make('figure');
      tile.hidden = cameras >= MAX_CAMERAS;
      tile.append(element, make('figcaption', this.#nameOf(from)));
      $('tiles').append(tile);
    } else {
      document.body.append(element);
    }
    const row = make('tr');
    $('stats').append(row);
    this.#received.set(track, {
      track,
      from,
      element,
      tile,
      row,
      askedAt: this.#linkedAt.get(from) ?? performance.now(),
      startedAfter: null,
      bytes: 0,
      at: performance.now(),
    });
    void this.#waitForStart(track);
  }

  /** Notes how long it took from the connection to the first media. */
  async #waitForStart(track: RemoteTrack): Promise<void> {
    const count = async () => {
      let packets = 0;
      (await track.receiver?.getStats())?.forEach((report: RTCInboundRtpStreamStats) => {
        if (report.type === 'inbound-rtp') packets += report.packetsReceived ?? 0;
      });
      return packets;
    };
    const before = await count();
    while (this.#received.has(track)) {
      const item = this.#received.get(track);
      if (item && (await count()) > before) {
        item.startedAfter = performance.now() - item.askedAt;
        log(
          `${this.#nameOf(item.from)}: ${track.source} after ${Math.round(item.startedAfter)} ms`,
        );
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  #removeTrack(track: RemoteTrack): void {
    const item = this.#received.get(track);
    if (!item) return;
    this.#received.delete(track);
    track.detach();
    item.element.remove();
    item.tile?.remove();
    item.row.remove();
    log(`${this.#nameOf(item.from)}: ${track.source} stopped`);
  }

  async #measure(): Promise<void> {
    for (const item of this.#received.values()) {
      let bytes = 0;
      let size = '';
      (await item.track.receiver?.getStats())?.forEach((report: RTCInboundRtpStreamStats) => {
        if (report.type !== 'inbound-rtp') return;
        bytes += report.bytesReceived ?? 0;
        if (report.frameWidth) size = `${report.frameWidth} × ${report.frameHeight}`;
      });
      const now = performance.now();
      const kbits = Math.max(0, ((bytes - item.bytes) * 8) / (now - item.at));
      item.bytes = bytes;
      item.at = now;
      const cells = [
        this.#nameOf(item.from),
        item.track.source,
        kbits.toFixed(0),
        size,
        item.startedAfter === null ? 'waiting' : `${Math.round(item.startedAfter)} ms`,
      ];
      item.row.replaceChildren(...cells.map((cell) => make('td', cell)));
    }
  }
}

const params = new URLSearchParams(location.hash.slice(1));
$<HTMLInputElement>('key').value = params.get('key') ?? '';
$('key-label').hidden = params.has('key');

$<HTMLFormElement>('join').onsubmit = (event) => {
  event.preventDefault();
  $('join-error').textContent = '';
  $<HTMLFormElement>('join').querySelector('button')!.disabled = true;
  // Started by this click, which is what browsers require before a page may play sound.
  new TestPage(
    $<HTMLInputElement>('name').value,
    $<HTMLInputElement>('key').value,
    $<HTMLInputElement>('rogue').checked,
  );
};
