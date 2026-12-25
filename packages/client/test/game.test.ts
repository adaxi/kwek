// @vitest-environment happy-dom
import { facing, step, STILL, type Direction, type Point } from '@kwek/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asciiMap } from '../../shared/test/ascii-map.ts';
import { Keys } from '../src/game/keys.ts';
import { Prediction } from '../src/game/prediction.ts';
import { DELAY_MS, Track } from '../src/game/track.ts';
import {
  changeZoom,
  chooseZoom,
  rememberedZoom,
  rememberZoom,
  viewStart,
  Zoom,
} from '../src/game/view.ts';
import { Walker } from '../src/game/walker.ts';

const OPEN: ReadonlySet<string> = new Set();
const RIGHT: Direction = { dx: 1, dy: 0 };
const DOWN: Direction = { dx: 0, dy: 1 };

describe('prediction (P-2)', () => {
  const map = asciiMap('##########', '#        #', '#   #    #', '#        #', '##########');
  const start = { x: 1.5, y: 1.5 };

  /** Runs the same steps on a server that answers `delay` steps later. */
  function play(directions: Direction[], delay: number, lose = new Set<number>()) {
    const prediction = new Prediction(map);
    prediction.reset(start);
    let server: Point = start;
    const answers: { at: Point; ack: number }[] = [];
    const jumps: boolean[] = [];
    directions.forEach((direction, index) => {
      prediction.move(index + 1, direction, OPEN);
      if (!lose.has(index)) server = step(map, server, direction);
      answers.push({ at: server, ack: index + 1 });
      const answer = answers[index - delay];
      if (answer) jumps.push(prediction.reconcile(answer.at, answer.ack, OPEN));
    });
    return { prediction, server, answers, jumps };
  }
  const walk = [...Array<Direction>(20).fill(RIGHT), ...Array<Direction>(8).fill(DOWN)];

  it('moves at once and needs no correction when the server agrees', () => {
    const { prediction, server, jumps } = play(walk, 5);
    expect(prediction.position).toEqual(server);
    expect(prediction.shown(1)).toEqual(server);
    expect(jumps).not.toContain(true);
  });

  it('ends where the server says when a step was dropped, without a visible jump', () => {
    const { prediction } = play(walk.slice(0, 6), 10);
    const before = prediction.shown(1);
    // The server refused step 3; everything else is confirmed.
    const truth = [1, 2, 4, 5, 6].reduce<Point>((at) => step(map, at, RIGHT), start);
    expect(prediction.reconcile(truth, 6, OPEN)).toBe(false);
    expect(prediction.position).toEqual(truth);
    expect(prediction.shown(1).x).toBeCloseTo(before.x);
    expect(prediction.settled).toBe(false);
    prediction.rest();
    for (let i = 0; i < 30; i++) prediction.settle(33);
    expect(prediction.shown(1)).toEqual(truth);
    expect(prediction.settled).toBe(true);
  });

  it('applies unconfirmed steps on top of a late answer', () => {
    const { prediction } = play(walk.slice(0, 4), 10);
    prediction.reconcile(start, 0, OPEN);
    const expected = walk.slice(0, 4).reduce<Point>((at, d) => step(map, at, d), start);
    expect(prediction.position).toEqual(expected);
  });

  it('jumps when the server puts us somewhere else (FR-30)', () => {
    const { prediction } = play(walk, 0);
    expect(prediction.reconcile({ x: 7.5, y: 3.5 }, 99, OPEN)).toBe(true);
    expect(prediction.shown(0)).toEqual({ x: 7.5, y: 3.5 });
    expect(prediction.settled).toBe(true);
  });
});

