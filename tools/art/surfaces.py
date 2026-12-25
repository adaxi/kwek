"""Floors, walls and garden grounds, painted on whole-map pictures that build.py cuts into tiles.

Patterns repeat on the tile grid, so that equal places give equal tiles."""

import random

from PIL import Image, ImageDraw

from draw import *  # noqa: F403

T = 16
PLANK_STARTS = (0, 29, 10, 40, 20, 5, 34, 16)
GLASS = (168, 216, 236)
# How far grass grows over the edge of a path, along a tile side.
RAGGED = (1, 0, 0, 1, 2, 1, 0, 0, 1, 1, 0, 1, 2, 2, 1, 0)


def planks(d, x0, y0, x1, y1):
    tones = (FLOOR, FLOOR_DARK, mix(FLOOR, FLOOR_DARK, 0.5))
    for row in range(y0 // 8, y1 // 8):
        y, start = row * 8, PLANK_STARTS[row % 8]
        for i in range(-1, x1 // 48 + 1):
            rect(d, i * 48 + start, y, 48, 8, tones[(row % 8 * 5) % 3])
            d.line([i * 48 + start, y, i * 48 + start, y + 7], fill=FLOOR_LINE)
        d.line([x0, y + 7, x1, y + 7], fill=FLOOR_LINE)


def carpet(d, x, y, w, h):
    """Purple carpet over whole tiles, reaching a little under the walls at its sides."""
    for i in range(x * T - 8, (x + w) * T + 8, 8):
        for j in range(y * T, (y + h) * T, 8):
            rect(d, i, j, 8, 8, CARPET_DARK if (i // 8 + j // 8) % 2 else CARPET)
    d.rectangle([x * T + 4, y * T + 7, (x + w) * T - 5, (y + h) * T - 6], outline=light(CARPET, 0.4))


def rug(d, x, y, w, h, color):
    """The rug that marks a desk area."""
    left, top, right, bottom = x * T + 2, y * T + 2, (x + w) * T - 3, (y + h) * T - 3
    d.rounded_rectangle([left, top, right, bottom], 3, fill=color, outline=shade(color, 0.84))
    d.rounded_rectangle([left + 3, top + 3, right - 3, bottom - 3], 1, outline=light(color, 0.45))


def big_rug(d, x, y, w, h, color, pattern):
    left, top, right, bottom = x * T + 2, y * T + 2, (x + w) * T - 3, (y + h) * T - 3
    d.rounded_rectangle([left, top + 1, right, bottom + 1], 4, fill=shade(color, 0.8))
    d.rounded_rectangle([left, top, right, bottom], 4, fill=color)
    d.rounded_rectangle([left + 4, top + 4, right - 4, bottom - 4], 3, outline=pattern, width=2)
    for j in range(y + 1, y + h - 1):
        for i in range(x + 1, x + w - 1):
            cx, cy = i * T + 8, j * T + 8
            if (i + j) % 2:
                d.polygon([(cx - 4, cy), (cx, cy - 4), (cx + 4, cy), (cx, cy + 4)], fill=mix(color, pattern, 0.45))


# ---- Garden grounds ----


def grass_tiles():
    random.seed(11)
    plain, flowers = [], []
    for index in range(16):
        tile = Image.new('RGB', (T, T), GRASS)
        d = ImageDraw.Draw(tile)
        for _ in range(3 if index % 2 else 2):
            x, y = random.randint(1, 14), random.randint(1, 13)
            d.line([x, y, x, y + 1], fill=random.choice([(112, 172, 92), (158, 210, 122)]))
        if index >= 10:
            for _ in range(1 + index % 2):
                x, y = random.randint(2, 13), random.randint(2, 13)
                color = ((250, 240, 250), (250, 206, 90), (240, 130, 150))[index % 3]
                rect(d, x - 1, y, 3, 1, color)
                rect(d, x, y - 1, 1, 3, color)
                d.point((x, y), fill=(250, 190, 70))
        (flowers if index >= 10 else plain).append(tile)
    return plain, flowers


def grass(image, x0, y0, x1, y1):
    plain, flowers = grass_tiles()
    for y in range(y0, y1):
        for x in range(x0, x1):
            image.paste(random.choice(flowers if random.random() < 0.13 else plain), (x * T, y * T))


def path(image, tiles, joins=frozenset()):
    """Stepping stones. The grass grows over the edge, except towards `joins`."""
    stone = Image.new('RGB', (T * 2, T), STONE)
    d = ImageDraw.Draw(stone)
    for x, y, tone in ((0, 0, 0), (16, 0, 0.35), (8, 8, 0.2), (24, 8, 0), (-8, 8, 0)):
        fill = mix(STONE_LIGHT, STONE, tone)
        d.rounded_rectangle([x, y, x + 14, y + 6], 2, fill=fill, outline=STONE_LINE)
        d.line([x + 3, y + 1, x + 9, y + 1], fill=light(fill, 0.4))
    source, target = stone.load(), image.load()
    solid = set(tiles) | set(joins)
    for tx, ty in tiles:
        left, right = (tx - 1, ty) not in solid, (tx + 1, ty) not in solid
        above, below = (tx, ty - 1) not in solid, (tx, ty + 1) not in solid
        for i in range(T):
            for j in range(T):
                gaps = [
                    gap - RAGGED[along]
                    for open_side, gap, along in (
                        (left, i, j),
                        (right, 15 - i, j),
                        (above, j, i),
                        (below, 15 - j, i),
                    )
                    if open_side
                ]
                corner = any(
                    a and b and da + db < 4
                    for a, da in ((left, i), (right, 15 - i))
                    for b, db in ((above, j), (below, 15 - j))
                )
                if corner or any(gap < 0 for gap in gaps):
                    continue
                color = source[(tx % 2) * T + i, j]
                if any(gap == 0 for gap in gaps):
                    color = STONE_LINE
                target[tx * T + i, ty * T + j] = color


def terrace(d, x0, y0, x1, y1):
    tone = mix(WOOD, FLOOR, 0.45)
    for index, x in enumerate(range(x0 * T, x1 * T, 8)):
        rect(d, x, y0 * T, 8, (y1 - y0) * T, (tone, light(tone, 0.12))[index % 2])
        d.line([x + 7, y0 * T, x + 7, y1 * T - 1], fill=shade(tone, 0.84))
    rect(d, x0 * T, y1 * T - 5, (x1 - x0) * T, 1, light(tone, 0.4))
    rect(d, x0 * T, y1 * T - 4, (x1 - x0) * T, 4, shade(WOOD, 0.78))
    rect(d, x0 * T, y1 * T - 1, (x1 - x0) * T, 1, shade(WOOD, 0.55))


def pond(image, blobs):
    """A pond of overlapping ovals (in pixels). Returns a picture with the water in white."""
    d = ImageDraw.Draw(image)
    water = Image.new('L', image.size)
    w = ImageDraw.Draw(water)
    for grow, color in ((5, shade(GRASS, 0.86)), (3, POND_BANK), (0, POND)):
        for x, y, rx, ry in blobs:
            oval(d, x, y, rx + grow, ry + grow, color)
    for x, y, rx, ry in blobs:
        oval(d, x, y + 2, rx - 4, ry - 4, POND_LIGHT)
        oval(w, x, y, rx, ry, 255)
    return water


def lily(d, x, y, flower):
    oval(d, x, y, 4, 2, (92, 166, 92))
    d.line([x, y, x + 3, y - 1], fill=POND_LIGHT)
    if flower:
        rect(d, x - 2, y - 2, 3, 2, (250, 170, 190))
        rect(d, x - 1, y - 2, 1, 1, WHITE)


def bridge(d, x, y0, y1, w):
    """A wooden bridge from top to bottom, over whole tiles."""
    left, width = x * T, w * T
    rect(d, left + width, y0 * T + 6, 3, (y1 - y0) * T - 6, (72, 140, 180))
    for y in range(y0 * T, y1 * T, 6):
        end = min(6, y1 * T - y)
        rect(d, left, y, width, end, light(WOOD, 0.22))
        rect(d, left, y, width, 1, light(WOOD, 0.42))
        rect(d, left, y + end - 1, width, 1, shade(WOOD, 0.8))
    for rail in (left, left + width - 4):
        rect(d, rail, y0 * T, 4, (y1 - y0) * T, shade(WOOD, 0.85))
        rect(d, rail + 1, y0 * T, 1, (y1 - y0) * T, light(WOOD, 0.25))
        d.line([rail - 1, y0 * T, rail - 1, y1 * T - 1], fill=LINE)
        d.line([rail + 4, y0 * T, rail + 4, y1 * T - 1], fill=shade(WOOD, 0.6))
        for y in range(y0 * T, y1 * T, 24):
            rect(d, rail - 1, y, 6, 6, LINE)
            rect(d, rail, y + 1, 4, 4, light(WOOD, 0.2))


# ---- Walls ----


def soft_shadow(layer, x, y, w, h):
    part = Image.new('RGBA', layer.size)
    rect(ImageDraw.Draw(part), x, y, w, h, SHADOW)
    layer.alpha_composite(part)


def tall_wall(d, left, right, y):
    """A wall of two tiles high that shows its front, from `left` to `right` in pixels."""
    top, w = y * T, right - left
    rect(d, left, top, w, 6, WALL_TOP)
    rect(d, left, top + 1, w, 1, light(WALL_TOP, 0.2))
    rect(d, left, top + 5, w, 1, shade(WALL_TOP, 0.75))
    rect(d, left, top + 6, w, 20, WALL)
    rect(d, left, top + 26, w, 1, shade(WALL, 0.86))
    rect(d, left, top + 27, w, 5, WALL_BASE)
    rect(d, left, top + 31, w, 1, shade(WALL_BASE, 0.7))


def low_wall(d, left, right, y):
    """A wall of one tile high with a strip of glass."""
    top, w = y * T, right - left
    rect(d, left, top, w, 5, WALL_TOP)
    rect(d, left, top + 1, w, 1, light(WALL_TOP, 0.2))
    rect(d, left, top + 4, w, 1, shade(WALL_TOP, 0.75))
    rect(d, left, top + 5, w, 8, WALL)
    rect(d, left, top + 13, w, 3, WALL_BASE)
    rect(d, left, top + 15, w, 1, shade(WALL_BASE, 0.7))
    rect(d, left, top + 5, 1, 11, shade(WALL, 0.8))
    rect(d, right - 1, top + 5, 1, 11, shade(WALL, 0.7))
    for x in range(-(-(left + 6) // T) * T, right - 20, 32):
        rect(d, x + 2, top + 6, 28 if x + 32 < right else 14, 5, GLASS)
        d.line([x + 4, top + 10, x + 8, top + 6], fill=WHITE)


def side_wall(d, x, y0, y1):
    """The top of a wall that runs from north to south, at the left pixel x."""
    rect(d, x, y0, 8, y1 - y0, WALL_TOP)
    rect(d, x + 1, y0 + 1, 2, y1 - y0 - 1, light(WALL_TOP, 0.2))
    rect(d, x + 7, y0 + 5, 1, y1 - y0 - 5, shade(WALL_TOP, 0.75))


def kitchen_floor(d, x, y, w, h):
    """Tiles of half a map tile, with a wooden edge where the planks begin."""
    for i in range(2 * w):
        for j in range(2 * h):
            color = (236, 240, 238) if (i + j) % 2 else (190, 214, 220)
            rect(d, x * T + 8 * i, y * T + 8 * j, 8, 8, color)
            rect(d, x * T + 8 * i, y * T + 8 * j + 7, 8, 1, shade(color, 0.94))
    rect(d, x * T, (y + h) * T, w * T, 2, shade(FLOOR_LINE, 0.8))


def window(d, x, y, w=30):
    rect(d, x, y, w, 17, LINE)
    rect(d, x + 1, y + 1, w - 2, 15, WHITE)
    rect(d, x + 2, y + 2, w - 4, 13, (150, 212, 240))
    rect(d, x + 2, y + 10, w - 4, 5, (134, 196, 140))
    oval(d, x + 9, y + 5, 4, 1, WHITE)
    oval(d, x + w - 10, y + 7, 3, 1, (240, 250, 255))
    rect(d, x + w // 2 - 1, y + 1, 2, 15, WHITE)
    rect(d, x - 1, y + 17, w + 2, 2, shade(WALL, 0.8))


def wall_screen(d, x, y):
    rect(d, x, y, 44, 20, LINE)
    rect(d, x + 1, y + 1, 42, 17, (56, 66, 104))
    for i, tall in enumerate((4, 7, 5, 10, 12)):
        rect(d, x + 7 + i * 5, y + 15 - tall, 3, tall, ((110, 200, 180), (250, 200, 100))[i % 2])
    rect(d, x + 32, y + 4, 8, 2, (230, 236, 250))
    rect(d, x + 32, y + 8, 6, 1, (160, 172, 210))


def wall_board(d, x, y):
    rect(d, x, y, 36, 16, LINE)
    rect(d, x + 1, y + 1, 34, 14, (252, 252, 255))
    d.line([x + 4, y + 4, x + 16, y + 4], fill=CORAL)
    d.line([x + 4, y + 7, x + 22, y + 7], fill=(84, 130, 200))
    d.line([x + 4, y + 10, x + 13, y + 10], fill=(84, 130, 200))
    rect(d, x + 24, y + 3, 8, 8, (250, 214, 110))


def clock(d, x, y):
    oval(d, x, y, 5, 5, LINE)
    oval(d, x, y, 4, 4, WHITE)
    d.line([x, y, x, y - 3], fill=LINE)
    d.line([x, y, x + 2, y], fill=LINE)


def picture(d, x, y, sky, land):
    rect(d, x, y, 16, 14, LINE)
    rect(d, x + 1, y + 1, 14, 12, CREAM)
    rect(d, x + 3, y + 3, 10, 8, sky)
    d.polygon([(x + 3, y + 10), (x + 7, y + 5), (x + 10, y + 8), (x + 12, y + 7), (x + 12, y + 10)], fill=land)


def wall_shelf(d, x, y):
    for i, color in enumerate((CORAL, HONEY, WHITE, (120, 190, 200), SAGE)):
        rect(d, x + 3 + i * 7, y + 2, 5, 5, shade(color, 0.7))
        rect(d, x + 3 + i * 7, y + 2, 4, 5, color)
    rect(d, x, y + 7, 40, 3, WOOD)
    rect(d, x, y + 7, 40, 1, light(WOOD))
    rect(d, x, y + 10, 40, 1, shade(WALL, 0.8))


def hedge(layer, width, height, top, house):
    """A clipped hedge around the garden: one tile at the sides, two at the bottom. `house` has the
    rectangles, in tiles, that stand in front of it."""
    dark, middle, bright = (72, 142, 80), (84, 156, 86), (116, 186, 102)
    clumps = [(x, y) for y in range(top * T, height * T + 8, 8) for x in range((y // 8 % 2) * 8, width * T + 1, 16)]
    part = Image.new('RGBA', layer.size)
    d = ImageDraw.Draw(part)
    for x, y in clumps:
        if 8 <= x <= width * T - 8 and y < (height - 2) * T + 8:
            continue
        oval(d, x, y + 2, 8, 7, dark)
        oval(d, x, y, 8, 6, middle)
        oval(d, x - 2, y - 2, 4, 2, bright)
        rect(d, x + 3, y + 1, 2, 1, (160, 214, 128))
    part = outline(part)
    for tiles in house:
        rect(ImageDraw.Draw(part), *(n * T for n in tiles), (0, 0, 0, 0))
    under = Image.new('RGBA', layer.size)
    under.paste((*SHADOW[:3], 60), (0, 3), part.getchannel('A'))
    layer.alpha_composite(under)
    layer.alpha_composite(part)
