"""Furniture, plants and garden objects of plan P-5, each with its soft shadow on the floor."""

import random

from PIL import Image, ImageDraw

from draw import *  # noqa: F403

SHADOW_ROOM = 3  # Rows below the object for its shadow.
BOOKS = [(222, 92, 84), (84, 142, 190), (246, 196, 88), (110, 170, 120), (240, 236, 226), (150, 108, 176)]
SCREEN, SCREEN_BACK = (120, 206, 214), (78, 82, 110)
POT, POT_LIGHT, POT_DARK = (214, 116, 86), (238, 150, 114), (178, 88, 72)

PROPS = {}


def prop(name, w, h, shadow=1.0):
    """Registers a drawing of w × h px. It may draw from 2, 2, which leaves room for the outline."""

    def register(draw):
        layer = Image.new('RGBA', (w + 4, h + 4))
        draw(ImageDraw.Draw(layer))
        layer = outline(layer)
        image = Image.new('RGBA', (w + 4, h + 4 + SHADOW_ROOM))
        if shadow:
            half = (w / 2 + 1) * shadow
            soft = ImageDraw.Draw(image)
            bottom = h + 2
            soft.ellipse([w / 2 + 2 - half, bottom - 3, min(w + 3, w / 2 + 3 + half), bottom + 4], fill=SHADOW)
        image.alpha_composite(layer)
        PROPS[name] = image
        return draw

    return register


# ---- Bookshelves ----


def books(q, x, bottom, w, height):
    end = x + w
    while x < end:
        width = min(random.choice((2, 3)), end - x)
        tall = random.randint(height - 3, height)
        rect(q, x, bottom - tall, width, tall, random.choice(BOOKS))
        x += width + random.choice((0, 0, 0, 1, 3))


def shelf(w, rows):
    h = rows * 11 + 5

    def draw(q):
        rect(q, 2, 2, w, h, WOOD)
        for row in range(rows):
            rect(q, 4, 5 + row * 11, w - 4, 9, shade(WOOD, 0.6))
            books(q, 4, 14 + row * 11, w - 4, 8)
        rect(q, 2, 2, w, 2, light(WOOD))
        rect(q, w, 4, 2, h - 2, shade(WOOD, 0.85))

    return h, draw


random.seed(7)
for letter in 'abc':
    height, drawing = shelf(28, 3)
    prop(f'bookshelf-{letter}', 28, height)(drawing)
for letter in 'ab':
    height, drawing = shelf(28, 1)
    prop(f'low-shelf-{letter}', 28, height)(drawing)


@prop('low-shelf-plant', 28, 26)
def _(q):
    rect(q, 2, 12, 28, 16, WOOD)
    rect(q, 4, 16, 24, 10, shade(WOOD, 0.6))
    books(q, 4, 26, 12, 8)
    rect(q, 19, 20, 7, 6, CREAM)
    rect(q, 2, 12, 28, 2, light(WOOD))
    for x, y, r in ((9, 7, 4), (13, 8, 3), (6, 9, 3)):
        oval(q, x, y, r, r, LEAF)
    rect(q, 7, 5, 2, 1, LEAF_LIGHT)
    rect(q, 11, 7, 2, 1, LEAF_LIGHT)
    rect(q, 20, 8, 7, 4, BLUE)
    rect(q, 21, 6, 6, 2, CORAL)


# ---- Plants ----


@prop('plant-round', 16, 25)
def _(q):
    for x, y, r in ((9, 8, 6), (5, 12, 4), (14, 12, 4), (9, 14, 5)):
        oval(q, x, y, r, r, LEAF)
    for x, y in ((7, 6), (4, 11), (12, 5), (13, 11)):
        oval(q, x, y, 2, 1, mix(LEAF, (255, 255, 200), 0.4))
    oval(q, 9, 17, 5, 2, shade(LEAF, 0.7))
    rounded(q, 5, 18, 9, 9, 2, POT)
    rect(q, 5, 18, 9, 2, POT_LIGHT)
    rect(q, 12, 20, 2, 6, POT_DARK)


@prop('plant-tall', 18, 31)
def _(q):
    dark, bright = shade(LEAF, 0.78), mix(LEAF, (255, 255, 200), 0.35)
    rect(q, 10, 12, 2, 12, (116, 92, 70))
    for x, y, rx, ry, color in (
        (6, 8, 4, 3, dark),
        (15, 9, 4, 3, dark),
        (11, 5, 4, 3, LEAF),
        (5, 14, 3, 2, LEAF),
        (16, 15, 3, 3, LEAF),
        (10, 12, 4, 3, LEAF),
        (11, 18, 5, 2, dark),
    ):
        oval(q, x, y, rx, ry, color)
    for x, y in ((5, 7), (10, 4), (14, 8), (9, 11), (15, 14), (4, 13)):
        rect(q, x, y, 3, 1, bright)
    rounded(q, 6, 23, 11, 10, 2, CREAM)
    rect(q, 6, 23, 11, 2, WHITE)
    rect(q, 14, 25, 3, 7, shade(CREAM, 0.82))


