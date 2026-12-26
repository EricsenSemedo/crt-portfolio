"""Build the wanted poster's paper: torn edges, curled corners, old folds, two nails and a strip of tape.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-wanted-poster.py

Writes public/models/wanted-poster/wanted-poster.glb. The picture and the words stay in createWantedPoster.ts:
Sheet has straight 0 to 1 UVs over the flat paper, so that canvas goes on unchanged. Origin: the middle of
the sheet at the wall, +Z into the room. References and sizes: docs/room-references/wanted-poster.md.
"""
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from background_model_kit import *

OUTPUT = ROOT / 'public/models/wanted-poster/wanted-poster.glb'
W, H = .86 * 1.2, .86 * 1.2 * 724 / 512
random.seed(8)

# Rows and columns are closer at the edges, and three of them lie on the folds the canvas draws.
FOLDS, FOLD_U = (1 - .69, 1 - .36), .5
US = [0, .025, .07, .14, .23, .33, .42, FOLD_U, .58, .67, .77, .86, .93, .975, 1]
VS = [0, .018, .05, .095, .15, .22, FOLDS[0], .40, .50, .58, FOLDS[1], .72, .80, .87, .925, .965, .988, 1]


def roll(distance, radius, limit):
    """Follow a cylinder for `distance`, then go straight on: (along the wall, off the wall)."""
    if distance <= 0:
        return 0, 0
    angle = min(distance / radius, limit)
    rest = distance - angle * radius
    return math.sin(angle) * radius + math.cos(angle) * rest - distance, (1 - math.cos(angle)) * radius + math.sin(angle) * rest


def place(u, v):
    x, y = (u - .5) * W, (v - .5) * H
    # Paper never lies dead flat: it bellies out between the folds, which stand up as soft ridges.
    z = .010 + .010 * math.sin(u * math.pi) * (1 - v) + .004 * math.sin(u * 7 + v * 5) * math.sin(v * 9)
    for at, lift in ((FOLDS[0], .010), (FOLDS[1], -.006)):
        z += lift * math.exp(-abs(v - at) / .035)
    z += .006 * math.exp(-abs(u - FOLD_U) / .04)
    slide, lift = roll((.2 - v) * H, 1.3, .3)
    y, z = y - slide, z + lift
    for side, reach, tight, limit in ((-1, .115, .10, 1.05), (1, .14, .085, 1.25)):  # The bottom corners curl on a diagonal.
        corner = ((side * (u - .5) * W + W / 2) - (W - reach) + (reach - v * H)) / math.sqrt(2) - reach * .3
        slide, lift = roll(corner, tight, limit)
        x, y, z = x + side * slide / math.sqrt(2), y - slide / math.sqrt(2), z + lift
    slide, lift = roll(((u * W) - W + .11 + (.11 - (1 - v) * H)) / math.sqrt(2), .12, 1.15)  # The top right has let go.
    return Vector((x + slide / math.sqrt(2), y + slide / math.sqrt(2), max(z + lift, .004)))


# Torn edges: every outline point is pulled in a little, so uvs stay true and nothing printed is lost.
def torn(t, side):
    tear = .0035 * abs(math.sin(t * 31 + side)) + random.uniform(0, .0045)
    for at, deep, wide, edge in ((.47, .030, .020, 0), (.77, .017, .014, 1), (.20, .014, .016, 1), (.30, .010, .02, 3), (.71, .013, .018, 2)):
        if edge == side:
            tear += deep * max(1 - abs(t - at) / wide, 0)
    return tear


def split(stops, extra):
    return sorted(set(stops) | set(extra))


# The grid stops one step inside the paper; a ragged rim with twice the points joins it to the torn outline.
inner_u, inner_v = US[1:-1], VS[1:-1]
flat = [(u, v) for v in inner_v for u in inner_u]
n = len(inner_u)
faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(inner_v) - 1) for i in range(n - 1)]
ring = [i for i in range(n)] + [j * n + n - 1 for j in range(1, len(inner_v))] + [(len(inner_v) - 1) * n + i for i in range(n - 2, -1, -1)] + [j * n for j in range(len(inner_v) - 2, 0, -1)]
outer = []


