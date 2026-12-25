import {
  ConnectionState as RoomState,
  DisconnectReason,
  Room,
  RoomEvent,
  supportsAudioOutputSelection,
  Track,
  VideoPresets,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type TrackPublishOptions,
} from 'livekit-client';
import type { DeviceKind, DevicePreferences } from '../contracts.ts';
import { Emitter } from '../net/emitter.ts';
import { Audience, type AudienceActions, type PeersUpdate } from './audience.ts';
import { capture, DEVICE_OF } from './capture.ts';
import { listDevices, watchDevices } from './devices.ts';
import { LocalMedia, type MediaKind, type OffReason } from './local-media.ts';

const PUBLISH_OPTIONS: Record<MediaKind, TrackPublishOptions> = {
  microphone: { source: Track.Source.Microphone },
  camera: {
    source: Track.Source.Camera,
    videoCodec: 'vp8',
    videoEncoding: VideoPresets.h360.encoding,
    videoSimulcastLayers: [VideoPresets.h180],
  },
  screen: {
    source: Track.Source.ScreenShare,
    videoCodec: 'vp8',
    simulcast: false,
    screenShareEncoding: { maxBitrate: 2_500_000, maxFramerate: 15 },
  },
};

/** Waits between attempts after LiveKit itself has given up on a connection. */
const RETRY_MS = [500, 2000, 5000];

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

/** Someone's camera, microphone or screen that we receive. */
export interface Received {
  track: RemoteTrack;
  from: string;
}

export interface MediaSessionOptions {
  /** Which devices to use. Without it, the system's defaults. */
  devices?: DevicePreferences;
  /** Security check only: subscribe to everyone, whatever the server says. */
  ignoreRules?: boolean;
}

