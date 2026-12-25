"""Draws all artwork and makes the office map. Run: python3 tools/art/build.py (needs Pillow).

Writes the pictures in packages/client/public/art and packages/shared/assets/office.json."""

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw

import objects
import surfaces as s
from draw import *  # noqa: F403
from props import PROPS, SHADOW_ROOM

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'packages/client/public/art'
MAP = ROOT / 'packages/shared/assets/office.json'
OBJECTS = ROOT / 'packages/client/src/objects/sheet.json'
T = 16
W, H = 67, 55
# The house is an L around the garden: a wing over the whole width, and one to the south of it.
NORTH_END = 26  # The row of the wall between the north wing and the garden.
WEST_SIDE, WEST_END = 34, 52  # The column and the row of the outer walls of the west wing.

ground = Image.new('RGB', (W * T, H * T), GRASS)
walls = Image.new('RGBA', (W * T, H * T))
blocked, taken = set(), {}
props, zones, spawns = [], [], []
# Seats (FR-54), and what day and night change: rectangles in pixels, and lamps (FR-59).
seats, windows, lights = [], [], []

# How many tiles each object stands on; everything else on the floor takes one.
FOOTPRINTS = {
    'bookshelf': (2, 1),
    'low-shelf': (2, 1),
    'planter': (2, 1),
    'desk-up': (3, 1),
    'desk-down': (3, 1),
    'desk-left': (2, 2),
    'desk-right': (2, 2),
    'table-small': (3, 2),
    'table-medium': (4, 2),
    'table-long': (10, 2),
    'table-ten': (8, 2),
    'island': (6, 1),
    'stove': (6, 1),
    'sofa-coral-chair': (2, 1),
    'sofa-sage-chair': (2, 1),
    'sofa': (4, 1),
    'coffee-table': (3, 1),
    'whiteboard': (3, 1),
    'ping-pong': (5, 2),
    'kitchen': (6, 1),
    'fridge': (2, 1),
    'cafe-table': (2, 1),
    'printer': (2, 1),
    'bush': (2, 1),
    'flowers': (3, 1),
    'bench': (3, 1),
    'picnic-table': (4, 1),
    'rock': (2, 1),
}


def footprint(name):
    matches = [key for key in FOOTPRINTS if name.startswith(key)]
    return FOOTPRINTS[max(matches, key=len)] if matches else (1, 1)


def block(x, y, w, h):
    blocked.update((i, j) for i in range(x, x + w) for j in range(y, y + h))


