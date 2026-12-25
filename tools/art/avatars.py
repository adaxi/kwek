"""Eight avatars for the pictures of the office that preview.py makes. The app draws its own, in
packages/client/src/avatars. Standing and walking in four directions, sitting and dancing."""

from PIL import Image, ImageDraw

from draw import light, mix, outline, oval, rect, rounded, shade

WIDTH, HEIGHT = 24, 32
# Skin, hair (or headwear), style, top, trousers.
CAST = [
    ((244, 200, 168), (92, 54, 40), 'short', (224, 90, 78), (62, 72, 110)),
    ((150, 98, 72), (38, 28, 36), 'afro', (246, 190, 72), (70, 60, 84)),
    ((250, 214, 186), (226, 150, 66), 'long', (86, 168, 150), (88, 72, 110)),
    ((206, 150, 112), (44, 34, 48), 'bun', (150, 112, 200), (54, 64, 96)),
    ((248, 208, 180), (196, 198, 210), 'beard', (76, 128, 200), (84, 76, 72)),
    ((120, 78, 60), (52, 120, 140), 'hijab', (224, 120, 150), (74, 64, 100)),
    ((240, 190, 150), (34, 38, 60), 'cap', (110, 180, 96), (60, 64, 84)),
    ((186, 128, 94), (120, 50, 46), 'tail', (240, 238, 232), (66, 96, 140)),
]
EYE, SHOE, SHOE_LIGHT, BLUSH = (48, 36, 52), (66, 50, 54), (92, 72, 74), (238, 140, 130)
CAP, CAP_DARK, CAP_LIGHT, CAP_HAIR = (228, 92, 84), (178, 62, 66), (250, 150, 136), (60, 46, 50)


def front_body(d, person, pose, back):
    """Legs, top and arms, seen from the front or the back. Returns the top of the head."""
    skin, _, _, top, trousers = person
    down = 0 if pose == 'stand' else 1
    y = 18 + down
    # In a step one foot stands and the other is lifted; the arms swing the other way.
    lifted = {'stand': (0, 0), 'a': (0, 2), 'b': (2, 0)}[pose]
    for x, lift, color in ((8, lifted[0], trousers), (13, lifted[1], shade(trousers, 0.85))):
        rect(d, x, 25, 3, 4 - lift, color)
        rect(d, x, 29 - lift, 3, 2, SHOE)
        if not back and lift:
            rect(d, x, 29 - lift, 3, 1, SHOE_LIGHT)
    rounded(d, 7, y, 10, 9, 2, top)
    rect(d, 14, y + 1, 3, 7, shade(top, 0.8))
    for x, lift, color, hand in (
        (5, lifted[0], top, skin),
        (17, lifted[1], shade(top, 0.8), shade(skin, 0.88)),
    ):
        # The arm on the side of the standing foot swings to the back, so it looks shorter.
        length = 5 if pose == 'stand' else (6 if lift else 3)
        rect(d, x, y + 1, 2, length, color)
        rect(d, x, y + 1 + length, 2, 2, hand)
    return 5 + down