/** One person's connection to LiveKit, following the peer sets the server sends. */
export class MediaSession {
  readonly room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });
  readonly local: LocalMedia;
  connection: ConnectionState = 'disconnected';
  /** Everything we receive now, oldest first. */
  readonly received = new Map<RemoteTrack, Received>();
  /** Who is speaking, possibly including ourselves. */
  speaking: ReadonlySet<string> = new Set();

  readonly onTrack = new Emitter<[Received]>();
  readonly onTrackGone = new Emitter<[Received]>();
  /** `disconnected` means that it no longer tries; `connect` with a new token starts again. */
  readonly onConnection = new Emitter<[ConnectionState]>();
  readonly onSpeaking = new Emitter<[ReadonlySet<string>]>();
  /** Our own microphone, camera or share turned on or off, or changed device. */
  readonly onLocal = new Emitter<[kind: MediaKind, on: boolean, reason: OffReason | null]>();
  /** Choosing another device failed; the old one is still on. */
  readonly onSwitchFailed = new Emitter<[kind: MediaKind, error: unknown]>();
  /** The browser opened another device than the chosen one, which is only a wish. */
  readonly onOtherDevice = new Emitter<[kind: MediaKind, name: string]>();
  /** The cameras that connected people send changed. See `cameras`. */
  readonly onCameras = new Emitter();
  /** The chosen speaker is gone and sound moved to the system's default (FR-40). */
  readonly onSpeakerLost = new Emitter<[name: string]>();
  /** The browser wants a click before it plays sound, or no longer does. See `canPlay`. */
  readonly onPlayback = new Emitter();

  readonly #options: MediaSessionOptions;
  readonly #actions: AudienceActions;
  #audience: Audience;
  #allowed: string[] = [];
  /** Whose cameras to receive; null means all. */
  #wantedCameras: ReadonlySet<string> | null = null;
  #target: { url: string; token: string } | null = null;
  #attempt = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #closing = Promise.resolve();
  #speaker = '';
  #stopWatching: (() => void)[] = [];

  constructor(options: MediaSessionOptions = {}) {
    this.#options = options;
    const { devices } = options;
    const me = this.room.localParticipant;

    // Capturing ourselves, instead of through LiveKit, matters: LiveKit would silently switch to
    // another microphone when one is unplugged. LocalMedia turns it off instead (FR-40).
    this.local = new LocalMedia(
      {
        publish: async (kind, track) => {
          await this.#untilConnected();
          if (track.readyState === 'ended') throw new Error('Turned off before connecting.');
          await me.publishTrack(track, PUBLISH_OPTIONS[kind]);
        },
        unpublish: async (_kind, track) => {
          await me.unpublishTrack(track);
        },
        replace: async (_kind, from, to) => {
          const published = [...me.trackPublications.values()].find(
            (publication) => publication.track?.mediaStreamTrack === from,
          );
          try {
            if (!published?.track) throw new Error('The old track is not in the call.');
            await published.track.replaceTrack(to, true);
          } catch (error) {
            await me.unpublishTrack(from);
            throw error;
          }
        },
      },
      async (kind) => {
        const wanted = kind === 'screen' ? undefined : await devices?.resolve(DEVICE_OF[kind]);
        const track = await capture(kind, wanted?.deviceId);
        const used = track.getSettings().deviceId;
        if (wanted?.deviceId && used && used !== wanted.deviceId) {
          this.onOtherDevice.emit(kind, track.label);
        }
        return track;
      },
    );
    this.local.onChange = (...change) => this.onLocal.emit(...change);

    this.#actions = {
      allow: (ids) => {
        this.#allowed = ids;
        this.#sendPermissions();
      },
      receive: () => {
        this.#updateSubscriptions();
        this.onCameras.emit();
      },
      stopMedia: () => this.local.stopAll('left-zone'),
    };
    this.#audience = new Audience(this.#actions);

    this.room
      // At the first possible moment, so that a new connection is never open to everyone.
      .on(RoomEvent.SignalConnected, () => this.#sendPermissions())
      .on(RoomEvent.TrackPublished, (publication, participant) => {
        this.#subscribe(publication, participant);
        this.onCameras.emit();
      })
      .on(RoomEvent.TrackUnpublished, () => this.onCameras.emit())
      .on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        const received = { track, from: participant.identity };
        this.received.set(track, received);
        this.onTrack.emit(received);
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        const received = this.received.get(track);
        if (this.received.delete(track) && received) this.onTrackGone.emit(received);
      })
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        this.speaking = new Set(speakers.map((speaker) => speaker.identity));
        this.onSpeaking.emit(this.speaking);
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => this.onPlayback.emit())
      .on(RoomEvent.Reconnecting, () => this.#setConnection('reconnecting'))
      .on(RoomEvent.Reconnected, () => {
        this.#updateSubscriptions();
        this.onCameras.emit();
        this.#dropStrays();
        this.#setConnection('connected');
      })
      .on(RoomEvent.Disconnected, (reason) => this.#lost(reason));
  }

  /** Whether sound can play. If not, call `startAudio` from a click. */
  get canPlay(): boolean {
    return this.room.canPlaybackAudio;
  }

  startAudio(): Promise<void> {
    return this.room.startAudio();
  }

  /**
   * Connects, or keeps the newest token for later when the connection still exists. Call it on
   * every welcome. Follow the result with `onConnection`; this never throws.
   */
  async connect(url: string, token: string): Promise<void> {
    if (this.#stopWatching.length === 0) this.#watch();
    this.#target = { url, token };
    this.#attempt = 0;
    await this.#closing;
    await this.#connect();
  }

  /** Follows a new peer set. Settles once the new people have access. */
  setPeers(update: PeersUpdate): Promise<void> {
    return this.#audience.update(update);
  }

  /** Connected people who have a camera on, whether or not we receive it. */
  get cameras(): string[] {
    return this.#audience.peers.filter((id) =>
      this.room.remoteParticipants.get(id)?.getTrackPublication(Track.Source.Camera),
    );
  }

  /** Receives only these cameras (FR-18). LiveKit pauses only pictures that have an element. */
  receiveCameras(ids: Iterable<string>): void {
    this.#wantedCameras = new Set(ids);
    this.#updateSubscriptions();
  }

  /** Turns everything off and leaves the call. `connect` can be used again afterwards. */
  async close(): Promise<void> {
    this.#target = null;
    this.#cancelRetry();
    for (const stop of this.#stopWatching.splice(0)) stop();
    // Devices are closed at once. Leaving the call takes the tracks out of it.
    this.local.stopAll('user').catch(() => {});
    this.#audience = new Audience(this.#actions);
    this.#actions.allow([]);
    this.#closing = this.room.disconnect();
    await this.#closing;
  }

  async #connect(): Promise<void> {
    this.#cancelRetry();
    const target = this.#target;
    // While LiveKit is connecting or restoring the connection itself, leave it to that.
    if (!target || this.room.state !== RoomState.Disconnected) return;
    this.#sendPermissions();
    try {
      await this.room.connect(target.url, target.token, { autoSubscribe: false });
    } catch {
      this.#tryLater();
      return;
    }
    if (!this.#target) return; // Closed meanwhile.
    this.#attempt = 0;
    this.#updateSubscriptions();
    this.onCameras.emit();
    this.#setConnection('connected');
    await this.#applySpeaker();
  }

  #lost(reason?: DisconnectReason): void {
    this.speaking = new Set();
    this.onSpeaking.emit(this.speaking);
    if (!this.#target) {
      this.#setConnection('disconnected');
      return;
    }
    // LiveKit has stopped our tracks. Say so, instead of starting them again (FR-37).
    this.local.stopAll('connection-lost').catch(() => {});
    if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
      // Kwek runs elsewhere now. Coming back by ourselves would throw the other one out (FR-43).
      this.#setConnection('disconnected');
    } else {
      this.#tryLater();
    }
  }

  #tryLater(): void {
    // A failed attempt can be reported twice: by LiveKit's event and by its promise.
    if (!this.#target || this.#retry !== undefined) return;
    const delay = RETRY_MS[this.#attempt++];
    this.#setConnection(delay === undefined ? 'disconnected' : 'reconnecting');
    if (delay !== undefined) this.#retry = setTimeout(() => void this.#connect(), delay);
  }

  #cancelRetry(): void {
    clearTimeout(this.#retry);
    this.#retry = undefined;
  }

  #setConnection(state: ConnectionState): void {
    if (state === this.connection) return;
    this.connection = state;
    this.onConnection.emit(state);
  }

  /** Nothing enters the call before the first permissions have been sent (P-1). */
  async #untilConnected(): Promise<void> {
    if (this.room.state !== RoomState.Disconnected && this.room.state !== RoomState.Connecting)
      return;
    await new Promise<void>((resolve) => this.room.once(RoomEvent.Connected, () => resolve()));
  }

  #sendPermissions(): void {
    this.room.localParticipant.setTrackSubscriptionPermissions(
      false,
      this.#allowed.map((participantIdentity) => ({ participantIdentity, allowAll: true })),
    );
  }

  /** LiveKit publishes again after a full reconnect; not what was turned off in the meantime. */
  #dropStrays(): void {
    const me = this.room.localParticipant;
    for (const { track } of [...me.trackPublications.values()]) {
      if (track?.mediaStreamTrack.readyState === 'ended') {
        me.unpublishTrack(track.mediaStreamTrack).catch(() => {});
      }
    }
  }

  #updateSubscriptions(): void {
    for (const participant of this.room.remoteParticipants.values()) {
      for (const publication of participant.trackPublications.values()) {
        this.#subscribe(publication, participant);
      }
    }
  }

  #subscribe(publication: RemoteTrackPublication, participant: RemoteParticipant): void {
    const wanted =
      this.#options.ignoreRules === true ||
      (this.#audience.peers.includes(participant.identity) &&
        (publication.source !== Track.Source.Camera ||
          this.#wantedCameras === null ||
          this.#wantedCameras.has(participant.identity)) &&
        // A hidden page receives no video, but the conversation goes on (NFR-10).
        !(document.hidden && publication.kind === Track.Kind.Video));
    if (publication.isDesired !== wanted) publication.setSubscribed(wanted);
  }

  #watch(): void {
    const visibility = () => this.#updateSubscriptions();
    document.addEventListener('visibilitychange', visibility);
    this.#stopWatching = [
      () => document.removeEventListener('visibilitychange', visibility),
      watchDevices(() => void this.#devicesChanged()),
    ];
    const { devices } = this.#options;
    if (devices) this.#stopWatching.push(devices.onChoice((kind) => void this.#chosen(kind)));
  }

  async #chosen(device: DeviceKind): Promise<void> {
    if (device === 'audiooutput') return this.#applySpeaker();
    const kind = device === 'audioinput' ? 'microphone' : 'camera';
    try {
      await this.local.switchDevice(kind);
    } catch (error) {
      this.onSwitchFailed.emit(kind, error);
    }
  }

  async #devicesChanged(): Promise<void> {
    await this.#applySpeaker();
    // Most browsers end the track of an unplugged device; some leave it silent.
    for (const kind of ['microphone', 'camera'] as const) {
      const track = this.local.track(kind);
      const id = track?.getSettings().deviceId;
      if (!track || !id || id === 'default' || id === 'communications') continue;
      const devices = await listDevices(DEVICE_OF[kind]);
      const named = devices.some((device) => device.label);
      if (named && !devices.some((device) => device.deviceId === id)) {
        if (this.local.track(kind) === track) void this.local.turnOff(kind, 'device-lost');
      }
    }
  }

  /** Sends sound to the chosen speaker, or to the system's default if it is not there. */
  async #applySpeaker(): Promise<void> {
    const { devices } = this.#options;
    if (!devices || !supportsAudioOutputSelection()) return;
    const { deviceId = '', missing } = await devices.resolve('audiooutput');
    if (missing && this.#speaker) this.onSpeakerLost.emit(missing);
    this.#speaker = deviceId;
    // LiveKit may have moved it by itself, so compare with what it uses.
    if ((this.room.getActiveDevice('audiooutput') ?? '') === deviceId) return;
    try {
      await this.room.switchActiveDevice('audiooutput', deviceId);
    } catch {
      this.#speaker = '';
      await this.room.switchActiveDevice('audiooutput', '').catch(() => {});
    }
  }
}
