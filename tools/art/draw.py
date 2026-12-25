"""Shared drawing helpers for the Garden house artwork (plan P-5)."""

from PIL import Image, ImageDraw

LINE = (58, 50, 52)
FLOOR, FLOOR_DARK, FLOOR_LINE = (236, 212, 172), (226, 198, 154), (210, 180, 136)
WALL, WALL_BASE, WALL_TOP = (238, 244, 226), (130, 164, 104), (92, 112, 84)
CARPET, CARPET_DARK = (186, 146, 186), (174, 134, 176)
WOOD = (196, 140, 92)
GRASS, STONE, STONE_LIGHT, STONE_LINE = (134, 192, 104), (226, 206, 168), (240, 224, 190), (204, 182, 144)
POND, POND_LIGHT, POND_BANK = (96, 176, 214), (112, 192, 226), (206, 190, 150)
SAGE, CORAL, BLUE, HONEY, PURPLE = (110, 160, 110), (226, 120, 120), (104, 146, 190), (240, 190, 96), (150, 112, 180)
CREAM, WHITE, DARK = (240, 236, 220), (250, 250, 252), (58, 60, 84)
LEAF, LEAF_LIGHT = (86, 164, 96), (132, 190, 124)
SHADOW = (30, 20, 50, 60)


def shade(color, factor):
    return tuple(max(0, min(255, int(v * factor))) for v in color)


def mix(a, b, amount):
    return tuple(int(a[i] * (1 - amount) + b[i] * amount) for i in range(3))


def light(color, amount=0.3):
    return mix(color, (255, 255, 255), amount)


def rect(d, x, y, w, h, fill):
    d.rectangle([x, y, x + w - 1, y + h - 1], fill=fill)


def rounded(d, x, y, w, h, r, fill):
    d.rounded_rectangle([x, y, x + w - 1, y + h - 1], r, fill=fill)


def oval(d, x, y, rx, ry, fill):
    d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=fill)


def outline(image, color=LINE):
    """Puts a 1 px line around everything drawn."""
    w, h = image.size
    alpha = image.getchannel('A').load()
    result = image.copy()
    pixels = result.load()
    for x in range(w):
        for y in range(h):
            if alpha[x, y] == 0 and any(
                0 <= x + dx < w and 0 <= y + dy < h and alpha[x + dx, y + dy] == 255
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
            ):
                pixels[x, y] = (*color, 255)
    return result