def head_front(d, person, y):
    skin, hair, style, _, _ = person
    dark, bright = shade(hair, 0.74), mix(hair, (255, 255, 255), 0.28)
    if style == 'long':
        rounded(d, 4, y + 1, 16, 16, 4, dark)
    if style == 'tail':
        rect(d, 18, y + 6, 3, 9, dark)
        rect(d, 18, y + 6, 1, 7, hair)
    if style == 'hijab':
        rounded(d, 4, y, 16, 16, 5, hair)
    rounded(d, 5, y + 1, 14, 12, 4, skin)
    rect(d, 17, y + 5, 2, 6, shade(skin, 0.9))
    for x in (9, 14):
        rect(d, x, y + 7, 1, 3, EYE)
    d.point([(7, y + 10), (16, y + 10)], fill=mix(skin, BLUSH, 0.75))
    d.line([11, y + 11, 12, y + 11], fill=shade(skin, 0.72))
    if style == 'afro':
        oval(d, 11.5, y + 1, 10, 5, hair)
        rect(d, 3, y + 2, 3, 7, hair)
        rect(d, 18, y + 2, 3, 7, dark)
        rect(d, 7, y - 2, 6, 2, bright)
    elif style == 'hijab':
        d.arc([4, y - 1, 19, y + 15], 150, 390, fill=hair, width=3)
        rounded(d, 5, y - 1, 14, 5, 3, hair)
        rounded(d, 6, y + 12, 12, 4, 2, hair)
        rect(d, 8, y, 6, 1, bright)
        d.line([8, y + 14, 14, y + 14], fill=dark)
    elif style == 'cap':
        rounded(d, 5, y - 2, 14, 7, 4, CAP)
        rect(d, 4, y + 4, 16, 2, CAP_DARK)
        rect(d, 8, y - 1, 5, 1, CAP_LIGHT)
        rect(d, 5, y + 6, 1, 3, hair)
        rect(d, 18, y + 6, 1, 3, hair)
    else:
        rounded(d, 4, y - 1, 16, 6, 4, hair)
        rect(d, 4, y + 3, 3, 5, hair)
        rect(d, 17, y + 3, 3, 5, dark)
        rect(d, 7, y + 4, 4, 2, hair)
        rect(d, 14, y + 4, 3, 1, hair)
        rect(d, 7, y, 7, 1, bright)
        if style == 'long':
            rect(d, 4, y + 5, 2, 10, hair)
            rect(d, 18, y + 5, 2, 10, dark)
    if style == 'bun':
        rounded(d, 8, y - 4, 8, 5, 2, hair)
        rect(d, 10, y - 3, 3, 1, bright)
    if style == 'beard':
        rounded(d, 6, y + 10, 12, 4, 2, hair)
        rect(d, 10, y + 11, 4, 1, (170, 90, 84))


def head_back(d, person, y):
    skin, hair, style, _, _ = person
    dark, bright = shade(hair, 0.74), mix(hair, (255, 255, 255), 0.28)
    rounded(d, 5, y + 1, 14, 12, 4, shade(skin, 0.92))
    if style == 'afro':
        rounded(d, 2, y - 3, 20, 15, 6, hair)
        rect(d, 19, y + 2, 3, 6, dark)
        rect(d, 7, y - 2, 6, 2, bright)
        rect(d, 6, y + 10, 12, 1, dark)
        return
    if style == 'cap':
        rounded(d, 5, y + 3, 14, 9, 3, hair)
        rounded(d, 5, y - 2, 14, 8, 4, CAP)
        rect(d, 5, y + 5, 14, 1, CAP_DARK)
        rect(d, 10, y + 4, 4, 2, hair)
        rect(d, 10, y + 6, 4, 1, CAP_DARK)
        rect(d, 8, y - 1, 5, 1, CAP_LIGHT)
        return
    length = {'long': 17, 'hijab': 17}.get(style, 12)
    rounded(d, 4, y - 1, 16, length, 5 if length == 12 else 4, hair)
    rect(d, 18, y + 3, 2, length - 7, dark)
    rect(d, 7, y, 7, 1, bright)
    if style == 'long':
        for x in (8, 12, 15):
            rect(d, x, y + 8, 1, 7, dark)
    elif style == 'hijab':
        d.line([6, y + 11, 11, y + 14, 12, y + 14, 17, y + 11], fill=dark)
    elif style == 'tail':
        rect(d, 9, y + 4, 6, 2, (246, 190, 72))
        rounded(d, 9, y + 6, 6, 11, 2, hair)
        rect(d, 13, y + 6, 2, 10, dark)
    else:
        rect(d, 7, y + 9, 10, 1, dark)
    if style == 'bun':
        rounded(d, 8, y - 4, 8, 6, 2, hair)
        rect(d, 10, y - 3, 3, 1, bright)
        rect(d, 9, y + 2, 6, 1, dark)


def side_leg(d, stride, trousers, shoe):
    """A leg of someone who looks to the left. Stride: 0 stands, -1 steps forward, 1 pushes off."""
    if stride == 0:
        rect(d, 10, 25, 4, 4, trousers)
        rect(d, 9, 29, 5, 2, shoe)
    elif stride < 0:
        rect(d, 9, 25, 4, 2, trousers)
        rect(d, 7, 27, 4, 2, trousers)
        rect(d, 5, 29, 5, 2, shoe)
    else:
        rect(d, 11, 25, 4, 2, trousers)
        rect(d, 13, 27, 3, 2, trousers)
        rect(d, 14, 28, 4, 2, shoe)