@prop('plant-small', 12, 17)
def _(q):
    for a, b in (((4, 4), (7, 11)), ((8, 2), (8, 11)), ((12, 4), (9, 11)), ((2, 8), (6, 12)), ((13, 8), (10, 12))):
        q.line([a, b], fill=LEAF, width=2)
    rect(q, 8, 3, 1, 7, LEAF_LIGHT)
    rounded(q, 4, 11, 9, 8, 2, (120, 150, 190))
    rect(q, 4, 11, 9, 2, (160, 186, 216))
    rect(q, 11, 13, 2, 5, (92, 118, 156))


@prop('planter', 28, 19)
def _(q):
    random.seed(3)
    for x in range(5, 29, 4):
        y = random.choice((5, 6, 7))
        oval(q, x, y + 1, 3, 4, LEAF if x % 8 == 5 else shade(LEAF, 0.86))
        rect(q, x - 1, y - 1, 2, 1, LEAF_LIGHT)
    rect(q, 2, 11, 28, 10, WOOD)
    rect(q, 2, 11, 28, 2, light(WOOD))
    rect(q, 2, 16, 28, 1, shade(WOOD, 0.82))
    rect(q, 2, 20, 28, 1, shade(WOOD, 0.7))


# ---- Desks and chairs ----

DESK_W = 42


def desk_top(q, wood):
    dark = shade(wood, 0.7)
    rect(q, 3, 22, 4, 8, dark)
    rect(q, 39, 22, 4, 8, dark)
    rect(q, 2, 18, DESK_W, 8, shade(wood, 0.8))
    rounded(q, 2, 10, DESK_W, 12, 2, wood)
    rect(q, 3, 10, DESK_W - 2, 1, light(wood, 0.35))


def mug(q, x, y, color):
    rect(q, x, y, 4, 4, color)
    rect(q, x, y, 4, 1, shade(color, 0.6))


def desk_lamp(q, x, y):
    rect(q, x, y + 9, 5, 2, (90, 86, 104))
    rect(q, x + 2, y + 3, 1, 6, (90, 86, 104))
    rounded(q, x - 1, y, 7, 4, 1, HONEY)
    rect(q, x, y + 3, 5, 1, (255, 240, 190))


OFF = (40, 44, 62)
GLOW = (150, 232, 240)


def screen(q, x, content, on=False):
    rect(q, x, 2, 17, 11, DARK)
    rect(q, x + 6, 13, 5, 2, DARK)
    if content is None:
        # From behind, light shines past its edges and falls on the desk.
        if on:
            rect(q, x - 1, 1, 19, 13, GLOW)
            rect(q, x, 2, 17, 11, DARK)
            rect(q, x + 1, 15, 15, 2, light(WOOD, 0.45))
        rect(q, x + 1, 3, 15, 9, SCREEN_BACK)
        oval(q, x + 8, 7, 2, 2, GLOW if on else (130, 136, 168))
        return
    if not on:
        rect(q, x + 1, 3, 15, 9, OFF)
        q.line([x + 10, 11, x + 14, 5], fill=light(OFF, 0.12))
        return
    rect(q, x + 1, 3, 15, 9, content)
    for row, width in ((5, 8), (7, 11), (9, 6)):
        rect(q, x + 2, row, width, 1, (240, 252, 252))


def nameplate(q):
    rect(q, 15, 22, 16, 3, (246, 226, 172))
    rect(q, 15, 24, 16, 1, (212, 180, 116))


def desk(name):
    """Draws a desk twice: with its screens off, and as `<name>-on` with them on (FR-58)."""

    def register(draw):
        prop(name, DESK_W, 28)(lambda q: draw(q, False))
        prop(f'{name}-on', DESK_W, 28)(lambda q: draw(q, True))
        return draw

    return register


# Desks without anything on them, for people who choose what is on theirs (FR-106).
for side in ('up', 'down'):

    @prop(f'desk-{side}-empty', DESK_W, 28)
    def _(q):
        desk_top(q, WOOD)
        nameplate(q)


@desk('desk-up-a')
def _(q, on):
    desk_top(q, WOOD)
    screen(q, 15, SCREEN, on)
    rect(q, 16, 17, 13, 3, (238, 238, 244))
    rect(q, 32, 17, 3, 3, (238, 238, 244))
    rect(q, 6, 12, 4, 5, (236, 104, 92))
    rect(q, 36, 13, 5, 5, (252, 240, 200))
    nameplate(q)


