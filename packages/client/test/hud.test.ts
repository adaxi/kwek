// @vitest-environment happy-dom
import type { TiledMap } from '@kwek/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DevicePreferences, Game, HudOptions } from '../src/contracts.ts';
import type { MediaKind } from '../src/media/local-media.ts';
import type { MediaSession } from '../src/media/media-session.ts';
import { Emitter } from '../src/net/emitter.ts';
import { Space, type Person } from '../src/net/space.ts';
import { createHud } from '../src/ui/hud.ts';

vi.mock('@kwek/shared/office.json', () => {
  const zone = (id: string, name: string, claimable: boolean, x: number) => ({
    id: x,
    name,
    x: x * 16,
    y: 0,
    width: 16,
    height: 16,
    properties: [
      { name: 'id', value: id },
      { name: 'claimable', value: claimable },
    ],
  });
  const map: TiledMap = {
    width: 4,
    height: 1,
    tilewidth: 16,
    tileheight: 16,
    layers: [
      { name: 'collision', type: 'tilelayer', data: [0, 0, 0, 0] },
      {
        name: 'zones',
        type: 'objectgroup',
        objects: [
          zone('desk-1', 'Desk 1', true, 0),
          zone('desk-2', 'Desk 2', true, 1),
          zone('oak', 'Oak room', false, 2),
        ],
      },
      {
        name: 'spawns',
        type: 'objectgroup',
        objects: [{ id: 9, name: '', x: 56, y: 8, width: 0, height: 0 }],
      },
      { name: 'seats', type: 'objectgroup', objects: [] },
    ],
  };
  return { default: map };
});

function fakeMedia() {
  const on = new Set<MediaKind>();
  const onLocal = new Emitter<[MediaKind, boolean, string | null]>();
  const turnOff = (kind: MediaKind, reason = 'user') => {
    if (on.delete(kind)) onLocal.emit(kind, false, reason);
    return Promise.resolve();
  };
  return {
    onLocal,
    onTrack: new Emitter(),
    onTrackGone: new Emitter(),
    onCameras: new Emitter(),
    onSpeaking: new Emitter<[ReadonlySet<string>]>(),
    onSwitchFailed: new Emitter(),
    onOtherDevice: new Emitter(),
    onSpeakerLost: new Emitter<[string]>(),
    received: new Map(),
    cameras: [] as string[],
    speaking: new Set<string>(),
    receiveCameras: vi.fn(),
    local: {
      isOn: (kind: MediaKind) => on.has(kind),
      track: () => undefined,
      turnOff,
      stopAll: (reason: string) => Promise.all([...on].map((kind) => turnOff(kind, reason))),
      turnOn: vi.fn((kind: MediaKind) => {
        on.add(kind);
        onLocal.emit(kind, true, null);
        return Promise.resolve();
      }),
    },
  };
}