def side_arm(d, swing, y, sleeve, hand):
    if swing == 0:
        rect(d, 11, y + 2, 3, 5, sleeve)
        rect(d, 11, y + 7, 3, 2, hand)
    elif swing < 0:
        rect(d, 10, y + 2, 3, 3, sleeve)
        rect(d, 8, y + 4, 3, 2, sleeve)
        rect(d, 6, y + 5, 2, 2, hand)
    else:
        rect(d, 12, y + 2, 3, 3, sleeve)
        rect(d, 14, y + 4, 2, 2, sleeve)
        rect(d, 16, y + 5, 2, 2, hand)


def side(d, person, pose):
    skin, hair, style, top, trousers = person
    down = 0 if pose == 'stand' else 1
    stride = {'stand': 0, 'a': -1, 'b': 1}[pose]
    y, body = 5 + down, 18 + down
    dark, bright = shade(hair, 0.74), mix(hair, (255, 255, 255), 0.28)

    side_leg(d, -stride, shade(trousers, 0.72), shade(SHOE, 0.8))
    if stride:
        side_arm(d, stride, body, shade(top, 0.66), shade(skin, 0.8))
    side_leg(d, stride, trousers, SHOE)
    rounded(d, 8, body, 8, 9, 2, top)
    rect(d, 14, body + 1, 2, 7, shade(top, 0.86))
    if style == 'long':
        rounded(d, 11, y + 2, 9, 15, 3, dark)
    if style == 'tail':
        rounded(d, 18, y + 4, 4, 12, 1, hair)
        rect(d, 20, y + 6, 2, 9, dark)
        rect(d, 18, y + 4, 2, 2, (246, 190, 72))
    if style == 'hijab':
        rounded(d, 6, y + 9, 13, 7, 3, hair)
    side_arm(d, -stride, body, shade(top, 0.74), skin)

    rounded(d, 5, y + 1, 13, 12, 4, skin)
    rect(d, 4, y + 8, 1, 2, skin)  # Nose.
    rect(d, 7, y + 7, 1, 3, EYE)
    rect(d, 9, y + 10, 2, 1, mix(skin, BLUSH, 0.75))
    rect(d, 6, y + 11, 2, 1, shade(skin, 0.72))
    if style == 'afro':
        oval(d, 12, y + 1, 9.5, 5, hair)
        rounded(d, 11, y + 1, 11, 10, 4, hair)
        rect(d, 19, y + 4, 3, 5, dark)
        rect(d, 8, y - 2, 6, 2, bright)
        rect(d, 11, y + 7, 2, 3, shade(skin, 0.85))
    elif style == 'hijab':
        rounded(d, 5, y - 1, 15, 6, 4, hair)
        rounded(d, 11, y + 1, 9, 13, 3, hair)
        rect(d, 5, y + 3, 1, 3, hair)
        rect(d, 7, y + 13, 7, 2, hair)
        rect(d, 8, y, 6, 1, bright)
        rect(d, 11, y + 5, 1, 7, dark)
        rect(d, 18, y + 4, 2, 9, dark)
    elif style == 'cap':
        rounded(d, 11, y + 3, 8, 8, 2, hair)
        rect(d, 10, y + 6, 2, 3, shade(skin, 0.85))
        rounded(d, 5, y - 2, 14, 7, 4, CAP)
        rect(d, 1, y + 4, 9, 2, CAP_DARK)
        rect(d, 10, y + 4, 9, 1, CAP_DARK)
        rect(d, 8, y - 1, 5, 1, CAP_LIGHT)
    else:
        back = 13 if style == 'long' else 10
        rounded(d, 4, y - 1, 16, 6, 4, hair)
        rounded(d, 12, y + 1, 8, back, 3, hair)
        rect(d, 5, y + 4, 4, 2, hair)
        rect(d, 9, y + 4, 4, 1, hair)
        rect(d, 18, y + 3, 2, back - 4, dark)
        rect(d, 8, y, 7, 1, bright)
        rect(d, 11, y + 7, 2, 2, shade(skin, 0.85))
    if style == 'bun':
        rounded(d, 12, y - 4, 8, 6, 2, hair)
        rect(d, 14, y - 3, 3, 1, bright)
    if style == 'beard':
        rounded(d, 5, y + 10, 9, 4, 2, hair)
        rect(d, 10, y + 8, 2, 3, hair)
        rect(d, 6, y + 11, 2, 1, (170, 90, 84))