@desk('desk-up-b')
def _(q, on):
    desk_top(q, WOOD)
    screen(q, 5, (250, 206, 120), on)
    screen(q, 23, SCREEN, on)
    rect(q, 14, 17, 13, 3, (238, 238, 244))
    rect(q, 29, 17, 3, 3, (238, 238, 244))
    mug(q, 37, 15, CORAL)
    nameplate(q)


@desk('desk-up-c')
def _(q, on):
    desk_top(q, WOOD)
    rect(q, 15, 6, 15, 10, DARK)
    rect(q, 16, 7, 13, 8, (168, 214, 160) if on else OFF)
    if on:
        rect(q, 17, 9, 7, 1, WHITE)
        rect(q, 17, 11, 9, 1, WHITE)
    rect(q, 14, 16, 17, 4, (214, 216, 226))
    rect(q, 16, 17, 13, 1, (150, 154, 172))
    desk_lamp(q, 5, 5)
    rect(q, 34, 12, 6, 7, WHITE)
    rect(q, 35, 14, 4, 1, (170, 180, 200))
    rect(q, 35, 16, 3, 1, (170, 180, 200))
    nameplate(q)


@desk('desk-down-a')
def _(q, on):
    desk_top(q, WOOD)
    screen(q, 15, None, on)
    rect(q, 5, 13, 6, 5, WHITE)
    mug(q, 36, 13, (120, 190, 200))
    nameplate(q)


@desk('desk-down-b')
def _(q, on):
    desk_top(q, WOOD)
    screen(q, 5, None, on)
    screen(q, 23, None, on)
    rect(q, 13, 16, 7, 3, (246, 196, 88))
    rect(q, 13, 15, 6, 1, CORAL)
    nameplate(q)


@desk('desk-down-c')
def _(q, on):
    desk_top(q, WOOD)
    if on:
        rect(q, 13, 5, 19, 10, GLOW)
        rect(q, 14, 15, 17, 2, light(WOOD, 0.45))
    rect(q, 14, 6, 17, 9, (190, 194, 208))
    oval(q, 22, 10, 1, 1, WHITE if on else (140, 146, 166))
    desk_lamp(q, 37, 5)
    oval(q, 8, 10, 3, 3, LEAF)
    rect(q, 7, 8, 2, 1, LEAF_LIGHT)
    rect(q, 6, 13, 5, 4, POT)
    nameplate(q)


def side_top(q):
    rect(q, 3, 42, 3, 6, shade(WOOD, 0.7))
    rect(q, 19, 42, 3, 6, shade(WOOD, 0.7))
    rect(q, 2, 38, 21, 7, shade(WOOD, 0.8))
    rounded(q, 2, 6, 21, 35, 2, WOOD)
    rect(q, 3, 6, 19, 1, light(WOOD, 0.35))
    rect(q, 2, 8, 1, 31, light(WOOD, 0.2))


def side_plate(q):
    rect(q, 6, 41, 13, 3, (246, 226, 172))
    rect(q, 6, 43, 13, 1, (212, 180, 116))


def side_desk(name, extras):
    """A desk against the west wall: its user sits on the right and looks to the left."""

    def draw(q, on):
        side_top(q)
        # The screen stands at an angle, so that the viewer sees it too.
        rect(q, 4, 27, 7, 2, shade(WOOD, 0.8))
        rect(q, 6, 23, 2, 5, DARK)
        q.polygon([(4, 8), (11, 12), (11, 26), (4, 22)], fill=DARK)
        q.polygon([(6, 11), (10, 13), (10, 24), (6, 21)], fill=SCREEN if on else OFF)
        if on:
            q.line([7, 14, 9, 15], fill=WHITE)
            q.line([7, 17, 9, 18], fill=WHITE)
            q.polygon([(12, 13), (13, 14), (13, 27), (12, 26)], fill=light(WOOD, 0.5))
        rounded(q, 14, 15, 4, 12, 1, (238, 238, 244))
        for y in (17, 19, 21, 23):
            rect(q, 15, y, 2, 1, (190, 192, 206))
        rect(q, 14, 29, 3, 3, (238, 238, 244))
        extras(q)
        side_plate(q)

    prop(name, 21, 45)(lambda q: draw(q, False))
    prop(f'{name}-on', 21, 45)(lambda q: draw(q, True))


def _extras_a(q):
    rect(q, 5, 32, 6, 5, WHITE)
    rect(q, 6, 33, 4, 1, (170, 180, 200))
    mug(q, 17, 9, CORAL)


def _extras_b(q):
    oval(q, 7, 30, 3, 3, LEAF)
    rect(q, 6, 28, 2, 1, LEAF_LIGHT)
    rect(q, 5, 33, 5, 4, POT)
    rect(q, 15, 34, 5, 4, (246, 196, 88))


side_desk('desk-left-a', _extras_a)
side_desk('desk-left-b', _extras_b)


@prop('desk-left-empty', 21, 45)
def _(q):
    side_top(q)
    side_plate(q)


