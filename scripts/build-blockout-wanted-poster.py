"""Grey blockout of the wanted poster's paper (docs/room-references/wanted-poster.md).

Same size as the live sheet after its 1.2 scale (1.032 x 1.459). Sheet has UVs 0 to 1 over the
flat paper, so the canvas drawn by createWantedPoster.ts goes on unchanged. Origin: middle of the
sheet at the wall, +Z into the room.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

reset()
W, H = .86 * 1.2, .86 * 1.2 * 724 / 512
COLS, ROWS = 16, 22


def roll(distance, radius, limit):
    """Follow a cylinder for `distance`, then go straight on: (along the wall, off the wall)."""
    if distance <= 0:
        return 0, 0
    angle = min(distance / radius, limit)
    rest = distance - angle * radius
    return (math.sin(angle) * radius + math.cos(angle) * rest - distance,
            (1 - math.cos(angle)) * radius + math.sin(angle) * rest)


verts, uvs = [], []
for j in range(ROWS + 1):
    for i in range(COLS + 1):
        u, v = i / COLS, j / ROWS
        x, y = (u - .5) * W, (v - .5) * H
        z = .012 + .012 * math.sin(u * math.pi) * (1 - v)   # Paper never lies dead flat.
        # The free bottom edge lifts gently, and each bottom corner curls on a diagonal.
        slide, lift = roll((.2 - v) * H, 1.3, .3)
        y, z = y - slide, z + lift
        for side, reach in ((-1, .17), (1, .23)):
            corner = ((side * x + W / 2) - (W - reach) + (reach - (v * H))) / math.sqrt(2) - reach * .3
            slide, lift = roll(corner, .12, 1.0)
            x, y, z = x + side * slide / math.sqrt(2), y - slide / math.sqrt(2), z + lift
        # One top corner has come loose.
        slide, lift = roll(((x + W / 2 - W + .1) + (.1 - (1 - v) * H)) / math.sqrt(2), .16, .8)
        x, y, z = x + slide / math.sqrt(2), y + slide / math.sqrt(2), z + lift
        verts.append((x, y, z))
        uvs.append((u, v))
faces = [(a, a + 1, a + COLS + 2, a + COLS + 1) for j in range(ROWS) for a in (j * (COLS + 1) + i for i in range(COLS))]
sheet = add('Sheet', verts, faces, grey(.72))
if sum(p.normal.y for p in sheet.data.polygons) > 0:
    sheet.data.flip_normals()
layer = sheet.data.uv_layers.new(name='UVMap')
for loop in sheet.data.loops:
    layer.data[loop.index].uv = uvs[loop.vertex_index]
sheet.data.polygons.foreach_set('use_smooth', [True] * len(sheet.data.polygons))

dark = grey(.16)
rod('Nail', (0, H / 2 - .055, 0), (0, H / 2 - .05, .05), .011, dark, 10)
rod('Nail', (0, H / 2 - .05, .05), (0, H / 2 - .049, .062), .028, dark, 14, .024)
# A strip of tape holds the left corner; the right one has let go.
box('Tape', (.26, .085, .006), (-W / 2 + .03, H / 2 - .03, .022), grey(.5), rot=Matrix.Rotation(math.radians(42), 4, 'Z'))
empty('Centre', (0, 0, 0))
export('wanted-poster')