describe('the controls', () => {
  let space: Space;
  let media: ReturnType<typeof fakeMedia>;
  let parent: HTMLElement;
  let destroy: () => void;
  const walkTo = vi.fn();
  const decorate = vi.fn<Game['decorate']>();

  const button = (name: string) =>
    [...parent.querySelectorAll('button')].find(
      (item) => !item.hidden && (item.getAttribute('aria-label') ?? item.textContent) === name,
    );
  const notices = () => parent.querySelector('.hud-notices')?.textContent ?? '';
  const status = () => parent.querySelector('.hud-status')?.textContent ?? '';
  const person = (id: string, displayName: string) =>
    space.people.set(id, {
      id,
      displayName,
      media: { microphone: true, camera: false, screen: false },
    } as Person);
  const move = (zone: string | null, peers: string[] = []) => {
    space.zone = zone;
    space.peers = peers;
    space.onPeers.emit({ zone, peers });
    vi.advanceTimersByTime(200);
  };
  const makeAway = (id: string, minutes: number | null) => {
    const until = minutes === null ? null : performance.now() + minutes * 60_000;
    Object.assign(space.people.get(id)!, { unavailableUntil: until });
    space.onPeople.emit();
  };
  const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));
  const areas = (owners: Record<string, string | null>) => {
    space.areas = Object.entries(owners).map(([id, ownerId]) => ({
      id,
      ownerId,
      ownerName: ownerId && (space.people.get(ownerId)?.displayName ?? null),
    }));
    space.onAreas.emit();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    space = new Space('ws://test');
    space.selfId = 'me';
    media = fakeMedia();
    person('me', 'Me');
    person('ada', 'Ada <b>');
    parent = document.createElement('div');
    document.body.append(parent);
    const hud = createHud(options());
    destroy = () => hud.destroy();
  });
  function options(): HudOptions {
    const devices: DevicePreferences = {
      resolve: () => Promise.resolve({}),
      choose: () => {},
      onChoice: () => () => {},
    };
    return {
      parent,
      space,
      media: media as unknown as MediaSession,
      devices,
      isAdmin: false,
      onSpeaking: () => {},
      walkTo,
      decorate,
      menu: [],
    };
  }
  afterEach(() => {
    destroy();
    expect(parent.childElementCount).toBe(0);
    parent.remove();
    vi.useRealTimers();
  });

  it('starts off, and walking around turns nothing on (FR-13, FR-33, AC-19)', () => {
    move(null, ['ada']);
    move('oak', ['ada']);
    expect(button('microphone')?.getAttribute('aria-pressed')).toBe('false');
    expect(button('camera')?.getAttribute('aria-pressed')).toBe('false');
    expect(media.local.turnOn).not.toHaveBeenCalled();
  });

  it('turns on by a click or key, and tells the others (FR-13)', async () => {
    const setMedia = vi.spyOn(space, 'setMedia');
    button('microphone')?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(button('microphone')?.getAttribute('aria-pressed')).toBe('true');
    expect(setMedia).toHaveBeenLastCalledWith({ microphone: true, camera: false, screen: false });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
    expect(button('microphone')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('does not take letters that someone types', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
    expect(media.local.turnOn).not.toHaveBeenCalled();
    input.remove();
  });

  it('explains a blocked microphone (FR-41)', async () => {
    vi.stubGlobal('navigator', { mediaDevices: new EventTarget() });
    media.local.turnOn.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
    button('microphone')?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(notices()).toContain('The microphone is blocked.');
    expect(button('microphone')?.getAttribute('aria-pressed')).toBe('false');
    vi.unstubAllGlobals();
  });

  it('shows the zone and who is inside, as plain text (FR-16)', () => {
    move('oak', ['ada']);
    expect(status()).toContain('Oak room');
    expect(status()).toContain('Ada <b>');
    expect(notices()).toContain('You entered Oak room.');
    move(null);
    expect(notices()).toContain('You left Oak room.');
    expect(parent.querySelector<HTMLElement>('.hud-status > :last-child')?.hidden).toBe(true);
  });

  it('says why the microphone is off after leaving a zone (FR-34)', async () => {
    move('oak');
    await media.local.turnOn('microphone');
    void media.local.turnOff('microphone', 'left-zone');
    move(null);
    expect(notices()).toContain('You left Oak room, so your microphone is off.');
  });

  it('tells a removed person by whom and for how long (FR-30, AC-21)', () => {
    move('desk-1', ['ada']);
    space.onRemoved.emit({
      type: 'removed',
      area: 'desk-1',
      ownerName: 'Ada',
      remainingMs: 600_000,
    });
    move(null);
    expect(notices()).toContain('Ada asked you to leave Desk 1. You can come back in 10 minutes');
    expect(notices()).not.toContain('You left');
  });

  it('claims a free desk, but offers no meeting room (FR-28, AC-15)', () => {
    const claim = vi.spyOn(space, 'claim');
    areas({ 'desk-1': null, 'desk-2': 'ada' });
    move('oak');
    expect(button('Claim Desk 1')).toBeUndefined();
    move('desk-1');
    button('Claim Desk 1')?.click();
    expect(claim).toHaveBeenCalledWith('desk-1');
  });

  it('leads someone without a desk to a free one, and offers it there (FR-28)', () => {
    const claim = vi.spyOn(space, 'claim');
    areas({ 'desk-1': 'ada', 'desk-2': null });
    move(null);
    button('Desk')?.click();
    expect(parent.querySelector('.desk-panel')?.textContent).toContain('There is 1 left.');
    button('Walk to a free desk')?.click();
    expect(walkTo).toHaveBeenLastCalledWith({ x: 1.5, y: 0.5 });
    expect(parent.querySelector('.desk-panel')).toBeNull();
    expect(button('Claim this desk')).toBeUndefined();
    move('desk-2');
    expect(status()).not.toContain('null');
    button('Claim this desk')?.click();
    expect(claim).toHaveBeenCalledWith('desk-2');
    areas({ 'desk-1': 'ada', 'desk-2': 'me' });
    move(null);
    expect(button('Claim this desk')).toBeUndefined();
    button('My desk')?.click();
    expect(button('Give up this desk')).toBeDefined();
    button('Walk to my desk')?.click();
    expect(walkTo).toHaveBeenCalledTimes(2);
  });

  it('says that every desk is taken', () => {
    areas({ 'desk-1': 'ada', 'desk-2': 'bo' });
    move(null);
    button('Desk')?.click();
    expect(parent.querySelector('.desk-panel')?.textContent).toContain('All desks are taken now.');
    expect(button('Walk to a free desk')).toBeUndefined();
  });

  it('lets the owner remove and readmit people (FR-30)', () => {
    const remove = vi.spyOn(space, 'remove');
    const readmit = vi.spyOn(space, 'readmit');
    areas({ 'desk-1': 'me' });
    move('desk-1', ['ada']);
    button('My desk')?.click();
    button('Remove Ada <b>')?.click();
    expect(remove).toHaveBeenCalledWith('desk-1', 'ada');
    space.blocks = [
      { personId: 'ada', displayName: 'Ada', remainingMs: 0, until: performance.now() + 90_000 },
    ];
    space.onAreas.emit();
    expect(parent.querySelector('.desk-panel')?.textContent).toContain('Ada, for 2 minutes');
    button('Let Ada back in')?.click();
    expect(readmit).toHaveBeenCalledWith('desk-1', 'ada');
  });

  it('shows whose desk it is, without controls for visitors (FR-29, AC-17)', () => {
    areas({ 'desk-2': 'ada' });
    move('desk-2');
    button('Desk')?.click();
    expect(parent.querySelector('.desk-panel')?.textContent).toContain('belongs to Ada <b>');
    expect(button('Release this desk')).toBeUndefined();
  });

  it('says who can see a share (FR-21)', async () => {
    await media.local.turnOn('screen');
    move(null, ['ada']);
    expect(status()).toContain('You are sharing your screen with Ada <b>.');
    button('Stop sharing')?.click();
    expect(media.local.isOn('screen')).toBe(false);
  });

  it('turns everything off when unavailable, and refuses to turn on (FR-49, AC-37)', async () => {
    const setUnavailable = vi.spyOn(space, 'setUnavailable');
    await media.local.turnOn('microphone');
    press('b');
    expect(setUnavailable).toHaveBeenLastCalledWith(15);
    makeAway('me', 15);
    expect(media.local.isOn('microphone')).toBe(false);
    expect(status()).toContain('Unavailable for 15 minutes');
    media.local.turnOn.mockClear();
    button('microphone')?.click();
    expect(media.local.turnOn).not.toHaveBeenCalled();
    expect(notices()).toContain('your microphone stays off');
    vi.advanceTimersByTime(61_000);
    expect(status()).toContain('Unavailable for 14 minutes');
    press('b');
    expect(setUnavailable).toHaveBeenLastCalledWith(0);
    makeAway('me', null);
    expect(notices()).toContain('You are available again. Your microphone is still off.');
    expect(media.local.isOn('microphone')).toBe(false);
  });

  it('offers 15, 30 and 60 minutes, also from the menu (FR-47)', () => {
    const setUnavailable = vi.spyOn(space, 'setUnavailable');
    button('Menu')?.click();
    button('Be unavailable…')?.click();
    button('1 hour')?.click();
    expect(setUnavailable).toHaveBeenLastCalledWith(60);
  });

  it('lists people inside who are unavailable (FR-48, AC-38)', () => {
    Object.assign(space.people.get('ada')!, { x: 2.5, y: 0.5 });
    makeAway('ada', 30);
    move('oak');
    expect(status()).toContain('Inside with you: Ada <b> (unavailable).');
  });

  it('sends an emoji from the picker and remembers it (FR-68, FR-70)', async () => {
    vi.useRealTimers();
    localStorage.clear();
    const showEmoji = vi.spyOn(space, 'showEmoji');
    button('Show an emoji')?.click();
    await vi.waitFor(() => expect(parent.querySelector('.emoji-grid')).not.toBeNull());
    const search = parent.querySelector<HTMLInputElement>('.emoji-picker input')!;
    search.value = 'thumbs up';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(showEmoji).toHaveBeenCalledWith('👍');
    expect(parent.querySelector('.emoji-picker')).toBeNull();
    press('e');
    await vi.waitFor(() =>
      expect(parent.querySelector('[aria-label="Last used"] button')?.textContent).toBe('👍'),
    );
  });

  it('lists everyone with where they are, and follows them (FR-117, FR-118, AC-74)', () => {
    Object.assign(space.people.get('ada')!, { x: 2.5, y: 0.5, online: true });
    makeAway('ada', 30);
    const list = () => parent.querySelector('.people-panel')?.textContent ?? '';
    button('People in the office: 2')?.click();
    expect(list()).toContain('Me (you)');
    expect(list()).toContain('Ada <b>Oak room, unavailable for 30 minutes');
    expect(button('Go to Me')).toBeUndefined();
    Object.assign(space.people.get('ada')!, { x: 1.5, unavailableUntil: null });
    space.onPositions.emit(0);
    expect(list()).toContain('Ada <b>Desk 2WaveGo to');
    space.people.delete('ada');
    space.onPeople.emit();
    expect(list()).toContain('Nobody else is here now.');
    expect(button('People in the office: 1')).toBeDefined();
    press('p');
    expect(parent.querySelector('.people-panel')).toBeNull();
  });

  it('turns everything off before going to someone, and says so (FR-122, AC-75)', async () => {
    button('microphone')?.click();
    await vi.advanceTimersByTimeAsync(0);
    const goTo = vi.spyOn(space, 'goTo').mockImplementation(() => {
      expect(media.local.isOn('microphone')).toBe(false);
    });
    press('p');
    button('Go to Ada <b>')?.click();
    expect(goTo).toHaveBeenCalledWith('ada');
    expect(parent.querySelector('.people-panel')).toBeNull();
    space.onPeers.emit({ zone: 'oak', peers: ['ada'] });
    space.onArrived.emit('ada');
    vi.advanceTimersByTime(200);
    expect(notices()).toContain('You are with Ada <b> in Oak room.');
    expect(notices()).toContain('Your microphone is off.');
  });

  it('shows every key with ?, but not while typing (FR-124, AC-78)', () => {
    press('?');
    const dialog = document.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Keyboard shortcuts');
    const keys = [...dialog.querySelectorAll('kbd')].map((key) => key.textContent);
    expect(keys).toEqual(expect.arrayContaining(['M', 'V', 'B', 'E', 'P', 'X', '?', 'Esc']));
    dialog.remove();
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
    expect(document.querySelector('dialog')).toBeNull();
    input.remove();
  });

  it('shows a wave until it is closed, with a way to go there (FR-128, AC-80)', () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    const title = document.title;
    space.onWavedAt.emit('ada');
    expect(document.title).toContain('👋 Ada <b>');
    vi.advanceTimersByTime(3_600_000);
    expect(notices()).toContain('Ada <b> waves at you.');
    window.dispatchEvent(new Event('focus'));
    expect(document.title).toBe(title);
    const goTo = vi.spyOn(space, 'goTo').mockReturnValue();
    button('Go to Ada <b>')?.click();
    expect(goTo).toHaveBeenCalledWith('ada');
    expect(notices()).not.toContain('waves at you');
  });

  it('offers to wave, but not at someone unavailable (FR-127, FR-130, AC-81)', () => {
    const wave = vi.spyOn(space, 'wave').mockReturnValue();
    Object.assign(space.people.get('ada')!, { x: 2.5, y: 0.5, online: true });
    makeAway('ada', null);
    press('p');
    button('Wave at Ada <b>')?.click();
    expect(wave).toHaveBeenCalledWith('ada');
    makeAway('ada', 15);
    expect(button('Wave at Ada <b>')).toBeUndefined();
    expect(button('Go to Ada <b>')).toBeDefined();
  });

  it('asks once to allow notifications, and only a click asks the browser (FR-129)', async () => {
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    localStorage.clear();
    const open = () => {
      destroy();
      const hud = createHud(options());
      destroy = () => hud.destroy();
    };
    open();
    expect(notices()).toContain('Do you want to be notified');
    expect(requestPermission).not.toHaveBeenCalled();
    button('Allow notifications')?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(requestPermission).toHaveBeenCalledOnce();
    open();
    expect(notices()).not.toContain('Do you want to be notified');
    button('Menu')?.click();
    expect(button('Allow notifications')).toBeDefined();
    vi.unstubAllGlobals();
    localStorage.clear();
  });
});