for letter in ('a', 'b', 'a-on', 'b-on', 'empty'):
    PROPS[f'desk-right-{letter}'] = PROPS[f'desk-left-{letter}'].transpose(Image.Transpose.FLIP_LEFT_RIGHT)

CHAIRS = {'green': SAGE, 'coral': CORAL, 'blue': BLUE, 'honey': HONEY}
LEG = (80, 72, 90)


def chair_legs(q):
    rect(q, 5, 14, 2, 4, LEG)
    rect(q, 11, 14, 2, 4, LEG)


for color_name, color in CHAIRS.items():

    @prop(f'chair-up-{color_name}', 14, 16)
    def _(q, c=color):
        chair_legs(q)
        rounded(q, 3, 7, 12, 8, 2, shade(c, 0.85))
        rounded(q, 3, 2, 12, 9, 3, c)
        rect(q, 5, 3, 7, 1, light(c))

    @prop(f'chair-down-{color_name}', 14, 16)
    def _(q, c=color):
        chair_legs(q)
        rounded(q, 3, 2, 12, 7, 3, shade(c, 0.8))
        rounded(q, 3, 6, 12, 9, 2, c)
        rect(q, 5, 7, 8, 2, light(c))

    @prop(f'chair-left-{color_name}', 14, 18)
    def _(q, c=color):
        rect(q, 4, 16, 2, 4, LEG)
        rect(q, 11, 16, 2, 4, LEG)
        rounded(q, 3, 9, 11, 7, 2, c)
        rect(q, 4, 9, 8, 2, light(c))
        rounded(q, 11, 2, 4, 14, 2, shade(c, 0.8))
        rect(q, 11, 3, 1, 9, c)

    PROPS[f'chair-right-{color_name}'] = PROPS[f'chair-left-{color_name}'].transpose(
        Image.Transpose.FLIP_LEFT_RIGHT
    )


# ---- Meeting tables ----


def table(name, w, things):
    def draw(q):
        rect(q, 8, 26, 4, 8, shade(WOOD, 0.6))
        rect(q, w - 8, 26, 4, 8, shade(WOOD, 0.6))
        rounded(q, 2, 7, w, 23, 6, shade(WOOD, 0.78))
        rounded(q, 2, 2, w, 24, 6, WOOD)
        rounded(q, 5, 3, w - 6, 1, 0, light(WOOD, 0.35))
        things(q)

    prop(name, w, 32)(draw)


def paper(q, x, y):
    rect(q, x, y, 8, 6, WHITE)
    rect(q, x + 1, y + 2, 5, 1, (180, 188, 206))


def laptop(q, x, y):
    rect(q, x, y, 9, 6, (70, 76, 104))
    rect(q, x + 1, y + 1, 7, 4, SCREEN)


def _small_table(q):
    paper(q, 9, 8)
    laptop(q, 26, 7)
    oval(q, 22, 18, 2, 2, CORAL)
    rect(q, 32, 17, 6, 5, (246, 196, 88))


def _medium_table(q):
    paper(q, 10, 7)
    laptop(q, 27, 6)
    paper(q, 45, 7)
    oval(q, 21, 18, 2, 2, CORAL)
    oval(q, 40, 18, 2, 2, BLUE)
    paper(q, 27, 16)


def _table_for_ten(q):
    for index, x in enumerate((12, 42, 78, 104)):
        (laptop if index == 1 else paper)(q, x, 6)
        oval(q, x + 14, 18, 2, 2, (CORAL, BLUE, HONEY)[index % 3])
    paper(q, 30, 17)
    paper(q, 88, 17)
    for x, color in ((60, CORAL), (63, HONEY), (66, WHITE)):
        oval(q, x, 7, 2, 2, color)
    rect(q, 61, 9, 5, 6, (120, 170, 200))


def _long_table(q):
    for index, x in enumerate(range(10, 150, 24)):
        (laptop if index in (1, 5) else paper)(q, x, 6)
        oval(q, x + 13, 18, 2, 2, (CORAL, BLUE, HONEY)[index % 3])
    for x in (30, 78, 126):
        paper(q, x, 16)
    # A vase in the middle.
    for x, color in ((75, CORAL), (78, HONEY), (81, WHITE)):
        oval(q, x, 7, 2, 2, color)
    rect(q, 76, 9, 5, 6, (120, 170, 200))


table('table-small', 42, _small_table)
table('table-medium', 58, _medium_table)
table('table-ten', 122, _table_for_ten)
table('table-long', 154, _long_table)


# ---- Lounge ----