def put(name, x, y, dx=0, dy=0, look=None):
    """Puts an object on the tiles from x, y, in the middle of their width. It blocks just those."""
    w, h = footprint(name)
    tiles = [(i, j) for i in range(x, x + w) for j in range(y, y + h)]
    return place(name, x * T + w * T // 2 + dx, (y + h) * T - 2 + dy, tiles, look)


def place(name, middle, base, tiles, look=None):
    """Puts an object at a place in pixels. Seats leave free the tiles where people sit down."""
    sits = seats_of(name, tiles, middle, base, look)
    for tile in tiles:
        if tile in taken or tile in blocked:
            raise ValueError(f'{name} stands on {taken.get(tile, "a wall")} at {tile}')
        taken[tile] = name
    blocked.update(tiles)
    for seat in sits:
        x, y, w, h = seat['tiles']
        blocked.difference_update((i, j) for i in range(x, x + w) for j in range(y, y + h))
        seats.append(seat)
    image = PROPS[name]
    # People stand before or behind an object by the line where it touches the floor.
    props.append((name, middle - image.width // 2, base + SHADOW_ROOM + 2, SHADOW_ROOM + 2 + 4, False))
    if name in LAMPS:
        x, y, radius = LAMPS[name]
        lights.append((middle + x, base - y, radius))
    return len(props) - 1


# The middle of the light, from the middle and the base of the object, and how far it reaches.
LAMPS = {'floor-lamp': (0, 30, 60), 'lantern': (0, 20, 56)}


def seats_of(name, tiles, middle, base, look):
    """People sit on chairs, armchairs, sofas, stools and benches."""
    x, y = min(tiles)
    w, h = max(tiles)[0] - x + 1, max(tiles)[1] - y + 1

    # Someone who sits with their back to us is behind the back of a chair or a sofa.
    behind = 'up' in name or name.endswith('-back')

    def seat(facing, x, w, feet_x, feet_y=base):
        return {'tiles': (x, y, w, h), 'facing': facing, 'feet': (feet_x, feet_y), 'behind': behind}

    if name.startswith('chair-'):
        return [seat(name.split('-')[1], x, w, middle)]
    if name.startswith('stool'):
        return [seat(look, x, w, middle)]
    if name.startswith('sofa') and name.endswith('-chair'):
        return [seat('down', x, w, middle)]
    if name.startswith('sofa'):
        facing = 'up' if name.endswith('-back') else 'down'
        # Over the back of a sofa we see their head and shoulders.
        feet = base - 12 if facing == 'up' else base
        return [seat(facing, x + 1, 1, middle - 11, feet), seat(facing, x + 2, 1, middle + 11, feet)]
    if name == 'bench':
        return [seat('down', x, 1, middle - 11), seat('down', x + 2, 1, middle + 11)]
    return []


def zone(zone_id, name, claimable, x, y, w, h):
    zones.append((zone_id, name, claimable, x, y, w, h))


# ---- Ground ----

random.seed(1)
s.grass(ground, 0, 0, W, H)
paint = ImageDraw.Draw(ground)
house = Image.new('RGB', ground.size)
s.planks(ImageDraw.Draw(house), 0, 0, W * T, H * T)
# The doorways to the garden: two to the south, and one to the east from the west wing.
OPENINGS = ((45, 47), (58, 60))
SIDE_DOOR = (30, 31)
# All doorways, also of the rooms: x, y, width and height in tiles. Nothing can be put there (FR-101).
DOORS = [
    *((first, NORTH_END, last + 1 - first, 1) for first, last in OPENINGS),
    (WEST_SIDE, SIDE_DOOR[0], 1, SIDE_DOOR[1] + 1 - SIDE_DOOR[0]),
    *((x, 9, 2, 1) for x in (6, 42, 53, 60)),
    (13, 33, 1, 2),
    (21, 47, 1, 2),
    (58, 48, 2, 1),
]
for box in (
    (10, 0, W * T - 10, NORTH_END * T + 8),
    (10, NORTH_END * T, WEST_SIDE * T + 8, WEST_END * T + 8),
    *((first * T, NORTH_END * T, (last + 1) * T, (NORTH_END + 1) * T) for first, last in OPENINGS),
    (WEST_SIDE * T, SIDE_DOOR[0] * T, (WEST_SIDE + 1) * T, (SIDE_DOOR[1] + 1) * T),
):
    ground.paste(house.crop(box), box[:2])

# ---- Meeting rooms ----

# All of them seat at least 10, and each group of desks has one near (FR-64, FR-67).
ROOMS = [
    ('room-oak', 'Oak room', 1, 2, 12, 7),
    ('room-willow', 'Willow room', 1, 30, 12, 7),
    ('room-birch', 'Birch room', 22, 45, 12, 7),
    ('room-fern', 'Fern room', 37, 2, 12, 7),
    ('room-linden', 'Linden hall', 50, 2, 16, 7),
    ('room-greenhouse', 'Greenhouse', 53, 41, 12, 7),
]
KITCHEN = (14, 2, 22, 7)
wall_paint = ImageDraw.Draw(walls)


def low(first, last, y, start=0, end=0):
    s.soft_shadow(walls, first * T + start, (y + 1) * T, (last + 1 - first) * T - start - end, 3)
    s.low_wall(wall_paint, first * T + start, (last + 1) * T - end, y)
    block(first, y, last + 1 - first, 1)


def side(x, y0, y1, ends=4):
    """The top of a wall from north to south, over the rows from y0 to y1."""
    s.soft_shadow(walls, x * T + 12, y0 * T, 3, (y1 + 1 - y0) * T)
    s.side_wall(wall_paint, x * T + 4, y0 * T, (y1 + 1) * T - T + ends)
    block(x, y0, 1, y1 - y0 + 1)


for _, _, x, y, w, h in ROOMS:
    s.carpet(paint, x, y, w, h)
s.kitchen_floor(paint, *KITCHEN)

s.soft_shadow(walls, 14, 2 * T, W * T - 28, 3)
s.tall_wall(wall_paint, 6, W * T - 6, 0)
block(0, 0, W, 2)
# These rooms have a tall wall of their own.
for x, y in ((0, 28), (21, 43), (52, 39)):
    s.soft_shadow(walls, (x + 1) * T, (y + 2) * T, 12 * T, 3)
    s.tall_wall(wall_paint, x * T + (4 if x else 6), (x + 13) * T + 12, y)
    block(x, y, 14, 2)
for x in (13, 36, 49):
    side(x, 0, 9)
for x in (52, 65):
    side(x, 39, 48)
side(13, 28, 32, T)
side(13, 35, 37)
side(21, 43, 46, T)
side(21, 49, WEST_END)
side(WEST_SIDE, NORTH_END, SIDE_DOOR[0] - 1, T)
side(WEST_SIDE, SIDE_DOOR[1] + 1, WEST_END)
block(0, 0, 1, H)
block(W - 1, 0, 1, H)
low(0, 5, 9, 6)
low(8, 13, 9, 0, 4)
low(36, 41, 9, 4)
low(44, 52, 9)
low(55, 59, 9)
low(62, 66, 9, 0, 6)
s.soft_shadow(walls, 14, 2 * T, 3, (WEST_END - 2) * T)
s.side_wall(wall_paint, 6, 0, WEST_END * T + 4)
s.side_wall(wall_paint, W * T - 14, 0, NORTH_END * T + 4)
low(0, 13, 37, 6, 4)
low(52, 57, 48, 4)
low(60, 65, 48, 0, 4)
low(WEST_SIDE, 44, NORTH_END, 4)
low(48, 57, NORTH_END)
low(61, 66, NORTH_END, 0, 6)
low(0, WEST_SIDE, WEST_END, 6, 4)

for zone_id, name, x, y, w, h in ROOMS:
    zone(zone_id, name, False, x, y, w, h)


def window(x, y):
    s.window(wall_paint, x, y)
    windows.append((x + 2, y + 2, 26, 13))


def table_for_ten(x, y, color):
    """A table with four chairs on each side and one at each end."""
    put('table-ten', x, y)
    for i in (0, 2, 5, 7):
        put(f'chair-down-{color}', x + i, y - 1, 0, 1)
        put(f'chair-up-{color}', x + i, y + 2, 0, -2)
    put(f'chair-right-{color}', x - 1, y + 1, 2, -4)
    put(f'chair-left-{color}', x + 8, y + 1, -2, -4)


# Oak
window(30, 7)
s.wall_screen(wall_paint, 90, 6)
window(162, 7)
table_for_ten(3, 4, 'green')
put('plant-round', 12, 2)
put('plant-tall', 1, 8)
# Willow
window(30, 28 * T + 7)
s.wall_screen(wall_paint, 90, 28 * T + 6)
window(162, 28 * T + 7)
table_for_ten(3, 32, 'coral')
put('plant-tall', 1, 30)
put('plant-round', 12, 30)
put('plant-small', 1, 36)
# Birch
top = 43 * T
s.picture(wall_paint, 374, top + 9, (250, 214, 150), SAGE)
s.wall_screen(wall_paint, 426, top + 6)
s.picture(wall_paint, 502, top + 9, (170, 210, 236), (150, 112, 180))
table_for_ten(24, 47, 'honey')
put('plant-tall', 22, 45)
put('low-shelf-plant', 32, 45, -2)
# Fern
window(614, 7)
s.wall_screen(wall_paint, 666, 6)
window(736, 7)
table_for_ten(39, 4, 'blue')
put('plant-round', 48, 2)
put('plant-small', 37, 8)
# Linden
for x in (814, 854, 974, 1014):
    window(x, 7)
s.wall_screen(wall_paint, 906, 6)
put('table-long', 53, 4)
for x in (53, 55, 57, 60, 62):
    put('chair-down-coral', x, 3, 0, 1)
    put('chair-up-coral', x, 6, 0, -2)
put('chair-right-coral', 52, 5, 2, -4)
put('chair-left-coral', 63, 5, -2, -4)
for name, y in (('plant-tall', 2), ('plant-round', 8)):
    put(name, 50, y)
    put(name, 65, y)
# Greenhouse
for x in (862, 898, 934, 970, 1006):
    window(x, 39 * T + 7)
table_for_ten(55, 43, 'green')
put('plant-tall', 53, 41)
put('plant-round', 64, 41)
put('plant-small', 53, 47)
put('plant-tall', 64, 47)

# ---- Kitchen, between the meeting rooms ----

s.wall_shelf(wall_paint, 254, 8)
window(308, 7)
s.wall_shelf(wall_paint, 352, 8)
s.clock(wall_paint, 492, 16)
window(516, 7)
put('plant-round', 14, 2)
put('kitchen', 15, 2)
put('stove', 21, 2)
put('fridge', 27, 2, -3)
put('water-cooler', 29, 2)
put('low-shelf-plant', 31, 2)
put('plant-tall', 35, 2)
put('island', 16, 5)
for x in (16, 18, 19, 21):
    put('stool', x, 6, 0, 2, 'up')
put('table-medium', 25, 5)
for x in (25, 28):
    put('chair-down-honey', x, 4, 0, 1)
    put('chair-up-honey', x, 7, 0, -2)
put('chair-right-honey', 24, 6, 2, -4)
put('chair-left-honey', 29, 6, -2, -4)
for y in (4, 7):
    put('cafe-table', 32, y)
    put('stool', 31, y, 1, 0, 'right')
    put('stool', 34, y, -1, 0, 'left')

# ---- Desks ----

RUGS = {
    'peach': (244, 206, 176),
    'sage': (198, 214, 178),
    'blue': (186, 206, 218),
    'honey': (244, 222, 164),
}
desk_count = 0


def desk(x, y, side, look, chair, rug, extra=None):
    """An area of 4 × 4 tiles with everything in its middle (FR-57). `side` is the way its owner
    looks. Beside a desk there is just enough room to pass."""
    global desk_count
    desk_count += 1
    zone(f'desk-{desk_count:02}', f'Desk {desk_count}', True, x, y, 4, 4)
    s.rug(paint, x, y, 4, 4, RUGS[rug])
    middle, top = x * T + 2 * T, y * T
    if side == 'up':
        screens = place(f'desk-up-{look}', middle, top + 42, [(x + 1, y + 2), (x + 2, y + 2)])
        place(f'chair-up-{chair}', middle, top + 54, [(x + 1, y + 3), (x + 2, y + 3)])
        spot = (x + 3, y)
    elif side == 'down':
        screens = place(f'desk-down-{look}', middle, top + 50, [(x + 1, y + 2), (x + 2, y + 2)])
        place(f'chair-down-{chair}', middle, top + 30, [(x + 1, y + 1), (x + 2, y + 1)])
        spot = (x + 3, y)
    elif side == 'left':
        tiles = [(x + i, y + j) for i in (0, 1) for j in (1, 2)]
        screens = place(f'desk-left-{look}', x * T + 14, top + 55, tiles)
        place(f'chair-left-{chair}', x * T + 36, top + 42, [(x + 2, y + 1), (x + 2, y + 2)])
        spot = (x, y)
    else:
        tiles = [(x + i, y + j) for i in (2, 3) for j in (1, 2)]
        screens = place(f'desk-right-{look}', x * T + 50, top + 55, tiles)
        place(f'chair-right-{chair}', x * T + 28, top + 42, [(x + 1, y + 1), (x + 1, y + 2)])
        spot = (x + 3, y)
    seats[-1]['screens'] = screens
    if extra:
        put(extra, *spot)


# Four groups of 8 desks, each with its own shape (FR-66).

# An L around the library, in the corner of the house.
desk(1, 12, 'left', 'a', 'green', 'sage')
desk(1, 16, 'left', 'b', 'honey', 'peach', 'plant-small')
desk(1, 20, 'left', 'a', 'blue', 'blue')
desk(1, 24, 'left', 'b', 'green', 'honey', 'plant-small')
desk(7, 12, 'down', 'a', 'coral', 'honey')
desk(11, 12, 'down', 'c', 'green', 'sage', 'plant-small')
desk(15, 12, 'down', 'b', 'blue', 'blue')
desk(19, 12, 'down', 'a', 'honey', 'peach', 'plant-round')

# An island with two rows back to back, and two desks at the east wall.
desk(47, 12, 'down', 'b', 'blue', 'peach', 'plant-small')
desk(51, 12, 'down', 'a', 'honey', 'blue')
desk(55, 12, 'down', 'c', 'coral', 'sage')
desk(47, 17, 'up', 'c', 'green', 'sage')
desk(51, 17, 'up', 'a', 'coral', 'honey', 'plant-small')
desk(55, 17, 'up', 'b', 'blue', 'peach')
desk(62, 13, 'right', 'b', 'green', 'honey', 'plant-small')
desk(62, 17, 'right', 'a', 'honey', 'blue')
for index, name in enumerate(('planter', 'low-shelf-plant', 'low-shelf-b', 'planter', 'low-shelf-a', 'planter')):
    put(name, 47 + index * 2, 16)

# A long bench in the west wing, where people look at each other over their screens.
for y, looks, chairs, rugs in (
    (25, 'ab', ('blue', 'coral'), ('sage', 'honey')),
    (29, 'ba', ('honey', 'green'), ('peach', 'blue')),
    (33, 'ab', ('coral', 'blue'), ('honey', 'sage')),
    (37, 'ba', ('green', 'honey'), ('blue', 'peach')),
):
    desk(22, y, 'right', looks[0], chairs[0], rugs[0])
    desk(26, y, 'left', looks[1], chairs[1], rugs[1])

# A U around a place to sit, with a view to the south.
desk(1, 39, 'left', 'b', 'coral', 'peach')
desk(1, 43, 'left', 'a', 'green', 'honey', 'plant-small')
desk(1, 48, 'down', 'a', 'blue', 'sage')
desk(5, 48, 'down', 'b', 'honey', 'blue', 'plant-small')
desk(9, 48, 'down', 'c', 'coral', 'peach')
desk(13, 48, 'down', 'a', 'green', 'honey', 'plant-round')
desk(14, 39, 'right', 'a', 'blue', 'blue', 'plant-small')
desk(14, 43, 'right', 'b', 'honey', 'sage')
s.big_rug(paint, 6, 39, 7, 8, (150, 178, 150), (226, 232, 206))
put('sofa-coral-chair', 7, 41)
put('sofa-coral-chair', 10, 41)
put('coffee-table', 8, 43)
put('stool', 8, 45, 0, 0, 'up')
put('stool', 10, 45, 0, 0, 'up')

# ---- Library, lounge and the rest of the open space ----

s.big_rug(paint, 7, 20, 11, 7, (150, 178, 150), (226, 232, 206))
for x, letter in ((8, 'a'), (10, 'b'), (13, 'c'), (15, 'b')):
    put(f'bookshelf-{letter}', x, 19)
put('floor-lamp', 12, 19)
put('sofa-sage-chair', 8, 22)
put('sofa-sage-chair', 15, 22)
put('coffee-table', 11, 22)
put('sofa-sage-back', 11, 25)
s.big_rug(paint, 25, 12, 12, 7, (240, 160, 120), (250, 214, 180))
put('sofa-coral', 29, 13)
put('sofa-sage-chair', 26, 13)
put('sofa-sage-chair', 34, 13)
put('floor-lamp', 28, 13)
put('plant-round', 33, 13)
put('coffee-table', 29, 15)
put('sofa-coral-back', 29, 17)
put('ping-pong', 39, 13)
put('planter', 38, 11)
put('planter', 43, 11)
put('plant-tall', 45, 19)
put('whiteboard', 15, 29)
put('printer', 19, 29)
put('plant-round', 14, 36)
put('low-shelf-plant', 16, 37)
put('floor-lamp', 19, 37)
put('plant-tall', 20, 51)
put('printer', 63, 23)
put('plant-tall', 65, 25)
put('low-shelf-a', 50, 25)
put('plant-tall', 52, 25)
put('low-shelf-plant', 41, 25)
put('plant-round', 43, 25)
put('plant-round', 33, 20)
for x, y in ((42, 21), (44, 21), (41, 22), (43, 22), (45, 22), (40, 23), (42, 23), (44, 23), (46, 23), (45, 24)):
    spawns.append((x, y))

# ---- Garden ----

TERRACE = (39, 27, 54, 30)
s.terrace(paint, *TERRACE)
x0, y0, x1, y1 = TERRACE
terrace_tiles = {(x, y) for x in range(x0, x1) for y in range(y0, y1)}
path = {(x, y) for x in range(35, 61) for y in (30, 31)}
path |= {(x, y) for x in (58, 59, 60) for y in range(27, 30)}
path |= {(x, y) for x in (45, 46, 47) for y in range(32, 52)}
path |= {(x, y) for x in range(48, 60) for y in (49, 50, 51)}
doorways = {(x, NORTH_END) for first, last in OPENINGS for x in range(first, last + 1)}
doorways |= {(WEST_SIDE, y) for y in SIDE_DOOR}
# The path fits closely to these and to the walls beside the door of the greenhouse.
s.path(ground, path, terrace_tiles | doorways | {(58, 48), (59, 48)})
s.path(ground, {(58, 48), (59, 48)}, path | {(58, 47), (59, 47), (57, 48), (60, 48)})
# People cannot walk on tiles with much water, except over the bridge.
water = s.pond(
    ground,
    [(45 * T, 36 * T, 118, 34), (50 * T, 35.6 * T, 84, 38), (40 * T, 36.6 * T, 66, 28)],
)
for x, y in ((608, 564), (676, 596), (810, 554), (832, 590), (688, 558)):
    paint.line([x, y, x + 12, y], fill=(220, 244, 250))
for x, y, flower in ((630, 580, True), (656, 608, False), (798, 582, False), (840, 572, True), (780, 600, True), (698, 574, False)):
    s.lily(paint, x, y, flower)
s.bridge(paint, 45, 33, 39, 3)
for x in range(W):
    for y in range(H):
        cover = water.crop((x * T, y * T, x * T + T, y * T + T)).histogram()[255]
        if cover > 0.25 * T * T and not 45 <= x <= 47:
            blocked.add((x, y))
            taken[x, y] = 'the pond'

s.hedge(walls, W, H, NORTH_END + 1, [(0, 0, W, NORTH_END + 1), (0, 0, WEST_SIDE + 1, WEST_END + 1)])
block(0, H - 2, W, 2)

for x, y in ((46.5, NORTH_END), (59.5, NORTH_END)):
    props.append(('doormat', round(x * T) - 20, y * T - 1, 0, True))

for x in (41, 51):
    put('parasol-table', x, 28)
    put('stool', x - 1, 28, -4, 0, 'right')
    put('stool', x + 1, 28, 4, 0, 'left')
for x in (39, 52):
    put('planter', x, 27)
for x, name in ((35, 'flowers-warm'), (55, 'flowers-cool'), (61, 'flowers-warm')):
    put(name, x, 27)
for name, x, y in (
    ('tree', 37, 42),
    ('tree-blossom', 42, 41),
    ('tree-pine', 36, 46),
    ('tree', 41, 49),
    ('tree-blossom', 37, 50),
    ('tree', 63, 33),
    ('tree-blossom', 58, 37),
    ('tree-pine', 65, 37),
    ('tree', 50, 43),
    ('tree-pine', 49, 47),
    ('tree-blossom', 63, 51),
    ('bench', 38, 32),
    ('bench', 52, 32),
    ('bench', 42, 44),
    ('picnic-table', 59, 34),
    ('picnic-table', 60, 37),
    ('picnic-table', 38, 45),
    ('bush', 63, 29),
    ('bush', 35, 40),
    ('bush', 50, 51),
    ('rock', 43, 47),
    ('rock', 55, 38),
    ('reeds', 42, 32),
    ('reeds', 56, 35),
    ('reeds', 36, 38),
    ('birdhouse', 56, 33),
    ('lantern', 44, 32),
    ('lantern', 57, 32),
    ('lantern', 36, 29),
    ('lantern', 44, 40),
    ('lantern', 48, 40),
    ('lantern', 48, 48),
    ('lantern', 44, 49),
    ('lantern', 61, 49),
):
    put(name, x, y)


# ---- Files ----


def tileset():
    """Cuts the pictures into tiles, keeping each different one once."""
    found, tiles, layers = {}, [], []

    def number(tile):
        key = tile.tobytes()
        if key not in found:
            tiles.append(tile)
            found[key] = len(tiles)
        return found[key]

    mark = Image.new('RGBA', (T, T), (226, 72, 72, 150))
    number(mark)
    for picture in (ground.convert('RGBA'), walls):
        data = []
        for y in range(H):
            for x in range(W):
                tile = picture.crop((x * T, y * T, x * T + T, y * T + T))
                data.append(number(tile) if tile.getbbox() else 0)
        layers.append(data)
    rows = -(-len(tiles) // 16)
    sheet = Image.new('RGBA', (16 * T, rows * T))
    for index, tile in enumerate(tiles):
        sheet.paste(tile, (index % 16 * T, index // 16 * T))
    return sheet, layers


def atlas():
    """Packs the objects in rows, tallest first, with a free pixel between them."""
    used = {name for name, *_ in props}
    used |= {f'{name}-on' for name in used if f'{name}-on' in PROPS}
    x = y = row = 0
    width, frames = 512, {}
    names = sorted(used, key=lambda n: (-PROPS[n].height, n))
    for name in names:
        w, h = PROPS[name].size
        if x + w > width:
            x, y, row = 0, y + row + 1, 0
        frames[name] = (x, y, w, h)
        x, row = x + w + 1, max(row, h)
    sheet = Image.new('RGBA', (width, y + row))
    for name, (x, y, *_) in frames.items():
        sheet.paste(PROPS[name], (x, y))
    data = {
        'frames': {
            name: {
                'frame': {'x': x, 'y': y, 'w': w, 'h': h},
                'rotated': False,
                'trimmed': False,
                'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h},
                'sourceSize': {'w': w, 'h': h},
            }
            for name, (x, y, w, h) in sorted(frames.items())
        },
        'meta': {
            'image': 'props.png',
            'format': 'RGBA8888',
            'size': {'w': sheet.width, 'h': sheet.height},
            'scale': '1',
        },
    }
    return sheet, data


def tiled(sheet, floor, wall):
    ids = iter(range(1, 10_000))

    def shape(name, x, y, w=0, h=0, **properties):
        kinds = {bool: 'bool', int: 'int', str: 'string'}
        return {
            'id': next(ids),
            'name': name,
            'type': '',
            'x': x,
            'y': y,
            'width': w,
            'height': h,
            'rotation': 0,
            'visible': True,
            **({} if w or h else {'point': True}),
            'properties': [{'name': k, 'type': kinds[type(v)], 'value': v} for k, v in properties.items()],
        }

    layers = []

    def layer(name, **content):
        common = {'id': len(layers) + 1, 'name': name, 'x': 0, 'y': 0, 'opacity': 1, 'visible': True}
        layers.append({**common, **content})

    def tile_layer(name, data, **content):
        layer(name, type='tilelayer', width=W, height=H, data=data, **content)

    tile_layer('floor', floor)
    tile_layer('walls', wall)
    tile_layer('above', [0] * (W * H))
    tile_layer('collision', [int((x, y) in blocked) for y in range(H) for x in range(W)], visible=False)
    objects = {'type': 'objectgroup', 'draworder': 'topdown'}
    things = []
    for name, x, bottom, baseline, is_flat in props:
        w, h = PROPS[name].size
        # Tiled gives the top left corner of a rectangle; ours is the bottom left one.
        extra = {'flat': True} if is_flat else {'baseline': baseline}
        things.append(shape(name, x, bottom, w, h, **extra))
    layer('props', objects=things, **objects)
    areas = [
        shape(name, x * T, y * T, w * T, h * T, id=zone_id, claimable=claimable)
        for zone_id, name, claimable, x, y, w, h in zones
    ]
    layer('zones', objects=areas, **objects)
    layer('spawns', objects=[shape('', x * T + 8, y * T + 8) for x, y in spawns], **objects)
    chairs = []
    for seat in seats:
        x, y, w, h = (tiles * T for tiles in seat['tiles'])
        feet_x, feet_y = seat['feet']
        found = {'behind': True} if seat['behind'] else {}
        if 'screens' in seat:
            found['screens'] = things[seat['screens']]['id']
        chairs.append(shape('', x, y, w, h, facing=seat['facing'], feetX=feet_x, feetY=feet_y, **found))
    layer('seats', objects=chairs, **objects)
    # Names on the map for places that are not private.
    kitchen = shape('Kitchen', *(tiles * T for tiles in KITCHEN))
    layer('places', objects=[kitchen], **objects)
    houses = (
        (6, 0, W * T - 12, (NORTH_END + 1) * T),
        (6, (NORTH_END + 1) * T, WEST_SIDE * T + 6, (WEST_END - NORTH_END) * T),
        (52 * T + 4, 39 * T, 13 * T + 8, 10 * T),
    )
    layer('indoors', objects=[shape('', *area) for area in houses], **objects)
    layer('windows', objects=[shape('', *area) for area in windows], **objects)
    layer('lights', objects=[shape('', x, y, radius=radius) for x, y, radius in lights], **objects)
    layer('doors', objects=[shape('', *(tiles * T for tiles in door)) for door in DOORS], **objects)
    return {
        'compressionlevel': -1,
        'width': W,
        'height': H,
        'infinite': False,
        'layers': layers,
        'nextlayerid': len(layers) + 1,
        'nextobjectid': next(ids),
        'orientation': 'orthogonal',
        'renderorder': 'right-down',
        'tiledversion': '1.10.2',
        'tileheight': T,
        'tilewidth': T,
        'tilesets': [
            {
                'columns': 16,
                'firstgid': 1,
                'image': '../../client/public/art/tiles.png',
                'imageheight': sheet.height,
                'imagewidth': sheet.width,
                'margin': 0,
                'name': 'garden-house',
                'spacing': 0,
                'tilecount': 16 * sheet.height // T,
                'tileheight': T,
                'tilewidth': T,
            }
        ],
        'type': 'map',
        'version': '1.10',
    }


def main():
    ART.mkdir(parents=True, exist_ok=True)
    MAP.parent.mkdir(parents=True, exist_ok=True)
    tiles, (floor, wall) = tileset()
    tiles.save(ART / 'tiles.png', optimize=True)
    sheet, frames = atlas()
    sheet.save(ART / 'props.png', optimize=True)
    (ART / 'props.json').write_text(json.dumps(frames, indent=2) + '\n')
    things, places = objects.sheet()
    things.save(ART / 'objects.png', optimize=True)
    OBJECTS.parent.mkdir(parents=True, exist_ok=True)
    OBJECTS.write_text(json.dumps(places, indent=2) + '\n')
    MAP.write_text(json.dumps(tiled(tiles, floor, wall), separators=(',', ':')) + '\n')
    print(f'{16 * tiles.height // T} tiles, {len(frames["frames"])} kinds of objects, {len(props)} placed')


if __name__ == '__main__':
    main()
