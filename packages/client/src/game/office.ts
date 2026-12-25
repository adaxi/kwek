import {
  DECORATIONS,
  TILE_SIZE,
  type Decoration,
  type DeskSetup,
  type Facing,
  type GameMap,
  type Point,
  type TiledMap,
  type TiledObject,
  type Zone,
} from '@kwek/shared';
import * as Phaser from 'phaser';
import { Picture } from '../avatars/picture.ts';
import { drawSheet, FRAMES, knownLook } from '../avatars/sheet.ts';
import { deskParts, FRAMES as OBJECTS, SHEET } from '../objects/pictures.ts';

/** What is drawn over what. Standing things add their base line, so nearer covers farther. */
export const Depth = {
  floor: 0,
  walls: 1,
  windows: 1.5,
  flat: 2,
  zone: 3,
  ring: 4,
  marker: 5,
  shadow: 6,
  standing: 10,
  above: 1_000_000,
  /** What is not there yet, while someone decorates. */
  plan: 999_999,
  night: 1_000_001,
  glow: 1_000_002,
};

/** What the light is multiplied by, from day over dawn and dusk to night (FR-59). */
const LIGHT = {
  garden: { day: 0xffffff, dusk: 0xffc8a0, night: 0x4a5690 },
  indoors: { day: 0xffffff, dusk: 0xfff0dc, night: 0xd2cce6 },
};
const NIGHT_WINDOW = 0x1c2448;
/** The foot of a decoration in its drawing, and in its tile, from the lower edge. */
const FOOT = { drawing: 3, tile: 3 };
/** How far a decoration gives light. */
const CANDLE = 30;
/** The grass, which goes on beyond the edge of the map on a large screen. */
const GRASS = 0x86c068;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Ready {
  resolve(office: Office): void;
  reject(error: Error): void;
}

/** The office itself: tiles, furniture and marks on the ground. People are added by the game. */
export class Office extends Phaser.Scene {
  readonly #map: TiledMap;
  readonly #ready: Ready;
  #zone!: Phaser.GameObjects.Graphics;
  #marker!: Phaser.GameObjects.Image;
  #night!: Phaser.GameObjects.Graphics;
  #windows!: Phaser.GameObjects.Graphics;
  readonly #lamps: Phaser.GameObjects.Image[] = [];
  /** The desks, by their number in the map, with the glow of their screens. */
  readonly #desks = new Map<
    number,
    {
      name: string;
      image: Phaser.GameObjects.Image;
      glow: Phaser.GameObjects.Image;
      /** What its owner put on it, and the drawings of that. */
      setup: DeskSetup | null;
      parts: Phaser.GameObjects.Image[];
    }
  >();
  readonly #decorations = new Map<
    number,
    { image: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null }
  >();
  #closedTiles!: Phaser.GameObjects.Graphics;
  #aim!: Phaser.GameObjects.Image;
  #lit: ReadonlySet<number> = new Set();
  /** From 0, night, to 1, day. */
  #daylight = 1;
  /** Called for each frame, before it is drawn. */
  onFrame: (now: number) => void = () => undefined;

