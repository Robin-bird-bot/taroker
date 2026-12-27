"""Draws the rail around each game's table: public/art/table/<game>-rail.png

A rail is a tile of 24 x 24 pixels: corners and edges are 8 pixels each, the middle is empty.
The browser repeats the edges to fit any table (CSS border-image). Saved 8 times larger, like all other art.

Needs Pillow. Run from the project folder: python tools/table_rail.py
"""
from pathlib import Path

from PIL import Image

SIZE, EDGE, SCALE = 24, 8, 8
OUT = Path('public/art/table')

COLOURS = {
    # outline, highlight, base, shade, gem, gem in shade
    'taroker': ('#05070e', '#5b74c4', '#2a3a74', '#1d2954', '#f2b632', '#b98a2c'),
    'warot': ('#08070a', '#77717f', '#46424c', '#312e36', '#b98aff', '#5d3f96'),
}


def pixel(game, i, j):
    """The colour of one pixel, or None in the empty middle."""
    outline, light, base, shade, gem, dull = COLOURS[game]
    a, b = min(i, SIZE - 1 - i), min(j, SIZE - 1 - j)
    depth = min(a, b)
    if depth >= EDGE:
        return None
    if a < EDGE and b < EDGE:  # a corner piece: a gem in a square frame
        if a in (0, EDGE - 1) or b in (0, EDGE - 1):
            return outline
        if max(abs(a - 3.5), abs(b - 3.5)) > 2:
            return light
        return gem if abs(a - 3.5) + abs(b - 3.5) <= 2 else shade

    along = (j if a < EDGE else i) - EDGE
    from_middle = abs(along - 3.5) + abs(depth - 3.5)
    colour = {0: outline, 1: light, 6: shade, 7: outline}.get(depth, base)
    if game == 'taroker':  # a gold stud in every tile
        if from_middle <= 1:
            return dull
        if from_middle <= 2 or (1 < depth < 6 and along in (0, 7)):
            return shade
    else:  # stone blocks with a crack
        if along == 0 and 0 < depth < 7:
            return outline
        if along == 1 and 1 < depth < 6:
            return light
        if (depth, along) in ((3, 4), (3, 5), (5, 6)):
            return shade
        if (depth, along) == (4, 5):
            return outline
    return colour


OUT.mkdir(parents=True, exist_ok=True)
for game in COLOURS:
    tile = Image.new('RGBA', (SIZE, SIZE))
    for x in range(SIZE):
        for y in range(SIZE):
            colour = pixel(game, x, y)
            if colour:
                tile.putpixel((x, y), tuple(bytes.fromhex(colour[1:])) + (255,))
    tile.resize((SIZE * SCALE, SIZE * SCALE), Image.NEAREST).save(OUT / f'{game}-rail.png', optimize=True)
    print(OUT / f'{game}-rail.png')