def frame(person, direction, pose):
    image = Image.new('RGBA', (WIDTH, HEIGHT))
    d = ImageDraw.Draw(image)
    if direction in ('left', 'right'):
        side(d, person, pose)
        if direction == 'right':
            image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    else:
        y = front_body(d, person, pose, direction == 'up')
        (head_back if direction == 'up' else head_front)(d, person, y)
    return outline(image)


def sitting(person, direction):
    """On a chair: the lap in front of the body, and the feet on the floor. The feet of the picture
    are at the line where the chair touches the floor."""
    skin, _, _, top, trousers = person
    image = Image.new('RGBA', (WIDTH, HEIGHT))
    d = ImageDraw.Draw(image)
    if direction in ('left', 'right'):
        # The side view with its legs replaced, a little lower than someone who stands.
        body = Image.new('RGBA', (WIDTH, HEIGHT))
        side(ImageDraw.Draw(body), person, 'stand')
        rect(ImageDraw.Draw(body), 0, 26, WIDTH, HEIGHT - 26, (0, 0, 0, 0))
        far = shade(trousers, 0.72)
        rect(d, 5, 26, 3, 3, far)
        rect(d, 7, 24, 8, 3, trousers)
        rect(d, 6, 24, 3, 5, trousers)
        rect(d, 4, 28, 5, 2, SHOE)
        image.alpha_composite(body, (0, 0))
        rect(d, 6, 24, 9, 3, trousers)
        rect(d, 6, 23, 3, 2, skin)
        if direction == 'right':
            image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    elif direction == 'down':
        rounded(d, 7, 18, 10, 8, 2, top)
        rect(d, 14, 19, 3, 6, shade(top, 0.8))
        for x, color in ((7, trousers), (13, shade(trousers, 0.85))):
            rounded(d, x, 23, 4, 5, 1, color)
            rect(d, x, 23, 4, 2, light(color, 0.14))
            rect(d, x, 27, 4, 2, SHOE)
        for x, color, hand in ((5, top, skin), (17, shade(top, 0.8), shade(skin, 0.88))):
            rect(d, x, 19, 2, 4, color)
            rect(d, x + (1 if x < 12 else -1), 23, 2, 2, hand)
        head_front(d, person, 5)
    else:
        rounded(d, 7, 18, 10, 9, 2, top)
        rect(d, 14, 19, 3, 7, shade(top, 0.8))
        for x, color in ((5, top), (17, shade(top, 0.8))):
            rect(d, x, 19, 2, 5, color)
        head_back(d, person, 5)
    return outline(image)


def dancing(person, step):
    """One arm up and one to the side, with a leg out. The second step is the other way round."""
    skin, _, _, top, trousers = person
    image = Image.new('RGBA', (WIDTH, HEIGHT))
    d = ImageDraw.Draw(image)
    rect(d, 9, 26, 3, 3, trousers)
    rect(d, 9, 29, 3, 2, SHOE)
    rect(d, 14, 25, 3, 2, shade(trousers, 0.85))
    rect(d, 16, 26, 3, 2, shade(trousers, 0.85))
    rect(d, 18, 27, 3, 2, SHOE)
    rounded(d, 7, 18, 10, 9, 2, top)
    rect(d, 14, 19, 3, 7, shade(top, 0.8))
    # The arm at the left goes up beside the head, the other one out.
    rect(d, 4, 17, 3, 3, top)
    rect(d, 2, 13, 2, 5, top)
    rect(d, 2, 10, 2, 3, skin)
    rect(d, 17, 19, 3, 2, shade(top, 0.8))
    rect(d, 20, 20, 2, 2, shade(skin, 0.88))
    if step == 'b':
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        d = ImageDraw.Draw(image)
    head_front(d, person, 6)
    return outline(image)


DIRECTIONS = ('down', 'left', 'right', 'up')


def sheet():
    """A row for each avatar: three steps in each direction, sitting in each direction, dancing."""
    image = Image.new('RGBA', (18 * WIDTH, len(CAST) * HEIGHT))
    for row, person in enumerate(CAST):
        frames = [frame(person, way, pose) for way in DIRECTIONS for pose in ('stand', 'a', 'b')]
        frames += [sitting(person, way) for way in DIRECTIONS]
        frames += [dancing(person, step) for step in 'ab']
        for column, picture in enumerate(frames):
            image.paste(picture, (column * WIDTH, row * HEIGHT))
    return image