  constructor(map: TiledMap, ready: Ready) {
    super('office');
    this.#map = map;
    this.#ready = ready;
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) =>
      this.#ready.reject(new Error(`Could not load ${file.key}.`)),
    );
    this.load.image('tiles', '/art/tiles.png');
    this.load.image('objects', SHEET);
    this.load.atlas('props', '/art/props.png', '/art/props.json');
  }

  create(): void {
    this.cache.tilemap.add('office', {
      format: Phaser.Tilemaps.Formats.TILED_JSON,
      data: this.#map,
    });
    const map = this.make.tilemap({ key: 'office' });
    const tiles = map.addTilesetImage(map.tilesets[0]!.name, 'tiles')!;
    map.createLayer('floor', tiles)?.setDepth(Depth.floor);
    map.createLayer('walls', tiles)?.setDepth(Depth.walls);
    map.createLayer('above', tiles)?.setDepth(Depth.above);
    const objects = this.textures.get('objects');
    for (const [name, { x, y, width, height }] of OBJECTS) {
      objects.add(name, 0, x, y, width, height);
    }
    this.#oval('shadow', 9, 3, { fill: 'rgb(30 20 50 / 0.24)' });
    this.#oval('ring', 14, 7, { fill: 'rgb(255 255 255 / 0.3)', line: 'rgb(255 255 255 / 0.9)' });
    this.#oval('marker', 7, 4, { fill: 'rgb(255 250 235 / 0.75)', line: '#c4452f' });
    this.#glow('lamp', 0xffb45a);
    this.#glow('screen', 0x5ab4ff);
    this.#furnish();
    this.#windows = this.add.graphics().setDepth(Depth.windows);
    this.#night = this.add
      .graphics()
      .setDepth(Depth.night)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.#zone = this.add.graphics().setDepth(Depth.zone);
    this.#marker = this.add.image(0, 0, 'marker').setDepth(Depth.marker).setVisible(false);
    this.#closedTiles = this.add.graphics().setDepth(Depth.plan);
    this.#aim = this.add.image(0, 0, 'objects', 'cake').setOrigin(0.5, 1).setDepth(Depth.plan);
    this.#aim.setVisible(false);
    this.cameras.main.setOrigin(0, 0).setRoundPixels(false);
    this.#ready.resolve(this);
  }

  override update(now: number): void {
    this.onFrame(now);
  }

  /** The pictures of an avatar, drawn the first time that someone has it. */
  avatarTexture(look: number): string {
    const key = `avatar-${look}`;
    if (this.textures.exists(key)) return key;
    const texture = this.textures.addCanvas(key, drawSheet(knownLook(look)))!;
    for (let i = 0; i < FRAMES; i++) {
      texture.add(i, 0, i * Picture.WIDTH, 0, Picture.WIDTH, Picture.HEIGHT);
    }
    return key;
  }

  /** Forgets the avatars that nobody has any more. */
  keepAvatars(looks: ReadonlySet<number>): void {
    for (const key of this.textures.getTextureKeys()) {
      const look = /^avatar-(\d+)$/.exec(key)?.[1];
      if (look && !looks.has(Number(look))) this.textures.remove(key);
    }
  }

  /** Marks the private zone we are in (FR-16). */
  showZone(zone: Zone | undefined): void {
    this.#zone.clear();
    if (!zone) return;
    const [x, y, width, height] = [zone.x, zone.y, zone.width, zone.height].map(
      (tiles) => tiles * TILE_SIZE,
    ) as [number, number, number, number];
    this.#zone.fillStyle(0xfffbe0, 0.22).fillRect(x, y, width, height);
    this.#zone.fillStyle(0xfffbe0, 0.9);
    this.#zone.fillRect(x, y, width, 1).fillRect(x, y + height - 1, width, 1);
    this.#zone.fillRect(x, y + 1, 1, height - 2).fillRect(x + width - 1, y + 1, 1, height - 2);
  }

  /** Marks where a tapped walk ends (FR-45). */
  showDestination(at: Point | null): void {
    this.#marker.setVisible(at !== null);
    if (at) this.#marker.setPosition(at.x * TILE_SIZE, at.y * TILE_SIZE);
  }

  get lit(): ReadonlySet<number> {
    return this.#lit;
  }

  /** Turns the screens of these desks on, and all others off (FR-58). */
  showScreens(lit: ReadonlySet<number>): void {
    if (lit.size === this.#lit.size && [...lit].every((id) => this.#lit.has(id))) return;
    this.#lit = lit;
    for (const id of this.#desks.keys()) this.#drawDesk(id);
    this.#showGlows();
  }

  /** Shows what people have on their desks, by the number of the desk in the map (FR-106). */
  showSetups(setups: ReadonlyMap<number, DeskSetup>): void {
    for (const [id, desk] of this.#desks) {
      const setup = setups.get(id) ?? null;
      if (JSON.stringify(setup) === JSON.stringify(desk.setup)) continue;
      desk.setup = setup;
      this.#drawDesk(id);
    }
  }

  #drawDesk(id: number): void {
    const desk = this.#desks.get(id)!;
    const { name, image, setup } = desk;
    const on = this.#lit.has(id);
    for (const part of desk.parts) part.destroy();
    desk.parts = [];
    if (!setup) {
      image.setTexture('props', on ? `${name}-on` : name);
      return;
    }
    const [top, ...others] = deskParts(name.split('-')[1] as Facing, setup, on);
    image.setTexture('objects', top!.frame);
    desk.parts = others.map(({ frame, x, y }, i) =>
      this.add
        .image(image.x + x, image.y - image.height + y, 'objects', frame)
        .setOrigin(0, 0)
        // Before the desk, but behind who stands before it.
        .setDepth(image.depth + (i + 1) / 100),
    );
  }

  /** Shows what people put in the shared space (FR-104). */
  showDecorations(decorations: readonly Decoration[]): void {
    const now = new Set(decorations.map(({ id }) => id));
    for (const [id, { image, glow }] of this.#decorations) {
      if (now.has(id)) continue;
      image.destroy();
      glow?.destroy();
      this.#decorations.delete(id);
    }
    for (const { id, kind, x, y } of decorations) {
      if (this.#decorations.has(id) || !OBJECTS.has(kind)) continue;
      const [middle, foot] = footOf(x, y);
      const image = this.add
        .image(middle, foot + FOOT.drawing, 'objects', kind)
        .setOrigin(0.5, 1)
        .setDepth(Depth.standing + foot);
      const light = DECORATIONS[kind]?.light;
      const glow = light ? this.#addGlow('lamp', middle, foot - light, CANDLE) : null;
      this.#decorations.set(id, { image, glow });
    }
    this.#showGlows();
  }

  /** The nearest decoration of which the drawing is at this place, in pixels of art. */
  decorationAt(x: number, y: number): number | null {
    let found: number | null = null;
    let depth = -Infinity;
    for (const [id, { image }] of this.#decorations) {
      if (image.depth < depth || !image.getBounds().contains(x, y)) continue;
      found = id;
      depth = image.depth;
    }
    return found;
  }

  /** Marks the tiles where nothing can stand, while someone chooses a place (FR-102). */
  showClosedTiles(map: GameMap, isFree: ((x: number, y: number) => boolean) | null): void {
    this.#closedTiles.clear();
    if (!isFree) return;
    this.#closedTiles.fillStyle(0x4a1f2c, 0.42);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const start = x;
        while (x < map.width && !isFree(x, y)) x++;
        if (x === start) continue;
        const box = { x: start, y, width: x - start, height: 1 };
        this.#fill(this.#closedTiles, {
          x: box.x * TILE_SIZE,
          y: box.y * TILE_SIZE,
          width: box.width * TILE_SIZE,
          height: TILE_SIZE,
        });
      }
    }
  }

  /** Shows an object where it would go. */
  showAim(kind: string | null, at: Point | null, allowed: boolean): void {
    this.#aim.setVisible(kind !== null && at !== null);
    if (kind === null || at === null) return;
    const [middle, foot] = footOf(at.x, at.y);
    this.#aim
      .setFrame(kind)
      .setPosition(middle, foot + FOOT.drawing)
      .setAlpha(allowed ? 0.85 : 0.45)
      .setTint(allowed ? 0xffffff : 0xff6a6a);
  }

  /** Makes one decoration stand out. */
  showSelected(id: number | null): void {
    for (const [key, { image }] of this.#decorations) {
      if (key === id) image.setTint(0xffe27a);
      else image.clearTint();
    }
  }

  /** Colours everything for the time of day. Returns whether that changed anything. */
  showDaylight(daylight: number): boolean {
    if (daylight === this.#daylight) return false;
    this.#daylight = daylight;
    this.#night.clear();
    this.#windows.clear();
    if (daylight < 1) {
      const indoors = this.#objects('indoors');
      const whole = {
        x: 0,
        y: 0,
        width: this.#map.width * TILE_SIZE,
        height: this.#map.height * TILE_SIZE,
      };
      this.#night.fillStyle(lightColour(LIGHT.garden, daylight));
      for (const box of around(whole, indoors)) this.#fill(this.#night, box);
      this.#night.fillStyle(lightColour(LIGHT.indoors, daylight));
      for (const box of indoors) this.#fill(this.#night, box);
      this.#windows.fillStyle(NIGHT_WINDOW, 0.88 * (1 - daylight));
      for (const box of this.#objects('windows')) this.#fill(this.#windows, box);
    }
    this.cameras.main.setBackgroundColor(multiply(GRASS, lightColour(LIGHT.garden, daylight)));
    this.#showGlows();
    return true;
  }

  #showGlows(): void {
    // Lamps go on halfway through dusk.
    const strength = Math.max(0, 1 - this.#daylight * 1.6);
    for (const { glow } of this.#decorations.values()) {
      // Weaker than a lamp, because people can put many of them together.
      glow?.setVisible(strength > 0).setAlpha(strength * 0.6);
    }
    for (const lamp of this.#lamps) lamp.setVisible(strength > 0).setAlpha(strength);
    for (const [id, { glow }] of this.#desks) {
      glow.setVisible(strength > 0 && this.#lit.has(id)).setAlpha(strength * 0.8);
    }
  }

  #fill(graphics: Phaser.GameObjects.Graphics, { x, y, width, height }: Box): void {
    graphics.fillRect(x, y, width, height);
  }

  #objects(layer: string): readonly TiledObject[] {
    return this.#map.layers.find(({ name }) => name === layer)?.objects ?? [];
  }

  #furnish(): void {
    for (const { id, name, x, y, width, height, properties } of this.#objects('props')) {
      const property = (key: string) => properties?.find((item) => item.name === key)?.value;
      const depth =
        property('flat') === true
          ? Depth.flat
          : Depth.standing + y - Number(property('baseline') ?? 0);
      const image = this.add.image(x, y, 'props', name).setOrigin(0, 1).setDepth(depth);
      if (this.textures.get('props').has(`${name}-on`)) {
        const glow = this.#addGlow('screen', x + width / 2, y - height * 0.7, 34);
        this.#desks.set(id, { name, image, glow, setup: null, parts: [] });
      }
    }
    for (const { x, y, properties } of this.#objects('lights')) {
      const radius = Number(properties?.find((item) => item.name === 'radius')?.value ?? 50);
      this.#lamps.push(this.#addGlow('lamp', x, y, radius));
    }
  }

  #addGlow(key: string, x: number, y: number, radius: number): Phaser.GameObjects.Image {
    return this.add
      .image(x, y, key)
      .setDisplaySize(2 * radius, 2 * radius)
      .setDepth(Depth.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
  }

  /** A round light in a few steps, like the rest of the art. */
  #glow(key: string, colour: number): void {
    const radius = 64;
    const texture = this.textures.createCanvas(key, 2 * radius, 2 * radius)!;
    const context = texture.getContext();
    const { red, green, blue } = Phaser.Display.Color.ValueToColor(colour);
    context.fillStyle = `rgb(${red} ${green} ${blue} / 0.045)`;
    for (const part of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1]) {
      context.beginPath();
      context.arc(radius, radius, radius * part, 0, 2 * Math.PI);
      context.fill();
    }
    texture.refresh();
  }

  /** Draws an oval pixel by pixel, because a smooth one does not fit the art. */
  #oval(key: string, rx: number, ry: number, colours: { fill: string; line?: string }): void {
    const texture = this.textures.createCanvas(key, 2 * rx, 2 * ry)!;
    const context = texture.getContext();
    const inside = (x: number, y: number) =>
      ((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1;
    for (let y = 0; y < 2 * ry; y++) {
      for (let x = 0; x < 2 * rx; x++) {
        if (!inside(x, y)) continue;
        const edge = !(
          inside(x - 1, y) &&
          inside(x + 1, y) &&
          inside(x, y - 1) &&
          inside(x, y + 1)
        );
        context.fillStyle = edge && colours.line ? colours.line : colours.fill;
        context.fillRect(x, y, 1, 1);
      }
    }
    texture.refresh();
  }
}

