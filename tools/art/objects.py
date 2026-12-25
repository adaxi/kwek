"""The objects of spec 005, which people put in the office, on their desk, and as their computer.
Run this file with a folder to make the pictures for the review."""

import sys

from PIL import Image, ImageDraw, ImageFont

from draw import SHADOW, WHITE, light, outline, oval, rect, rounded, shade

RED, ORANGE, YELLOW, GREEN = (224, 84, 80), (240, 146, 62), (250, 206, 96), (92, 164, 96)
BLUE, PURPLE, PINK, BROWN = (92, 146, 212), (146, 108, 190), (240, 150, 176), (150, 98, 66)
DARK, GREY, BONE, SKIN = (52, 50, 68), (150, 154, 172), (238, 232, 216), (206, 150, 100)
OFF, GLOW = (40, 44, 62), (150, 232, 240)

OFFICE, DESK = {}, {}


def thing(group, name, w, h, kind=''):
    def register(draw):
        image = Image.new('RGBA', (w + 2, h + 2))
        layer = Image.new('RGBA', (w + 2, h + 2))
        canvas = Image.new('RGBA', (w, h))
        draw(ImageDraw.Draw(canvas))
        layer.paste(canvas, (1, 1))
        image.alpha_composite(outline(layer))
        group[name] = (image, kind)
        return draw

    return register


# Birthdays and other parties


@thing(OFFICE, 'Balloons', 20, 34, 'Party')
def _(q):
    for x, y in ((5, 6), (14, 5), (10, 11)):
        q.line([x, y + 5, 10, 31], fill=(120, 110, 120))
    for x, y, c in ((5, 6, BLUE), (14, 5, YELLOW), (10, 11, RED)):
        oval(q, x, y, 4.5, 5, c)
        rect(q, x - 2, y - 3, 1, 3, light(c, 0.55))
        rect(q, x, y + 5, 1, 1, shade(c, 0.7))
    rect(q, 8, 31, 5, 3, PURPLE)


@thing(OFFICE, 'Cake', 22, 24, 'Party')
def _(q):
    rect(q, 2, 18, 18, 2, WHITE)
    rect(q, 9, 20, 4, 4, GREY)
    rounded(q, 3, 10, 16, 8, 2, PINK)
    rect(q, 3, 14, 16, 1, WHITE)
    for x in (4, 8, 12, 16):
        rect(q, x, 11, 2, 2, WHITE)
    for x, c in ((6, BLUE), (10, GREEN), (14, BLUE)):
        rect(q, x, 5, 1, 5, c)
        rect(q, x, 3, 1, 2, YELLOW)