def sofa(name, c, pillow):
    @prop(name, 62, 28)
    def _(q):
        rounded(q, 2, 2, 62, 15, 4, shade(c, 0.86))
        rect(q, 5, 3, 56, 2, light(c))
        for x in (11, 33):
            rounded(q, x, 13, 22, 10, 2, light(c, 0.16))
        rect(q, 11, 22, 44, 6, shade(c, 0.74))
        rounded(q, 2, 9, 9, 20, 3, c)
        rounded(q, 55, 9, 9, 20, 3, c)
        rounded(q, 13, 9, 9, 8, 2, pillow)
        rect(q, 14, 10, 6, 1, light(pillow))

    @prop(f'{name}-back', 62, 24)
    def _(q):
        rounded(q, 2, 6, 9, 18, 3, c)
        rounded(q, 55, 6, 9, 18, 3, c)
        rounded(q, 5, 2, 56, 23, 4, c)
        rounded(q, 5, 2, 56, 6, 3, light(c, 0.22))
        rect(q, 5, 19, 56, 6, shade(c, 0.78))
        rect(q, 33, 8, 1, 11, shade(c, 0.86))

    @prop(f'{name}-chair', 28, 28)
    def _(q):
        rounded(q, 2, 2, 28, 15, 4, shade(c, 0.86))
        rect(q, 5, 3, 22, 2, light(c))
        rounded(q, 9, 13, 14, 10, 2, light(c, 0.16))
        rect(q, 9, 22, 14, 6, shade(c, 0.74))
        rounded(q, 2, 9, 7, 20, 3, c)
        rounded(q, 23, 9, 7, 20, 3, c)


sofa('sofa-coral', CORAL, (250, 214, 120))
sofa('sofa-sage', (124, 172, 136), (246, 224, 180))


@prop('coffee-table', 40, 19)
def _(q):
    rect(q, 5, 14, 3, 7, shade(WOOD, 0.6))
    rect(q, 36, 14, 3, 7, shade(WOOD, 0.6))
    rounded(q, 2, 5, 40, 13, 3, shade(WOOD, 0.78))
    rounded(q, 2, 2, 40, 13, 3, WOOD)
    rect(q, 5, 3, 34, 1, light(WOOD, 0.35))
    oval(q, 11, 8, 3, 2, WHITE)
    oval(q, 11, 8, 1, 1, (150, 100, 70))
    rect(q, 19, 6, 9, 5, BLUE)
    rect(q, 20, 7, 7, 1, light(BLUE, 0.6))
    rect(q, 32, 7, 6, 5, CORAL)


@prop('floor-lamp', 14, 40, 0.8)
def _(q):
    rect(q, 8, 14, 2, 24, (110, 96, 92))
    rounded(q, 5, 38, 8, 3, 1, (110, 96, 92))
    q.polygon([(5, 2), (12, 2), (15, 14), (2, 14)], fill=(250, 220, 150))
    q.polygon([(5, 2), (7, 2), (5, 14), (2, 14)], fill=(255, 238, 190))
    rect(q, 2, 13, 14, 2, (230, 184, 104))


@prop('whiteboard', 42, 36, 0.9)
def _(q):
    for x in (6, 36):
        rect(q, x, 24, 2, 12, (120, 124, 144))
        rect(q, x - 2, 35, 6, 2, (90, 92, 112))
    rect(q, 2, 2, 42, 24, (150, 156, 174))
    rect(q, 4, 4, 38, 19, (252, 252, 255))
    q.line([7, 7, 18, 7], fill=CORAL)
    q.line([7, 10, 22, 10], fill=(84, 130, 200))
    q.line([7, 13, 16, 13], fill=(84, 130, 200))
    q.line([7, 18, 13, 16, 18, 18, 23, 15], fill=SAGE)
    rect(q, 27, 7, 6, 6, (250, 214, 110))
    rect(q, 34, 9, 6, 6, (170, 214, 150))
    rect(q, 28, 15, 6, 6, (240, 160, 170))
    rect(q, 8, 24, 8, 1, CORAL)


@prop('ping-pong', 72, 38)
def _(q):
    for x in (6, 64):
        rect(q, x, 32, 4, 8, (90, 92, 112))
    rect(q, 2, 30, 72, 5, (54, 108, 104))
    rect(q, 2, 7, 72, 24, (86, 156, 140))
    q.rectangle([3, 8, 72, 29], outline=(232, 246, 238))
    q.line([4, 19, 71, 19], fill=(206, 230, 218))
    rect(q, 37, 3, 2, 28, (246, 246, 250))
    rect(q, 37, 3, 2, 1, DARK)
    oval(q, 14, 14, 3, 3, CORAL)
    rect(q, 17, 16, 3, 2, WOOD)
    oval(q, 60, 24, 3, 3, (92, 120, 180))
    rect(q, 55, 25, 3, 2, WOOD)
    rect(q, 28, 13, 2, 2, (250, 214, 110))


# ---- Kitchen ----