/** The middle of the foot of a decoration on a tile, in pixels of art. */
const footOf = (x: number, y: number): [number, number] => [
  (x + 0.5) * TILE_SIZE,
  (y + 1) * TILE_SIZE - FOOT.tile,
];

function lightColour(
  { day, dusk, night }: { day: number; dusk: number; night: number },
  daylight: number,
): number {
  const [from, to, part] =
    daylight < 0.5 ? [night, dusk, daylight * 2] : [dusk, day, daylight * 2 - 1];
  const mix = (shift: number) => {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    return Math.round(a + (b - a) * part) << shift;
  };
  return mix(16) | mix(8) | mix(0);
}

function multiply(a: number, b: number): number {
  const part = (shift: number) =>
    Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255) << shift;
  return part(16) | part(8) | part(0);
}

/** The part of `whole` outside `holes`, as rectangles that do not overlap. */
export function around(whole: Box, holes: readonly Box[]): Box[] {
  const rows = new Set([whole.y, whole.y + whole.height]);
  for (const { y, height } of holes) rows.add(y).add(y + height);
  const edges = [...rows].sort((a, b) => a - b);
  const boxes: Box[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const y = edges[i]!;
    const height = edges[i + 1]! - y;
    let x = whole.x;
    const here = holes
      .filter((hole) => hole.y <= y && hole.y + hole.height > y)
      .sort((a, b) => a.x - b.x);
    for (const hole of here) {
      if (hole.x > x) boxes.push({ x, y, width: hole.x - x, height });
      x = Math.max(x, hole.x + hole.width);
    }
    const end = whole.x + whole.width;
    if (end > x) boxes.push({ x, y, width: end - x, height });
  }
  return boxes;
}