def edge_point(u, v, side):
    pull = torn(v if side in (0, 1) else u, side)
    return {0: (pull, v), 1: (1 - pull, v), 2: (u, 1 - pull * W / H), 3: (u, pull * W / H)}[side]


for k, i in enumerate(ring):
    (u, v), (u2, v2) = flat[i], flat[ring[(k + 1) % len(ring)]]
    corner = (u in (inner_u[0], inner_u[-1])) and (v in (inner_v[0], inner_v[-1]))
    side_of = lambda u, v, u2, v2: 3 if v == v2 == inner_v[0] else 1 if u == u2 == inner_u[-1] else 2 if v == v2 == inner_v[-1] else 0
    here = side_of(u, v, u2, v2)
    points = []
    if corner:  # A worn, rounded tip.
        cu, cv = (0 if u < .5 else 1), (0 if v < .5 else 1)
        pu, pv = (lambda a, c: c + (a - c) * .16), (lambda a, c: c + (a - c) * .16)
        before = {3: 0, 1: 3, 2: 1, 0: 2}[here]
        points = [edge_point(u, v, before), (pu(u, cu), pv(v, cv)), edge_point(u, v, here)]
    else:
        points = [edge_point(u, v, here)]
    base = len(flat) + len(outer)
    middle = edge_point(u + (u2 - u) * random.uniform(.35, .65), v + (v2 - v) * random.uniform(.35, .65), here)
    outer.append((i, ring[(k + 1) % len(ring)], points, middle))
rim, index = [], []
for i, nxt, points, middle in outer:
    index.append(len(flat) + len(rim))
    rim += points + [middle]
for k, (i, nxt, points, middle) in enumerate(outer):
    first = index[k]
    chain = list(range(first, first + len(points) + 1))
    after = index[(k + 1) % len(outer)]
    for a, b_ in zip(chain[:len(points)], chain[1:len(points)]):
        faces.append((i, a, b_))
    last = chain[len(points) - 1]
    faces += [(i, last, chain[-1]), (i, chain[-1], nxt), (nxt, chain[-1], after)]
# Pin one point of each side to the full 0 to 1 span: the printed picture covers the paper edge to edge.
flat += rim
for axis in (0, 1):
    for end in (0, 1):
        i = (min if end == 0 else max)(range(len(flat)), key=lambda q: flat[q][axis])
        flat[i] = tuple(float(end) if a == axis else c for a, c in enumerate(flat[i]))
points = [place(u, v) for u, v in flat]
fixed = []
for f in faces:
    fixed.append(f if polygon_normal([Vector((*flat[i], 0)) for i in f]).z > 0 else f[::-1])


def crumple():
    """Fine wrinkles, a few hard creases and the paper's tooth. The folds are in the mesh."""
    size = 256
    h = .30 * noise(size, 2, 7, 5) + .05 * noise(size, 20, 90, 6)
    v, u = np.mgrid[0:size, 0:size] / size
    rng = np.random.default_rng(12)
    for _ in range(16):
        a, x, y, length = rng.uniform(0, math.pi), rng.random(), rng.random(), rng.uniform(.08, .28)
        along, across = (u - x) * math.cos(a) + (v - y) * math.sin(a), -(u - x) * math.sin(a) + (v - y) * math.cos(a)
        h += rng.choice((-1, 1)) * .9 * np.exp(-np.abs(across) / .010) * np.clip(1 - np.abs(along) / length, 0, 1)
    return relief(h, .55)


