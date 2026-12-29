"""Build the worn leather basketball: pressed-in channels, pebbled skin, valve, no lettering.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-basketball.py

Origin at the centre, radius 1 unit, so the scale in the scene is simply the ball's radius.
The mesh follows the seams: two great circles that cross at +Z and -Z, and a bowed loop round each.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from play_kit import *

EDGE, WALL, BED, DEPTH = .036, .021, .012, .021  # Channel half widths, and how deep it is pressed.
SQUARE = .33      # Half width of the patch at each pole.
TILE = .42        # One pebble tile, in ball radii.


def loop_angle(a):
    return np.arccos(.52 + .2 * np.cos(2 * a))


def loop_slope(a):
    return (loop_angle(a + .001) - loop_angle(a - .001)) / .002


def seam_distance(p):
    """Shortest way to a channel's middle, on the unit sphere."""
    p = p / np.linalg.norm(p, axis=-1, keepdims=True)
    around, down = np.arctan2(p[..., 1], p[..., 0]), np.arccos(np.clip(np.abs(p[..., 2]), 0, 1))
    slant = np.sqrt(1 + (loop_slope(around) / np.maximum(np.sin(down), .2)) ** 2)
    return np.minimum(np.minimum(np.abs(p[..., 0]), np.abs(p[..., 1])), np.abs(down - loop_angle(around)) / slant)


def field(p):
    t = np.clip((EDGE - seam_distance(p)) / (EDGE - BED), 0, 1)
    return np.linalg.norm(p, axis=-1) - (1 - DEPTH * t * t * (3 - 2 * t))


def mesh():
    lines = [-1, -.68, -.42, -.22, -EDGE / SQUARE, -WALL / SQUARE]
    lines += [0] + [-v for v in reversed(lines)]
    n = len(lines)
    points, faces = [], []
    # The square's rim, once round, as (column, line) steps.
    rim = [(n - 1, j) for j in range(n)] + [(i, n - 1) for i in range(n - 2, -1, -1)] + [(0, j) for j in range(n - 2, -1, -1)] + [(i, 0) for i in range(1, n - 1)]
    even = {v: math.copysign(d, v) for d, v in ((45, -1), (34, -.68), (23, -.42), (12, -.22), (45, 1), (34, .68), (23, .42), (12, .22))}
    rings = []
    for side in (1, -1):
        base = len(points)
        for i in range(n):
            for j in range(n):
                x, y = lines[i] * SQUARE, lines[j] * SQUARE
                points.append((x, y, side * math.sqrt(1 - x * x - y * y)))
        for i in range(n - 1):
            for j in range(n - 1):
                quad = [base + i * n + j, base + (i + 1) * n + j, base + (i + 1) * n + j + 1, base + i * n + j + 1]
                faces.append(quad if side > 0 else quad[::-1])
        half = [[base + i * n + j for i, j in rim]]
        rows = [('t', .34), ('t', .68)] + [('w', w) for w in (-EDGE, -WALL, 0, WALL, EDGE)] + [('e', t) for t in (.34, .67)]
        for kind, value in rows:
            ring = []
            for i, j in rim:
                x, y = lines[i] * SQUARE, lines[j] * SQUARE
                start_down, start_around = math.acos(math.sqrt(1 - x * x - y * y)), math.atan2(y, x)
                k = round(math.degrees(start_around) / 90 + (1e-6 if abs(x) > abs(y) else 0)) if abs(abs(x) - abs(y)) > 1e-6 else None
                across = lines[j] if abs(x) >= abs(y) else lines[i]
                spread = {'t': value, 'w': 1, 'e': 1}[kind]
                around = start_around
                for _ in range(3):  # Around and down lean on each other: settle both.
                    edge = float(loop_angle(around))
                    slant = math.sqrt(1 + (float(loop_slope(around)) / math.sin(edge)) ** 2)
                    down = {'t': start_down + (edge - EDGE * slant - start_down) * value, 'w': edge + value * slant,
                            'e': edge + EDGE * slant + (math.pi / 2 - edge - EDGE * slant) * value}[kind]
                    if k is not None and abs(across) < .2:
                        turn = 1 if k % 4 in (0, 3) else -1  # Which way this side's lines count.
                        around = math.radians(90 * k) + turn * math.asin(across * SQUARE / math.sin(down))
                    elif k is not None:
                        turn = 1 if k % 4 in (0, 3) else -1
                        goal = math.radians(90 * k + turn * even[across])
                        around = start_around + (goal - start_around) * spread
                ring.append(len(points))
                points.append((math.sin(down) * math.cos(around), math.sin(down) * math.sin(around), side * math.cos(down)))
            half.append(ring)
        rings.append(half)
    equator = []
    for a, b in zip(rings[0][-1], rings[1][-1]):
        p = np.array(points[a]) + np.array(points[b])
        equator.append(len(points))
        points.append(tuple(p / np.linalg.norm(p)))
    for half, side in zip(rings, (1, -1)):
        half.append(equator)
        for upper, lower in zip(half, half[1:]):
            for c in range(len(rim)):
                d = (c + 1) % len(rim)
                quad = [upper[c], lower[c], lower[d], upper[d]]
                faces.append(quad if side > 0 else quad[::-1])
    return np.array(points), faces