describe('walking to a tapped place (FR-45, AC-35)', () => {
  const map = asciiMap(
    '############',
    '#          #',
    '#  AAA###  #',
    '#  AAA  #  #',
    '#  AAA  #  #',
    '#          #',
    '############',
  );

  function follow(walker: Walker, from: Point, limit = 600) {
    const path = [from];
    for (let i = 0; i < limit; i++) {
      const at = path.at(-1)!;
      const direction = walker.next(at, OPEN);
      if (direction.dx === 0 && direction.dy === 0) break;
      path.push(step(map, at, direction));
    }
    return path;
  }
  const tile = ({ x, y }: Point) => [Math.floor(x), Math.floor(y)];

  it.each([
    [1.5, 3.5],
    [1.31, 1.69],
    [2.69, 4.4],
  ])('goes around walls and areas from %d, %d', (x, y) => {
    const walker = new Walker(map);
    walker.goTo({ x: 7.2, y: 3.8 }, { x, y }, OPEN);
    expect(walker.destination).toEqual({ x: 7.5, y: 3.5 });
    const path = follow(walker, { x, y });
    expect(tile(path.at(-1)!)).toEqual([7, 3]);
    expect(path.some((at) => at.x >= 3 && at.x < 6 && at.y >= 2 && at.y < 5)).toBe(false);
    expect(walker.destination).toBeNull();
  });

  it('changes the destination with a second tap and stops when told', () => {
    const walker = new Walker(map);
    walker.goTo({ x: 10.5, y: 1.5 }, { x: 1.5, y: 1.5 }, OPEN);
    const halfway = follow(walker, { x: 1.5, y: 1.5 }, 20).at(-1)!;
    walker.goTo({ x: 1.5, y: 5.5 }, halfway, OPEN);
    expect(tile(follow(walker, halfway).at(-1)!)).toEqual([1, 5]);
    walker.goTo({ x: 10.5, y: 1.5 }, halfway, OPEN);
    walker.stop();
    expect(walker.next(halfway, OPEN)).toEqual(STILL);
  });

  it('looks for the way again when an area closes', () => {
    const walker = new Walker(map);
    const from = { x: 1.5, y: 3.5 };
    walker.goTo({ x: 4.5, y: 3.5 }, from, OPEN);
    expect(walker.destination).toEqual({ x: 4.5, y: 3.5 });
    walker.replan(from, new Set(['A']));
    expect(tile(walker.destination!)).not.toEqual([4, 3]);
  });

  it('gives up when it gets nowhere', () => {
    const walker = new Walker(map);
    const from = { x: 1.5, y: 1.5 };
    walker.goTo({ x: 10.5, y: 5.5 }, from, OPEN);
    let steps = 0;
    while (walker.next(from, OPEN) !== STILL && steps < 100) steps++;
    expect(steps).toBeLessThan(40);
    expect(walker.destination).toBeNull();
  });
});

describe('the movement of others (FR-7, NFR-2)', () => {
  it('is smooth between positions and ends at the last', () => {
    const track = new Track({ x: 1, y: 1 }, 'down');
    track.push({ x: 1.33, y: 1 }, 'right', 1000);
    track.push({ x: 1.66, y: 1 }, 'right', 1066);
    const seen: number[] = [];
    for (let now = 1000; now < 1200; now += 10) seen.push(track.at(now).x);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen.slice(1).map((x, i) => x - seen[i]!))).toBeLessThan(0.08);
    expect(track.at(1066 + DELAY_MS)).toMatchObject({ x: 1.66, facing: 'right', moving: true });
    expect(track.at(1400)).toEqual({
      x: 1.66,
      y: 1,
      facing: 'right',
      moving: false,
      active: false,
    });
  });

  it('starts within the time that is allowed after a long rest', () => {
    const track = new Track({ x: 1, y: 1 }, 'down');
    track.push({ x: 1.33, y: 1 }, 'right', 60_000);
    expect(track.at(60_000).x).toBe(1);
    expect(track.at(60_060).x).toBeGreaterThan(1.05);
  });

  it('jumps over long distances', () => {
    const track = new Track({ x: 1, y: 1 }, 'down');
    track.push({ x: 9, y: 9 }, 'up', 1000);
    expect(track.at(1000)).toMatchObject({ x: 9, y: 9, moving: false, active: false });
  });
});