pictures = {'paper-relief': webp(crumple(), 45)}
paper = Part('Sheet', material('Aged paper', (.76, .62, .38), .92, normal='paper-relief', normal_scale=.6), smooth=80, ao=None)
paper.add(points, fixed, uvs=flat)
# The bare back shows where corners curl over. Only the curled parts and the rim need it.
back = Part('Back', material('Back of the paper', (.50, .38, .22), .95), smooth=80, ao=None)
seen = [f[::-1] for f in fixed if any(flat[i][1] < .23 and abs(flat[i][0] - .5) > .22 for i in f) or any(flat[i][1] > .86 and flat[i][0] > .76 for i in f)]
used = sorted({i for f in seen for i in f})
spot = {i: k for k, i in enumerate(used)}
away = {i: Vector() for i in used}  # A paper's thickness behind the front, so the two never fight.
for f in seen:
    for i in f:
        away[i] += polygon_normal([points[k] for k in f])
back.add([points[i] + away[i].normalized() * .002 for i in used], [tuple(spot[i] for i in f) for f in seen])

iron = Part('Nail', material('Rusty nail', (.115, .070, .048), .6, .5), smooth=50)


def nail(x, y, z, lean, size=1.0):
    """A cut nail: a square shank, and a hammered head that is not quite round."""
    foot, tip = Vector((x, y, 0)), Vector((x + lean[0], y + lean[1], z))
    way = (tip - foot).normalized()
    beam(iron, foot, tip, .013 * size, .013 * size, 0, caps=False)
    side, over = frame_of(way)
    rings = []
    for r, d in ((.017, -.002), (.0235, .002), (.0225, .007), (.012, .0105)):
        rings.append([tip + way * d * size + (side * math.cos(a) + over * math.sin(a)) * r * size * (1 + .10 * math.sin(3 * a + x * 9)) for a in (math.tau * k / 10 for k in range(10))])
    skin(iron, rings, color=[(.7, .7, .7), (1, 1, 1), (1, 1, 1), (.85, .85, .85)])


pin = place(.5, 1 - .030)
nail(0, pin.y, pin.z + .020, (.004, .007), .9)
nail(W / 2 - .045, H / 2 - .040, .050, (.010, -.012), .85)  # The corner tore off this one.

# The scrap that stayed behind when the corner let go, still under its nail.
scrap = [(-.030, -.026), (-.008, -.034), (.012, -.022), (.036, -.028), (.041, .012), (.030, .034), (-.004, .030), (-.024, .012)]
back.add([(W / 2 - .045 + x, H / 2 - .040 + y, .0035 + .005 * abs(x) / .04) for x, y in scrap], [tuple(range(8))], color=(1, 1, 1))

# Yellowed tape over the top left corner: it follows the paper, then steps down to the wall.
tape = Part('Tape', material('Yellowed tape', (.52, .41, .22), .38), smooth=60, ao=None)
turn = Vector((math.cos(math.radians(42)), math.sin(math.radians(42)), 0))
cross = Vector((-turn.y, turn.x, 0))
middle, strip = Vector((-W / 2 + .035, H / 2 - .035, 0)), []
for i in range(9):
    t = -.135 + .27 * i / 8
    for k in (-1, 0, 1):
        jag = (.006 if k == 0 else -.003) * (1 if i == 8 else -1 if i == 0 else 0)
        p = middle + turn * (t + jag) + cross * (.043 * k)
        u, v = p.x / W + .5, p.y / H + .5
        on = 0 <= u <= 1.0 and v <= 1.0
        strip.append(Vector((p.x, p.y, (place(max(u, 0), min(v, 1)).z + .0035) if on else .004)))
tape.add(strip, [(i * 3 + k, i * 3 + k + 3, i * 3 + k + 4, i * 3 + k + 1) for i in range(8) for k in range(2)])

ordered = [paper, back, iron, tape]
write_glb(OUTPUT, ordered, pictures, 1200, 20, empties=[('Centre', (0, 0, 0))])
used_uv = np.array(flat)
print('SHEET UV', used_uv.min(0), used_uv.max(0), 'reach off the wall', round(max(p.z for p in points), 3))