@prop('kitchen', 90, 36, 0.98)
def _(q):
    rect(q, 2, 12, 90, 26, shade(CREAM, 0.88))
    for i in range(5):
        rect(q, 4 + i * 18, 19, 15, 16, CREAM)
        rect(q, 16 + i * 18, 24, 1, 4, (130, 120, 130))
    rect(q, 2, 36, 90, 2, shade(CREAM, 0.7))
    rect(q, 2, 10, 90, 7, WOOD)
    rect(q, 2, 10, 90, 1, light(WOOD, 0.4))
    # Coffee machine, mugs, sink and fruit.
    rounded(q, 7, 2, 14, 13, 2, (206, 78, 80))
    rect(q, 10, 7, 8, 5, (60, 46, 60))
    rect(q, 9, 4, 3, 1, (255, 220, 160))
    rect(q, 13, 9, 3, 3, WHITE)
    for i, color in enumerate((WHITE, HONEY, (120, 190, 200))):
        rect(q, 25 + i * 6, 9, 4, 4, color)
    rounded(q, 46, 11, 16, 4, 1, (176, 186, 200))
    rect(q, 53, 5, 2, 6, (140, 150, 168))
    rect(q, 53, 5, 5, 2, (140, 150, 168))
    for x, y, color in ((74, 7, CORAL), (79, 7, HONEY), (76, 5, (130, 190, 100))):
        oval(q, x, y, 2, 2, color)
    oval(q, 77, 10, 7, 3, WHITE)


@prop('stove', 90, 36, 0.98)
def _(q):
    rect(q, 2, 12, 90, 26, shade(CREAM, 0.88))
    for x in (4, 58, 76):
        rect(q, x, 19, 15, 16, CREAM)
        rect(q, x + 12, 24, 1, 4, (130, 120, 130))
    rect(q, 2, 36, 90, 2, shade(CREAM, 0.7))
    rect(q, 2, 10, 90, 7, WOOD)
    rect(q, 2, 10, 90, 1, light(WOOD, 0.4))
    # The oven, with pans on it.
    rect(q, 22, 10, 33, 26, (196, 204, 216))
    rect(q, 22, 10, 33, 6, (72, 76, 96))
    for x in (25, 32, 39, 46):
        oval(q, x + 3, 18, 1, 1, (90, 96, 116))
    rect(q, 26, 21, 25, 11, (60, 58, 76))
    rect(q, 28, 23, 21, 6, (246, 176, 92))
    rounded(q, 25, 5, 11, 7, 1, (206, 78, 80))
    rect(q, 25, 5, 11, 2, (236, 130, 122))
    rounded(q, 41, 8, 10, 4, 1, (110, 116, 138))
    rect(q, 50, 9, 6, 1, (110, 116, 138))
    # A bread board and jars.
    rounded(q, 60, 11, 13, 4, 1, light(WOOD, 0.35))
    oval(q, 66, 10, 5, 2, (222, 166, 98))
    for x, color in ((78, SAGE), (83, HONEY), (88, CORAL)):
        rect(q, x, 6, 4, 6, color)
        rect(q, x, 5, 4, 1, WHITE)


@prop('island', 90, 28, 0.98)
def _(q):
    rect(q, 3, 14, 88, 16, shade(WOOD, 0.8))
    for x in range(5, 88, 14):
        rect(q, x, 18, 12, 10, shade(WOOD, 0.9))
    rounded(q, 2, 3, 90, 13, 2, CREAM)
    rect(q, 2, 14, 90, 2, shade(CREAM, 0.8))
    rounded(q, 12, 6, 16, 6, 2, (120, 180, 130))
    oval(q, 17, 7, 2, 2, CORAL)
    oval(q, 22, 8, 2, 2, HONEY)
    rounded(q, 40, 7, 12, 5, 1, light(WOOD, 0.2))
    rect(q, 43, 8, 5, 2, (246, 212, 120))
    for x, color in ((64, (120, 190, 200)), (72, CORAL), (80, HONEY)):
        mug(q, x, 7, color)


@prop('fridge', 20, 40)
def _(q):
    rounded(q, 2, 2, 20, 40, 2, (232, 238, 244))
    rect(q, 2, 16, 20, 1, (170, 182, 196))
    rect(q, 19, 4, 3, 36, (204, 214, 226))
    rect(q, 5, 8, 1, 5, (120, 130, 150))
    rect(q, 5, 20, 1, 9, (120, 130, 150))
    rect(q, 10, 6, 5, 5, HONEY)
    rect(q, 9, 20, 6, 7, WHITE)
    rect(q, 10, 22, 4, 1, CORAL)


@prop('cafe-table', 26, 24, 0.7)
def _(q):
    rect(q, 13, 14, 4, 9, LEG)
    rect(q, 10, 23, 10, 2, LEG)
    oval(q, 14.5, 9.5, 12, 6, shade(CREAM, 0.75))
    oval(q, 14.5, 8, 12, 5.5, CREAM)
    oval(q, 10, 7, 2, 1, WHITE)
    rect(q, 16, 5, 3, 4, CORAL)
    oval(q, 17, 4, 2, 2, LEAF)