describe('movement keys (FR-6)', () => {
  let keys: Keys;
  const onPress = vi.fn();
  beforeEach(() => {
    onPress.mockClear();
    keys = new Keys(onPress);
  });
  afterEach(() => {
    keys.destroy();
    document.body.replaceChildren();
  });
  const press = (code: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init }),
    );
  const release = (code: string) =>
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));

  it('goes by the place of a key, so ZQSD works on a Belgian keyboard', () => {
    press('KeyW', { key: 'z' });
    press('KeyA', { key: 'q' });
    expect(keys.direction).toEqual({ dx: -1, dy: -1, run: false });
    expect(facing(keys.direction, 'down')).toBe('left');
    release('KeyA');
    expect(keys.direction).toEqual({ dx: 0, dy: -1, run: false });
  });

  it('cancels opposite keys and lets go when the window loses focus', () => {
    press('ArrowLeft');
    press('ArrowRight');
    press('ArrowDown');
    expect(keys.direction).toEqual({ dx: 0, dy: 1, run: false });
    window.dispatchEvent(new Event('blur'));
    expect(keys.direction).toEqual({ ...STILL, run: false });
  });

  it('runs while Shift is down, also when it was pressed first (FR-53)', () => {
    press('ShiftLeft', { shiftKey: true });
    press('KeyD', { shiftKey: true });
    expect(keys.direction).toEqual({ dx: 1, dy: 0, run: true });
    release('ShiftLeft');
    expect(keys.direction).toEqual({ dx: 1, dy: 0, run: false });
  });

  it('leaves typing, dialogs and shortcuts alone', () => {
    const input = document.createElement('input');
    document.body.append(input);
    press('KeyA', {}, input);
    press('KeyA', { ctrlKey: true });
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    press('ArrowUp');
    expect(keys.direction).toEqual({ ...STILL, run: false });
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('the view (P-5)', () => {
  it('uses whole device pixels: about 3 on computers and 2 on phones', () => {
    expect(chooseZoom(1440, 900, 1)).toBe(3);
    expect(chooseZoom(1440, 900, 1.25)).toBe(4);
    expect(chooseZoom(390, 844, 3)).toBe(6);
    expect(chooseZoom(844, 390, 3)).toBe(6);
  });

  it('zooms in steps of whole pixels, between 1 and 6 CSS pixels (FR-71)', () => {
    expect(changeZoom(3, 1, 1)).toBe(4);
    expect(changeZoom(3, -1, 1)).toBe(2);
    expect(changeZoom(1, -1, 1)).toBe(1);
    expect(changeZoom(6, 1, 1)).toBe(6);
    expect(changeZoom(6, 1, 2)).toBe(8);
    expect(changeZoom(12, 1, 2)).toBe(12);
  });

  describe('while scrolling (FR-71)', () => {
    /** Draws 60 frames per second until it rests, and returns every zoom that was drawn. */
    const glide = (zoom: Zoom, from: number) => {
      const drawn = [zoom.value];
      for (let now = from; !zoom.resting && now < from + 2000; now += 16) {
        zoom.advance(16, now);
        drawn.push(zoom.value);
      }
      return drawn;
    };

    it('glides one step for a click of the wheel, and rests on a whole pixel', () => {
      for (const distance of [53, 100, 120, 240]) {
        const zoom = new Zoom();
        zoom.set(3);
        zoom.scroll(-distance, 'wheel', 1, 0);
        const drawn = glide(zoom, 0);
        expect(zoom.value).toBe(4);
        expect(drawn.length).toBeGreaterThan(10);
        const jumps = drawn.slice(1).map((value, i) => value - drawn[i]!);
        expect(Math.min(...jumps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...jumps)).toBeLessThan(0.4);
      }
    });

    it('follows small distances of a touchpad, and does not start by accident', () => {
      const zoom = new Zoom();
      zoom.set(3);
      for (let i = 0; i < 20; i++) {
        zoom.scroll(8, 'wheel', 1, i * 16);
        zoom.advance(16, i * 16);
      }
      expect(zoom.value).toBeLessThan(2.2);
      glide(zoom, 320);
      expect(zoom.value).toBe(1);
      zoom.set(3);
      zoom.scroll(-5, 'wheel', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBe(3);
    });

    it('stops at any size with Shift, and returns to whole ones without', () => {
      const zoom = new Zoom();
      zoom.set(3);
      zoom.scroll(-100, 'fine', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBeCloseTo(3.12, 5);
      zoom.scroll(-30, 'fine', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBeCloseTo(3.157, 3);
      zoom.scroll(-100, 'wheel', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBe(4);
      zoom.set(3.5);
      zoom.scroll(100, 'wheel', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBe(3);
      for (let i = 0; i < 99; i++) zoom.scroll(100, 'fine', 1, 0);
      glide(zoom, 0);
      expect(zoom.value).toBe(1);
    });

    it('stays between the smallest and the largest', () => {
      const zoom = new Zoom();
      zoom.set(5);
      for (let i = 0; i < 9; i++) zoom.scroll(-100, 'wheel', 1, 0);
      expect(Math.max(...glide(zoom, 0))).toBe(6);
    });
  });

  it('remembers the zoom, also for a screen with other pixels (FR-71)', () => {
    localStorage.clear();
    expect(rememberedZoom(1)).toBeNull();
    rememberZoom(8, 2);
    expect(rememberedZoom(2)).toBe(8);
    expect(rememberedZoom(1)).toBe(4);
    rememberZoom(3.37, 1);
    expect(rememberedZoom(1)).toBeCloseTo(3.37, 5);
    expect(rememberedZoom(2)).toBeCloseTo(6.74, 5);
    rememberZoom(7, 2);
    expect(rememberedZoom(1)).toBe(4);
    localStorage.setItem('kwek.zoom', 'nonsense');
    expect(rememberedZoom(1)).toBeNull();
    localStorage.clear();
  });

  it('follows without leaving the map, and centres a small map', () => {
    expect(viewStart(500, 200, 1000)).toBe(400);
    expect(viewStart(10, 200, 1000)).toBe(0);
    expect(viewStart(990, 200, 1000)).toBe(800);
    expect(viewStart(50, 200, 100)).toBe(-50);
  });
});