@thing(OFFICE, 'Gifts', 24, 20, 'Party')
def _(q):
    for x, y, w, h, c, r in ((1, 8, 13, 12, BLUE, YELLOW), (13, 12, 10, 8, RED, WHITE)):
        rect(q, x, y, w, h, c)
        rect(q, x, y, w, 2, light(c, 0.25))
        rect(q, x + w // 2 - 1, y, 2, h, r)
        rect(q, x + w // 2 - 3, y - 2, 2, 2, r)
        rect(q, x + w // 2 + 1, y - 2, 2, 2, r)


@thing(OFFICE, 'Party flags', 32, 26, 'Party')
def _(q):
    for x in (0, 30):
        rect(q, x, 2, 2, 24, BROWN)
    q.line([2, 4, 15, 8], fill=DARK)
    q.line([15, 8, 29, 4], fill=DARK)
    for x, y, c in ((3, 5, RED), (9, 7, YELLOW), (15, 8, GREEN), (21, 7, BLUE), (26, 5, PURPLE)):
        q.polygon([x, y, x + 3, y, x + 2, y + 5, x + 1, y + 5], fill=c)


@thing(OFFICE, 'Flowers', 16, 24, 'Party')
def _(q):
    rounded(q, 4, 14, 8, 10, 2, BLUE)
    rect(q, 5, 15, 1, 6, light(BLUE))
    for x, y in ((4, 8), (8, 6), (12, 8)):
        q.line([x, y, 8, 14], fill=GREEN)
    for x, y, c in ((3, 6, PINK), (12, 6, YELLOW), (8, 3, RED), (6, 10, WHITE), (11, 11, PURPLE)):
        oval(q, x, y, 2.4, 2.4, c)
        q.point((x, y), fill=YELLOW if c != YELLOW else ORANGE)


@thing(OFFICE, 'Disco ball', 18, 32, 'Party')
def _(q):
    rect(q, 8, 14, 2, 15, GREY)
    rect(q, 4, 29, 10, 3, DARK)
    oval(q, 8.5, 8, 7.5, 7.5, (184, 190, 214))
    for i, (x, y) in enumerate(((4, 4), (8, 3), (12, 5), (3, 8), (7, 7), (11, 9), (5, 11), (9, 12), (13, 9))):
        rect(q, x, y, 2, 2, (WHITE, PINK, GLOW)[i % 3])


# Halloween


@thing(OFFICE, 'Pumpkin', 22, 20, 'Halloween')
def _(q):
    rect(q, 10, 0, 3, 4, GREEN)
    rounded(q, 1, 4, 20, 15, 6, ORANGE)
    for x in (5, 16):
        rect(q, x, 5, 1, 13, shade(ORANGE, 0.82))
    for x in (6, 13):
        q.polygon([x, 11, x + 3, 11, x + 1, 8], fill=YELLOW)
    rect(q, 5, 14, 12, 2, YELLOW)
    for x in (7, 11, 14):
        rect(q, x, 14, 1, 1, ORANGE)


@thing(OFFICE, 'Skeleton', 20, 32, 'Halloween')
def _(q):
    rounded(q, 5, 0, 10, 9, 3, BONE)
    for x in (7, 11):
        rect(q, x, 3, 2, 3, DARK)
    rect(q, 8, 7, 4, 1, DARK)
    rect(q, 9, 9, 2, 13, BONE)
    for y in (11, 14, 17):
        rect(q, 5, y, 10, 2, BONE)
    rect(q, 2, 11, 2, 9, BONE)
    rect(q, 16, 5, 2, 8, BONE)
    rect(q, 4, 11, 12, 1, BONE)
    rect(q, 6, 21, 8, 2, BONE)
    for x in (6, 12):
        rect(q, x, 23, 2, 8, BONE)
        rect(q, x - 1, 30, 4, 2, BONE)


@thing(OFFICE, 'Gravestone', 20, 22, 'Halloween')
def _(q):
    rounded(q, 3, 0, 14, 22, 5, GREY)
    rect(q, 3, 10, 14, 10, GREY)
    rect(q, 14, 5, 3, 15, shade(GREY, 0.8))
    for x, w in ((5, 2), (8, 1), (10, 3)):
        rect(q, x, 7, w, 4, DARK)
    rect(q, 5, 13, 8, 1, shade(GREY, 0.7))
    rect(q, 0, 19, 20, 3, GREEN)
    for x in (2, 8, 15):
        rect(q, x, 17, 1, 2, GREEN)


@thing(OFFICE, 'Witch pot', 24, 24, 'Halloween')
def _(q):
    rounded(q, 2, 10, 20, 12, 5, DARK)
    rect(q, 1, 9, 22, 3, shade(DARK, 1.35))
    rect(q, 4, 7, 16, 3, (130, 214, 96))
    for x, y, r in ((7, 5, 2), (13, 4, 2.5), (17, 1.5, 1.4), (9, 1, 1)):
        oval(q, x, y, r, r, (170, 236, 130))
    for x in (5, 16):
        rect(q, x, 21, 3, 3, DARK)
    rect(q, 5, 13, 2, 5, light(DARK, 0.25))


@thing(OFFICE, 'Spider', 30, 20, 'Halloween')
def _(q):
    for knee, top, foot in ((14, 6, 12), (12, 1, 6), (10, 9, 19), (6, 11, 19)):
        for side, x in ((-1, 14), (1, 15)):
            end = foot if foot != 6 else 8
            q.line([x + side * 4, 9, x + side * (knee - 3), top, x + side * knee, end], fill=DARK)
    oval(q, 14.5, 8, 5.5, 5.5, (110, 88, 140))
    oval(q, 14.5, 13, 3.5, 3, (132, 108, 164))
    for x in (13, 16):
        rect(q, x, 12, 1, 2, YELLOW)
    rect(q, 13, 5, 4, 2, PURPLE)


@thing(OFFICE, 'Candles', 18, 20, 'Halloween')
def _(q):
    for x, y, c in ((1, 9, PURPLE), (7, 5, BONE), (13, 11, ORANGE)):
        rect(q, x, y, 4, 20 - y, c)
        rect(q, x, y, 1, 4, light(c, 0.4))
        rect(q, x + 1, y - 3, 2, 3, YELLOW)
        rect(q, x + 1, y - 4, 1, 1, ORANGE)


# Christmas


@thing(OFFICE, 'Christmas tree', 28, 44, 'Christmas')
def _(q):
    rect(q, 12, 37, 4, 7, BROWN)
    for y, half in ((26, 13), (17, 10), (8, 7)):
        q.polygon([13, y - 5, 14, y - 5, 14 + half, y + 11, 13 - half, y + 11], fill=(62, 134, 84))
        q.polygon([14, y - 5, 14 + half, y + 11, 17, y + 11], fill=(48, 112, 74))
    for x, y, c in ((8, 34, RED), (16, 31, YELLOW), (21, 35, BLUE), (11, 24, YELLOW), (18, 24, RED), (13, 15, BLUE), (16, 11, RED), (6, 30, BLUE)):
        rect(q, x, y, 2, 2, c)
    rect(q, 13, 0, 2, 5, YELLOW)
    rect(q, 11, 2, 6, 1, YELLOW)


@thing(OFFICE, 'Snowman', 22, 32, 'Christmas')
def _(q):
    oval(q, 10.5, 23, 8.5, 8.5, WHITE)
    oval(q, 10.5, 11, 6, 6, WHITE)
    rect(q, 5, 5, 12, 2, DARK)
    rect(q, 7, 0, 8, 5, DARK)
    rect(q, 7, 4, 8, 1, RED)
    for x in (8, 12):
        rect(q, x, 9, 1, 2, DARK)
    rect(q, 10, 12, 4, 1, ORANGE)
    rect(q, 5, 15, 12, 2, RED)
    rect(q, 14, 17, 2, 4, RED)
    for y in (21, 25):
        rect(q, 10, y, 1, 1, DARK)
    q.line([2, 20, 0, 15], fill=BROWN)
    q.line([19, 20, 21, 15], fill=BROWN)


@thing(OFFICE, 'Reindeer', 26, 30, 'Christmas')
def _(q):
    for x in (6, 10, 17, 20):
        rect(q, x, 21, 2, 9, shade(BROWN, 0.8))
    rounded(q, 5, 14, 18, 9, 3, BROWN)
    rect(q, 7, 21, 13, 2, light(BROWN, 0.35))
    rounded(q, 1, 6, 9, 9, 3, BROWN)
    rect(q, 5, 9, 1, 2, DARK)
    oval(q, 1, 11, 1.5, 1.5, RED)
    rect(q, 5, 14, 5, 2, GREEN)
    for x in (4, 9):
        rect(q, x, 0, 1, 6, BONE)
        rect(q, x - 1, 2, 1, 1, BONE)
        rect(q, x + 1, 1, 1, 1, BONE)
    rect(q, 22, 13, 2, 3, WHITE)


@thing(OFFICE, 'Candy cane', 14, 30, 'Christmas')
def _(q):
    for i, (x, y) in enumerate([(1, 7), (1, 4), (4, 1), (7, 1), (10, 4)] + [(10, y) for y in range(7, 30, 3)]):
        rect(q, x, y, 3, 3, RED if i % 2 else WHITE)


@thing(OFFICE, 'Star light', 18, 34, 'Christmas')
def _(q):
    rect(q, 8, 15, 2, 17, DARK)
    rect(q, 4, 31, 10, 3, DARK)
    q.polygon([9, 0, 11, 5, 17, 6, 12, 10, 14, 16, 9, 12, 4, 16, 6, 10, 1, 6, 7, 5], fill=YELLOW)
    rect(q, 8, 6, 3, 4, (255, 240, 190))


@thing(OFFICE, 'Presents', 26, 22, 'Christmas')
def _(q):
    for x, y, w, h, c, r in ((3, 2, 12, 9, GREEN, WHITE), (0, 11, 14, 11, RED, YELLOW), (14, 9, 11, 13, WHITE, RED)):
        rect(q, x, y, w, h, c)
        rect(q, x + w // 2 - 1, y, 2, h, r)
        rect(q, x, y + h // 2 - 1, w, 2, r)


# On your own desk


@thing(DESK, 'Water bottle', 5, 13)
def _(q):
    rect(q, 1, 0, 3, 2, BLUE)
    rounded(q, 0, 2, 5, 11, 1, (170, 214, 236))
    rect(q, 0, 6, 5, 4, BLUE)


@thing(DESK, 'Mug', 8, 7)
def _(q):
    rect(q, 0, 1, 6, 6, RED)
    rect(q, 0, 1, 6, 1, (90, 60, 50))
    rect(q, 6, 2, 2, 1, RED)
    rect(q, 7, 3, 1, 2, RED)
    rect(q, 6, 5, 2, 1, RED)


@thing(DESK, 'Phone', 6, 10)
def _(q):
    rounded(q, 0, 0, 6, 10, 1, DARK)
    rect(q, 1, 1, 4, 7, GLOW)
    rect(q, 2, 3, 2, 2, WHITE)


@thing(DESK, 'Teddy bear', 12, 13)
def _(q):
    for x in (2, 9):
        oval(q, x, 1.5, 1.5, 1.5, SKIN)
    rounded(q, 1, 1, 10, 7, 3, SKIN)
    rounded(q, 2, 7, 8, 6, 2, SKIN)
    rect(q, 4, 5, 4, 2, light(SKIN, 0.5))
    for x in (3, 8):
        rect(q, x, 3, 1, 1, DARK)
    rect(q, 5, 5, 2, 1, DARK)
    rect(q, 4, 9, 4, 3, light(SKIN, 0.4))


@thing(DESK, 'Picture frame', 11, 11)
def _(q):
    rect(q, 0, 0, 11, 10, YELLOW)
    rect(q, 1, 1, 9, 8, (170, 214, 236))
    rect(q, 1, 6, 9, 3, GREEN)
    rect(q, 3, 3, 2, 5, RED)
    rect(q, 6, 4, 2, 4, PURPLE)
    rect(q, 3, 2, 2, 2, SKIN)
    rect(q, 6, 3, 2, 2, SKIN)


@thing(DESK, 'Cactus', 9, 14)
def _(q):
    rounded(q, 3, 0, 3, 10, 1, GREEN)
    rect(q, 0, 3, 1, 4, GREEN)
    rect(q, 1, 6, 2, 1, GREEN)
    rect(q, 8, 2, 1, 4, GREEN)
    rect(q, 6, 5, 2, 1, GREEN)
    rect(q, 2, 9, 5, 5, ORANGE)
    rect(q, 4, 0, 1, 1, PINK)


@thing(DESK, 'Lamp', 11, 16)
def _(q):
    rect(q, 2, 14, 7, 2, DARK)
    rect(q, 5, 5, 1, 9, DARK)
    rounded(q, 0, 0, 11, 6, 2, GREEN)
    rect(q, 1, 5, 9, 1, (255, 240, 190))


@thing(DESK, 'Rubber duck', 10, 9)
def _(q):
    rounded(q, 1, 4, 9, 5, 2, YELLOW)
    rounded(q, 1, 0, 6, 5, 2, YELLOW)
    rect(q, 0, 2, 1, 2, ORANGE)
    rect(q, 3, 1, 1, 1, DARK)


@thing(DESK, 'Books', 13, 10)
def _(q):
    for y, x, w, c in ((6, 0, 13, BLUE), (3, 1, 11, RED), (0, 2, 10, GREEN)):
        rect(q, x, y, w, 3, c)
        rect(q, x + 1, y + 1, 2, 1, WHITE)


@thing(DESK, 'Headphones', 11, 11)
def _(q):
    q.arc([0, 0, 10, 12], 180, 360, fill=DARK, width=2)
    for x in (0, 8):
        rounded(q, x, 5, 3, 6, 1, PURPLE)


@thing(DESK, 'Trophy', 10, 12)
def _(q):
    rect(q, 2, 0, 6, 6, YELLOW)
    rect(q, 0, 1, 10, 1, YELLOW)
    rect(q, 0, 1, 1, 3, YELLOW)
    rect(q, 9, 1, 1, 3, YELLOW)
    rect(q, 4, 6, 2, 3, YELLOW)
    rect(q, 2, 9, 6, 3, BROWN)
    rect(q, 3, 1, 1, 3, WHITE)


@thing(DESK, 'Sweets', 11, 12)
def _(q):
    rect(q, 2, 0, 7, 2, RED)
    rounded(q, 0, 2, 11, 10, 2, (206, 230, 240))
    for i, (x, y) in enumerate(((1, 9), (4, 8), (7, 9), (2, 6), (6, 6), (4, 10), (8, 7))):
        rect(q, x, y, 2, 2, (RED, YELLOW, GREEN, BLUE, PINK)[i % 5])


# Computers. Each is drawn from the front, for a desk of which we see its user from behind, from the
# back, and from the side. A picture is as large as the desk with some room around it, so that it
# can be put on top of it. What the numbers below mean is a place in the picture of the desk.

FRONT, SIDE = (50, 44), (35, 62)
# Where the picture of the desk is in these.
MARGINS = {'up': (2, 9), 'down': (2, 9), 'left': (5, 10), 'right': (5, 10)}
# Where the things stand: the middle of their foot, in the picture of the desk.
PLACES = {
    'up': [(8, 21), (40, 21), (30, 23)],
    'down': [(8, 20), (40, 20), (31, 22)],
    'left': [(18, 17), (18, 40), (8, 41)],
    'right': [(7, 17), (7, 40), (17, 41)],
}
CASE, KEYS, BEIGE = (190, 194, 208), (238, 238, 244), (222, 208, 176)
RAINBOW = (RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE)


class Pen:
    """Draws with the numbers of the picture of the desk."""

    def __init__(self, size, margin):
        self.layer = Image.new('RGBA', size)
        self.q = ImageDraw.Draw(self.layer)
        self.dx, self.dy = margin

    def rect(self, x, y, w, h, fill):
        rect(self.q, x + self.dx, y + self.dy, w, h, fill)

    def rounded(self, x, y, w, h, r, fill):
        rounded(self.q, x + self.dx, y + self.dy, w, h, r, fill)

    def oval(self, x, y, rx, ry, fill):
        oval(self.q, x + self.dx, y + self.dy, rx, ry, fill)

    def polygon(self, points, fill):
        self.q.polygon([(x + self.dx, y + self.dy) for x, y in points], fill=fill)

    def lines(self, x, y, widths, color=WHITE):
        for i, w in enumerate(widths):
            self.rect(x, y + 2 * i, w, 1, color)

    def screen(self, x, y, w, h, color, on, widths=()):
        """A screen from the front."""
        self.rect(x, y, w, h, DARK)
        self.rect(x + 1, y + 1, w - 2, h - 2, color if on else OFF)
        if on:
            self.lines(x + 3, y + 3, widths)

    def back(self, x, y, w, h, on, case=(78, 82, 110)):
        """A screen from the back. When it is on, light shines past its edges."""
        self.rect(x, y, w, h, GLOW if on else DARK)
        self.rect(x + 1, y + 1, w - 2, h - 2, case)
        self.oval(x + w // 2, y + h // 2, 1.5, 1.5, GLOW if on else light(case, 0.3))

    def beside(self, y, h, color, on, case=DARK, foot=True):
        """A screen from the side, turned a little towards us."""
        if foot:
            self.rect(6, y + h, 2, 5, case)
            self.rect(4, y + h + 4, 7, 2, case)
        self.polygon([(4, y), (11, y + 4), (11, y + h + 4), (4, y + h)], case)
        self.polygon([(6, y + 3), (10, y + 5), (10, y + h + 2), (6, y + h - 1)], color if on else OFF)
        if on:
            for line in range(y + 6, y + h - 1, 3):
                self.q.line([7 + self.dx, line + self.dy, 9 + self.dx, line + 1 + self.dy], fill=WHITE)

    def keyboard(self, y=15, color=KEYS):
        """A keyboard from the side."""
        self.rounded(14, y, 4, 12, 1, color)
        for line in range(y + 2, y + 10, 2):
            self.rect(15, line, 2, 1, shade(color, 0.8))


def laptop(p, view, on):
    if view == 'up':
        p.screen(12, 5, 16, 10, (168, 214, 160), on, (7, 9, 5))
        p.rect(11, 15, 18, 5, (214, 216, 226))
        p.rect(13, 16, 14, 2, GREY)
    elif view == 'down':
        p.rect(12, 6, 16, 11, GLOW if on else CASE)
        p.rect(13, 7, 14, 10, CASE)
        p.oval(20, 11, 1, 1, WHITE if on else GREY)
    else:
        p.rect(11, 14, 8, 14, (214, 216, 226))
        p.rect(13, 16, 3, 10, GREY)
        p.beside(11, 12, (168, 214, 160), on, CASE, foot=False)


def one_screen(p, view, on):
    if view == 'up':
        p.screen(11, 1, 18, 12, BLUE, on, (8, 11, 6))
        p.rect(18, 13, 4, 2, DARK)
        p.rect(14, 16, 13, 4, KEYS)
    elif view == 'down':
        p.back(11, 3, 18, 12, on)
        p.rect(18, 15, 4, 2, DARK)
        p.rect(16, 17, 8, 1, DARK)
    else:
        p.keyboard()
        p.beside(8, 14, BLUE, on)


def two_screens(p, view, on):
    if view == 'up':
        for x, color in ((4, YELLOW), (24, BLUE)):
            p.screen(x, 1, 18, 12, color, on, (8, 11, 6))
            p.rect(x + 7, 13, 4, 2, DARK)
        p.rect(16, 16, 13, 4, KEYS)
    elif view == 'down':
        for x in (4, 24):
            p.back(x, 3, 18, 12, on)
            p.rect(x + 7, 15, 4, 2, DARK)
    else:
        p.keyboard()
        p.beside(4, 12, YELLOW, on)
        p.beside(20, 12, BLUE, on)


def wide_screen(p, view, on):
    color = (120, 130, 214)
    if view == 'up':
        p.screen(7, 1, 32, 12, color, on)
        if on:
            for x in (9, 30):
                p.rect(x, 3, 7, 7, light(color))
            p.lines(18, 4, (9, 10, 6))
        p.rect(20, 13, 6, 2, DARK)
        p.rect(16, 16, 13, 4, KEYS)
    elif view == 'down':
        p.back(7, 3, 32, 12, on)
        p.rect(20, 15, 6, 2, DARK)
        p.rect(18, 17, 10, 1, DARK)
    else:
        p.keyboard()
        p.beside(5, 23, color, on)


def old_computer(p, view, on):
    dark = shade(BEIGE, 0.82)
    if view == 'up':
        p.rounded(12, -2, 17, 13, 2, BEIGE)
        p.rect(14, 0, 13, 8, OFF)
        if on:
            p.lines(16, 2, (6, 8, 4), (120, 230, 130))
        p.rect(11, 11, 19, 4, dark)
        p.rect(23, 12, 5, 1, DARK)
        p.rect(13, 16, 15, 4, BEIGE)
        p.rect(14, 17, 13, 1, dark)
    elif view == 'down':
        if on:
            p.rounded(11, -1, 19, 13, 2, (120, 230, 130))
        p.rounded(12, 0, 17, 13, 2, BEIGE)
        p.rounded(15, 3, 11, 9, 2, dark)
        for y in (5, 7, 9):
            p.rect(17, y, 7, 1, shade(BEIGE, 0.6))
        p.rect(11, 13, 19, 5, BEIGE)
        p.rect(11, 17, 19, 1, dark)
    else:
        p.keyboard(color=BEIGE)
        p.rounded(1, 7, 9, 17, 2, dark)
        p.rect(2, 24, 10, 5, BEIGE)
        p.rect(2, 28, 10, 1, dark)
        p.polygon([(6, 6), (12, 9), (12, 25), (6, 22)], BEIGE)
        p.polygon([(8, 10), (11, 12), (11, 21), (8, 19)], (84, 190, 104) if on else OFF)


def gaming_computer(p, view, on):
    screen, lamps = (60, 40, 96), (PINK, GLOW, PURPLE)
    if view == 'up':
        p.screen(5, 1, 22, 12, screen, on)
        if on:
            p.polygon([(8, 11), (13, 5), (17, 9), (20, 6), (24, 11)], PURPLE)
            p.rect(20, 3, 3, 3, PINK)
        p.rect(14, 13, 4, 2, DARK)
        for i, color in enumerate(RAINBOW):
            p.rect(8 + 3 * i, 16, 3, 4, color if on else shade(color, 0.6))
        p.rect(31, 0, 9, 19, OFF)
        for y, color in zip((3, 8, 13), lamps):
            p.oval(35, y + 1, 2, 2, color if on else light(OFF, 0.15))
    elif view == 'down':
        p.back(19, 3, 22, 12, on, OFF)
        p.rect(28, 15, 4, 2, DARK)
        p.rect(6, 1, 9, 17, OFF)
        for y in (4, 7, 10, 13):
            p.rect(8, y, 5, 1, PINK if on else light(OFF, 0.2))
    else:
        p.rounded(14, 15, 4, 12, 1, DARK)
        for i, color in enumerate(RAINBOW):
            p.rect(15, 15 + 2 * i, 2, 2, color if on else shade(color, 0.6))
        p.beside(6, 15, screen, on)
        p.rect(3, 26, 8, 13, OFF)
        for y, color in zip((28, 32, 36), lamps):
            p.rect(8, y, 2, 2, color if on else light(OFF, 0.15))


COMPUTERS = {
    'laptop': laptop,
    'one-screen': one_screen,
    'two-screens': two_screens,
    'wide-screen': wide_screen,
    'old-computer': old_computer,
    'gaming-computer': gaming_computer,
}


def computer(name, view, on):
    if view == 'right':
        return computer(name, 'left', on).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    pen = Pen(SIDE if view == 'left' else FRONT, MARGINS[view])
    COMPUTERS[name](pen, view, on)
    return outline(pen.layer)


COMPUTER_NAMES = [name.replace('-', ' ').capitalize() for name in COMPUTERS]


def key(name):
    return name.lower().replace(' ', '-')


def with_shadow(image):
    """A decoration as it stands on the floor. The foot is 3 px above the lower edge."""
    w, h = image.size
    result = Image.new('RGBA', (w + 2, h + 3))
    ImageDraw.Draw(result).ellipse([0, h - 4, w + 1, h + 2], fill=SHADOW)
    result.alpha_composite(image, (1, 0))
    return result


def pictures():
    """Everything the app needs, by name."""
    from props import PROPS

    found = {key(name): with_shadow(image) for name, (image, _) in OFFICE.items()}
    found |= {f'thing-{key(name)}': image for name, (image, _) in DESK.items()}
    for view in MARGINS:
        found[f'desk-{view}'] = PROPS[f'desk-{view}-empty']
        for name in COMPUTERS:
            found[f'{name}-{view}'] = computer(name, view, False)
            found[f'{name}-{view}-on'] = computer(name, view, True)
    return found


def sheet():
    """Packs the pictures in rows, tallest first. Returns also where each one is."""
    found = pictures()
    width, x, y, row, frames = 512, 0, 0, 0, {}
    for name in sorted(found, key=lambda n: (-found[n].height, n)):
        w, h = found[name].size
        if x + w > width:
            x, y, row = 0, y + row + 1, 0
        frames[name] = [x, y, w, h]
        x, row = x + w + 1, max(row, h)
    image = Image.new('RGBA', (width, y + row))
    for name, (x, y, *_) in frames.items():
        image.paste(found[name], (x, y))
    return image, {
        'size': list(image.size),
        'frames': dict(sorted(frames.items())),
        'margins': MARGINS,
        'places': PLACES,
    }


def furnished(view, name, things, on=True):
    """A desk as the app composes it."""
    found = pictures()
    left, top = MARGINS[view]
    image = Image.new('RGBA', SIDE if view in ('left', 'right') else FRONT)
    image.alpha_composite(found[f'desk-{view}'], (left, top))
    image.alpha_composite(found[f'{name}-{view}{"-on" if on else ""}'])
    placed = sorted(zip(PLACES[view], things), key=lambda item: item[0][1])
    for (x, y), thing in placed:
        art = found[f'thing-{thing}']
        image.alpha_composite(art, (left + x - art.width // 2, max(0, top + y - art.height + 1)))
    return image


def review(folder):
    """All objects with their names, as spec 005 shows them."""
    base = '/usr/share/fonts/truetype/dejavu/DejaVuSans'
    small, big = ImageFont.truetype(f'{base}.ttf', 15), ImageFont.truetype(f'{base}-Bold.ttf', 20)
    page = Image.new('RGB', (1280, 1500), (253, 248, 236))
    d = ImageDraw.Draw(page)
    y = 24

    def row(title, items, height, scale, columns):
        nonlocal y
        d.text((28, y), title, font=big, fill=(58, 50, 52))
        y += 34
        width = (1280 - 56 - 10 * (columns - 1)) // columns
        for i, (name, (image, _)) in enumerate(items):
            x, top = 28 + (i % columns) * (width + 10), y + (i // columns) * (height + 10)
            d.rounded_rectangle([x, top, x + width, top + height], 6, (236, 212, 172), (217, 198, 160), 2)
            art = image.resize((image.width * scale, image.height * scale), Image.Resampling.NEAREST)
            page.paste(art, (x + (width - art.width) // 2, top + height - 34 - art.height), art)
            d.text((x + width / 2, top + height - 18), name, font=small, fill=(58, 50, 52), anchor='mm')
        y += (height + 10) * ((len(items) + columns - 1) // columns) + 14

    for kind in ('Party', 'Halloween', 'Christmas'):
        row(kind, [item for item in OFFICE.items() if item[1][1] == kind], 186, 3, 6)
    row('On your own desk', list(DESK.items()), 108, 4, 6)
    computers = [(name, computer(key(name), 'up', True)) for name in COMPUTER_NAMES]
    row('Your computer', [(name, (art.crop(art.getbbox()), '')) for name, art in computers], 140, 4, 6)
    page.crop((0, 0, 1280, y)).save(f'{folder}/objects.png')


def scenes(folder):
    """The lounge with decorations, and some desks with things of their owners."""
    from preview import T, WELCOME, compose

    placed = [('Christmas tree', 48.5, 27.5), ('Presents', 48.9, 28.4), ('Snowman', 59.5, 28.5), ('Reindeer', 61.5, 29.5),
              ('Balloons', 43.5, 33), ('Cake', 51.6, 33), ('Star light', 38, 28.6), ('Candy cane', 57, 29.6)]
    office = compose(WELCOME, objects=[(OFFICE[name][0], x, y) for name, x, y in placed])
    crop = office.crop((35 * T, 24 * T, 65 * T, 40 * T))
    crop.resize((crop.width * 3, crop.height * 3), Image.Resampling.NEAREST).save(f'{folder}/office.png')

    examples = [
        ('up', 'laptop', ('teddy-bear', 'cactus')),
        ('up', 'old-computer', ('rubber-duck', 'picture-frame', 'mug')),
        ('up', 'gaming-computer', ('water-bottle',)),
        ('down', 'two-screens', ('lamp', 'books')),
        ('left', 'wide-screen', ('phone', 'trophy')),
    ]
    desks = Image.new('RGBA', (sum(40 if view == 'left' else 56 for view, *_ in examples), 66), (236, 212, 172))
    x = 3
    for view, name, things in examples:
        art = furnished(view, name, things)
        desks.alpha_composite(art, (x, 62 - art.height))
        x += art.width + 6
    desks.resize((desks.width * 5, desks.height * 5), Image.Resampling.NEAREST).convert('RGB').save(f'{folder}/desks.png')


if __name__ == '__main__':
    review(sys.argv[1])
    scenes(sys.argv[1])