@prop('stool', 14, 12)
def _(q):
    rect(q, 4, 8, 2, 6, LEG)
    rect(q, 11, 8, 2, 6, LEG)
    oval(q, 8.5, 7, 6, 3, shade(HONEY, 0.8))
    oval(q, 8.5, 5, 6, 3, HONEY)


@prop('printer', 26, 27)
def _(q):
    rect(q, 3, 16, 24, 13, WOOD)
    rect(q, 4, 19, 10, 8, light(WOOD, 0.15))
    rect(q, 16, 19, 10, 8, light(WOOD, 0.15))
    rect(q, 12, 22, 1, 3, shade(WOOD, 0.6))
    rect(q, 17, 22, 1, 3, shade(WOOD, 0.6))
    rect(q, 3, 15, 24, 2, light(WOOD))
    rounded(q, 6, 5, 18, 10, 2, (220, 224, 234))
    rect(q, 8, 10, 14, 2, DARK)
    rect(q, 9, 2, 12, 4, WHITE)
    rect(q, 20, 7, 2, 1, (98, 214, 130))


@prop('water-cooler', 14, 32)
def _(q):
    rounded(q, 4, 2, 10, 13, 3, (150, 208, 236))
    rect(q, 6, 4, 2, 8, (214, 238, 250))
    rounded(q, 3, 14, 12, 20, 1, WHITE)
    rect(q, 13, 15, 2, 18, (206, 212, 224))
    rect(q, 5, 18, 7, 5, (160, 168, 186))
    rect(q, 6, 19, 2, 2, (84, 142, 210))
    rect(q, 9, 19, 2, 2, CORAL)


# ---- Garden ----


def tree(name, dark, bright, spark):
    @prop(name, 40, 52, 0.85)
    def _(q):
        rect(q, 18, 38, 8, 15, (140, 94, 66))
        rect(q, 23, 38, 3, 15, (112, 72, 56))
        rect(q, 16, 51, 3, 3, (140, 94, 66))
        for x, y, r in ((21, 16, 14), (12, 25, 10), (31, 25, 10), (21, 30, 12)):
            oval(q, x, y, r, r * 0.9, dark)
        for x, y, r in ((17, 12, 8), (10, 22, 6), (28, 20, 6)):
            oval(q, x, y, r, r * 0.8, bright)
        for x, y in ((14, 8), (20, 12), (9, 20), (27, 18), (31, 27), (18, 28), (24, 34), (12, 31)):
            rect(q, x, y, 2, 1, spark)


tree('tree', (84, 156, 86), (116, 186, 102), (160, 214, 128))
tree('tree-blossom', (226, 138, 160), (242, 172, 186), (255, 220, 226))


