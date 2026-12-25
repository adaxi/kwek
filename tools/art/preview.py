"""Draws the finished map with some people on it, the way the app does, from the files alone.

Run: python3 tools/art/preview.py [picture], default /tmp/office-preview.png. With --welcome it also
renews the picture on the sign-in screen."""

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

from avatars import sheet

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'packages/client/public/art'
T = 16
DOWN, LEFT, RIGHT, UP = 0, 3, 6, 9
SIT = {'down': 12, 'left': 13, 'right': 14, 'up': 15}
DANCE = 16
COLUMNS = 18
# Avatar, direction with step, and the feet in tiles. A number is a seat of the map.
PEOPLE = [
    (0, DOWN, 42.5, 21.5),
    (5, LEFT + 1, 38.5, 22.5),
    (6, DOWN + 1, 46.5, 33.5),
    (1, DOWN, 41.6, 40.6),
    (4, DOWN, 20.5, 11.6),
    (3, DANCE, 27.5, 21.5),
    (2, DANCE + 1, 29.5, 21.9),
]
WELCOME = [
    (0, RIGHT, 48.4, 32.4),
    (2, LEFT, 49.9, 32.4),
    (1, UP + 1, 46.5, 36.6),
    (3, LEFT, 44.6, 29.6),
    (5, DOWN + 1, 46.4, 25.4),
    (6, LEFT + 1, 59.5, 31.6),
    (7, UP, 42.5, 24.6),
]


def compose(people=PEOPLE, sitting=lambda index: index % 3 == 0, objects=()):
    """`objects` are pictures with the middle of their foot, in tiles."""
    office = json.loads((ROOT / 'packages/shared/assets/office.json').read_text())
    layers = {layer['name']: layer for layer in office['layers']}
    tiles = Image.open(ART / 'tiles.png').convert('RGBA')
    atlas = Image.open(ART / 'props.png').convert('RGBA')
    frames = json.loads((ART / 'props.json').read_text())['frames']
    avatars = sheet()
    image = Image.new('RGBA', (office['width'] * T, office['height'] * T))

    def draw_tiles(name):
        for index, gid in enumerate(layers[name]['data']):
            if gid:
                x, y = (gid - 1) % 16 * T, (gid - 1) // 16 * T
                place = (index % office['width'] * T, index // office['width'] * T)
                image.alpha_composite(tiles.crop((x, y, x + T, y + T)), place)

    def draw_prop(item):
        f = frames[item['name'] + ('-on' if item['id'] in lit else '')]['frame']
        part = atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
        assert part.size == (item['width'], item['height'])
        image.alpha_composite(part, (item['x'], item['y'] - item['height']))

    def draw_person(avatar, frame, x, y):
        px, py = round(x * T), round(y * T)
        shadow = Image.new('RGBA', image.size)
        ImageDraw.Draw(shadow).ellipse([px - 9, py - 2, px + 9, py + 3], fill=(30, 20, 50, 60))
        image.alpha_composite(shadow)
        draw_avatar(avatar, frame, px, py)

    def draw_avatar(avatar, frame, px, py):
        box = (frame * 24, avatar * 32, frame * 24 + 24, avatar * 32 + 32)
        image.alpha_composite(avatars.crop(box), (px - 12, py - 29))

    lit = set()
    draw_tiles('floor')
    draw_tiles('walls')
    order = []
    for item in layers['props']['objects']:
        properties = {p['name']: p['value'] for p in item['properties']}
        if properties.get('flat'):
            draw_prop(item)
        else:
            order.append((item['y'] - properties.get('baseline', 0), draw_prop, (item,)))
    order += [(y * T, draw_person, (avatar, frame, x, y)) for avatar, frame, x, y in people]
    for part, x, y in objects:
        place = (round(x * T - part.width / 2), round(y * T) - part.height)
        order.append((y * T, image.alpha_composite, (part, place)))
    for index, seat in enumerate(layers['seats']['objects']):
        if not sitting(index):
            continue
        properties = {p['name']: p['value'] for p in seat['properties']}
        lit.add(properties.get('screens'))
        x, y, facing = properties['feetX'], properties['feetY'], properties['facing']
        # Just behind or before the seat, of which the depth is 4 less than its lowest line.
        depth = y - (4.5 if 'behind' in properties else 3.5)
        order.append((depth, draw_avatar, (index % 8, SIT[facing], x, y)))
    for _, draw, arguments in sorted(order, key=lambda entry: entry[0]):
        draw(*arguments)
    draw_tiles('above')
    return image.convert('RGB')


if __name__ == '__main__':
    names = [name for name in sys.argv[1:] if not name.startswith('--')]
    picture = compose()
    picture.save(names[0] if names else '/tmp/office-preview.png')
    if '--welcome' in sys.argv:
        compose(WELCOME).crop((35 * T, 24 * T, 65 * T, 40 * T + 14)).save(ART / 'welcome.png', optimize=True)