def panel_uv(p, quarter, region):
    """Lay each panel flat from its own middle, so the joins fall in the channels."""
    turn = math.radians(45 + 90 * quarter)
    lean = {1: math.radians(31), 0: math.pi / 2, -1: math.radians(149)}[region]
    c = np.array([math.sin(lean) * math.cos(turn), math.sin(lean) * math.sin(turn), math.cos(lean)])
    u = np.array([-math.sin(turn), math.cos(turn), 0])
    v = np.cross(c, u)
    k = math.sqrt(2 / (1 + float(p @ c)))
    return float(p @ u) * k / TILE, float(p @ v) * k / TILE


def leather_maps():
    size, cells = 256, 28
    rng = np.random.default_rng(3)
    yy, xx = np.mgrid[0:size, 0:size] / size * cells
    first, second = np.full((size, size), 9.), np.full((size, size), 9.)
    pebble = np.zeros((size, size))
    for i in range(cells):
        for j in range(cells):
            cx, cy = i + .5 + (j % 2) * .5 + rng.uniform(-.27, .27), j + .5 + rng.uniform(-.27, .27)
            d = np.hypot((xx - cx + cells / 2) % cells - cells / 2, (yy - cy + cells / 2) % cells - cells / 2)
            near = d < first
            second = np.where(near, first, np.minimum(second, d))
            pebble = np.where(near, rng.uniform(.8, 1), pebble)
            first = np.where(near, d, first)
    dome = np.clip((second - first) * 1.7, 0, 1) ** .6 * pebble  # Tight round pebbles with creases between.
    scuff = np.clip(noise(size, 1, 3, 9) * .7 - .8, 0, 1)             # Patches rubbed smooth and pale.
    height = dome * (1 - .55 * scuff)
    tone = .70 + .24 * dome + .05 * scuff + noise(size, 1, 3, 11) * .012
    red, green, blue = tone, tone * (.985 + .03 * scuff), tone * (.96 + .07 * scuff)
    for _ in range(9):  # Short scratches from the driveway.
        x, y, a, n = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(0, math.pi), rng.integers(10, 38)
        t = np.arange(n)
        at = (y + t * math.sin(a)).astype(int) % size, (x + t * math.cos(a)).astype(int) % size
        red[at], green[at], blue[at] = 1, 1, 1
    return webp(normal_from(height, 1.35), 66), webp(np.dstack([red, green, blue]), 62, True)


start()
use(None)
points, faces = mesh()
gap = seam_distance(points)
radius = -(field(points) - np.linalg.norm(points, axis=-1))
rng = np.random.default_rng(2)
tones = []
for p, d in zip(points, gap):
    grime = .90 + .07 * math.sin(p[0] * 2.3 + 1) * math.cos(p[1] * 2.9) + .05 * p[1]
    shade = .055 if d < EDGE - .004 else .74 if d < EDGE + .004 else 1
    tones.append((grime * shade, grime * shade * (1.0 if shade > .1 else 2.2), grime * shade * (1.0 if shade > .1 else 5)))
ball = make('Ball', [tuple(p * r) for p, r in zip(points, radius)], faces, tones, recalc=False)
# Our axes keep +Z as a pole, so the crossing faces the viewer; the loader turns the ball a little.
data = ball.data
data.shade_smooth()
data.normals_split_custom_set_from_vertices([Vector(blender(*n)) for n in gradient(field, points * radius[:, None], .002)])
ball['exact'] = True
uv = data.uv_layers.new(name='UVMap')
for polygon, face in zip(data.polygons, faces):
    c = points[list(face)].mean(0)
    c /= np.linalg.norm(c)
    around = math.atan2(c[1], c[0])
    loop = math.cos(float(loop_angle(around)))
    region = 1 if c[2] > loop else -1 if c[2] < -loop else 0
    quarter = int(math.floor(math.degrees(around) / 90)) % 4
    for index in polygon.loop_indices:
        uv.data[index].uv = panel_uv(points[data.loops[index].vertex_index], quarter, region)

# The valve: a rubber plug with a needle hole, flush in the middle of one panel.
valve = lathe('Ball', (0, 0, 0), [(.034, .990), (.031, 1.0025), (.012, 1.0020), (.010, .992)], 13, 'z', tones=[.05, .12, .10, .01])
aim = Vector((1, 1, .0)).normalized()
move(valve, Vector((0, 0, 1)).rotation_difference(aim).to_matrix().to_4x4())

normal, colour = leather_maps()
spec = dict(name='Pebbled leather', color=(.47, .150, .044), rough=.66, color_map='leather', normal_map=('pebble', .85, 1))
write('public/models/basketball/basketball.glb', {'Ball': spec}, {'pebble': normal, 'leather': colour}, 3000, 70, grid=2 ** -11)