@prop('tree-pine', 32, 54, 0.85)
def _(q):
    rect(q, 15, 44, 6, 12, (140, 94, 66))
    rect(q, 19, 44, 2, 12, (112, 72, 56))
    for top, bottom, half, color in ((24, 47, 15, (66, 134, 88)), (13, 33, 12, (76, 146, 92)), (2, 21, 9, (90, 162, 98))):
        q.polygon([(17.5, top), (18 + half, bottom), (17 - half, bottom)], fill=color)
        q.line([18 - half, bottom, 17 + half, bottom], fill=shade(color, 0.75))
        q.line([16, top + 5, 18 - half // 2, bottom - 5], fill=(140, 200, 122))


@prop('bush', 26, 18)
def _(q):
    for x, y, r in ((9, 12, 7), (20, 12, 7), (14, 9, 7)):
        oval(q, x, y, r, r * 0.95, (84, 156, 86))
    for x, y in ((11, 6), (7, 10), (19, 9)):
        oval(q, x, y, 3, 2, (116, 186, 102))
    for x, y in ((10, 13), (17, 13), (22, 11), (14, 4)):
        rect(q, x, y, 2, 2, (250, 214, 226))


def flower_bed(name, colors):
    @prop(name, 44, 18)
    def _(q):
        random.seed(5)
        rounded(q, 2, 9, 44, 11, 3, (150, 108, 82))
        for x in range(3, 45, 7):
            rounded(q, x, 15, 6, 5, 1, (216, 206, 196))
            rect(q, x, 18, 6, 2, (176, 164, 160))
        for i, x in enumerate(range(5, 45, 4)):
            y = random.choice((4, 6, 8))
            rect(q, x, y + 2, 1, 12 - y, (72, 140, 80))
            rect(q, x - 1, y + 5, 3, 2, LEAF)
            color = colors[i % len(colors)]
            rect(q, x - 1, y, 3, 3, color)
            rect(q, x, y + 1, 1, 1, (250, 206, 90) if color != HONEY else (176, 112, 60))


flower_bed('flowers-warm', (CORAL, HONEY, (250, 240, 250)))
flower_bed('flowers-cool', ((168, 128, 206), (250, 240, 250), (120, 150, 220)))


@prop('bench', 40, 18)
def _(q):
    for x in (4, 37):
        rect(q, x, 14, 3, 6, (90, 70, 70))
    rounded(q, 2, 2, 40, 6, 1, WOOD)
    rect(q, 2, 9, 40, 6, shade(WOOD, 0.88))
    q.line([3, 5, 40, 5], fill=shade(WOOD, 0.75))
    q.line([2, 12, 41, 12], fill=shade(WOOD, 0.7))


@prop('picnic-table', 52, 26)
def _(q):
    for x in (10, 41):
        rect(q, x, 14, 4, 13, shade(WOOD, 0.62))
    rect(q, 3, 18, 50, 5, shade(WOOD, 0.9))
    rect(q, 3, 22, 50, 2, shade(WOOD, 0.7))
    rounded(q, 2, 4, 52, 12, 1, WOOD)
    q.line([3, 8, 52, 8], fill=shade(WOOD, 0.8))
    q.line([3, 12, 52, 12], fill=shade(WOOD, 0.8))
    rect(q, 2, 15, 52, 2, shade(WOOD, 0.76))
    oval(q, 16, 8, 4, 2, WHITE)
    oval(q, 16, 7, 2, 1, CORAL)
    rect(q, 32, 6, 5, 5, (120, 190, 200))
    rect(q, 40, 8, 3, 3, HONEY)


@prop('parasol-table', 46, 50, 0.6)
def _(q):
    rect(q, 24, 14, 2, 32, (240, 236, 226))
    oval(q, 24.5, 39, 13, 6, shade(WOOD, 0.75))
    oval(q, 24.5, 37, 13, 6, WOOD)
    oval(q, 17, 37, 2, 1, WHITE)
    rect(q, 30, 34, 3, 4, CORAL)
    rect(q, 23, 44, 4, 7, shade(WOOD, 0.6))
    rect(q, 24, 20, 2, 17, (240, 236, 226))
    q.pieslice([2, 2, 47, 40], 180, 360, fill=CORAL)
    for left, right in ((9, 16), (30, 38)):
        q.polygon([(24, 2), (left, 21), (right, 21)], fill=CREAM)
    for x in range(2, 46, 9):
        oval(q, x + 4.5, 21, 4, 2, CREAM if x in (11, 29) else shade(CORAL, 0.86))
    rect(q, 13, 6, 6, 1, light(CORAL))


@prop('lantern', 10, 30, 0.7)
def _(q):
    rect(q, 6, 12, 2, 18, DARK)
    rect(q, 4, 30, 6, 2, DARK)
    rect(q, 3, 5, 8, 8, (255, 232, 160))
    rect(q, 5, 6, 3, 5, WHITE)
    rect(q, 3, 3, 8, 2, DARK)
    rect(q, 5, 2, 4, 1, DARK)
    rect(q, 3, 12, 8, 1, DARK)


@prop('rock', 20, 13)
def _(q):
    rounded(q, 2, 4, 20, 11, 4, (176, 176, 184))
    rounded(q, 6, 2, 10, 8, 3, (200, 200, 206))
    rect(q, 16, 9, 6, 5, (148, 148, 160))
    rect(q, 4, 12, 7, 2, (120, 172, 108))


@prop('reeds', 18, 24, 0)
def _(q):
    for x, top in ((4, 11), (15, 9), (9, 5)):
        rect(q, x, top, 2, 25 - top, (86, 152, 84))
        rounded(q, x - 1, top - 3, 4, 8, 1, (150, 102, 70))
        rect(q, x, top - 2, 1, 5, (190, 138, 98))
    for a, b in (((3, 24), (2, 16)), ((8, 24), (13, 13)), ((12, 24), (18, 17))):
        q.line([a, b], fill=(120, 182, 100), width=2)
    rounded(q, 4, 21, 13, 5, 2, (104, 168, 92))


@prop('birdhouse', 16, 34, 0.7)
def _(q):
    rect(q, 9, 16, 2, 19, (140, 94, 66))
    rect(q, 5, 8, 10, 10, (250, 226, 176))
    q.polygon([(9.5, 1), (17, 8), (2, 8)], fill=CORAL)
    oval(q, 9.5, 12, 2, 2, LINE)
    rect(q, 9, 15, 2, 1, WOOD)


# ---- Things that lie on the floor ----


def doormat():
    image = Image.new('RGBA', (40, 14))
    q = ImageDraw.Draw(image)
    rounded(q, 0, 0, 40, 14, 2, (150, 114, 88))
    q.rounded_rectangle([2, 2, 37, 11], 1, outline=(222, 192, 146))
    for x in range(6, 34, 6):
        q.line([x, 8, x + 3, 5], fill=(222, 192, 146))
    return image


PROPS['doormat'] = doormat()
