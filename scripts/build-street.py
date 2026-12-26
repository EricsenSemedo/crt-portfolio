"""Build the street outside the door: drive, lawns, road, three lit houses, trees, a pole and its wires.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-street.py

Writes public/models/street/street.glb, in scene units; load it at (0, 0, 0). A small copy at 1.05 units to the
metre. References, sizes and node names: docs/room-references/street.md. Trees are cards cut from the site's
own tree picture, layered round modelled trunks. Backs of houses are left out: nobody can walk there.
"""
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from background_model_kit import *

OUTPUT = ROOT / 'public/models/street/street.glb'
STREET, GROUND, FAR, BANK = 1.05, -1.16, -20.3, .95
random.seed(4)
rng = np.random.default_rng(4)


def far_ground(z):
    t = min(max((FAR - z) / 7, 0), 1)
    return -1.05 + BANK * t * t * (3 - 2 * t)


def vary(color, amount=.1):
    k = 1 + random.uniform(-amount, amount)
    return tuple(c * k for c in color)


def tinted(color, k):
    return tuple(c * k for c in color)


# ---------------------------------------------------------------- pictures
def siding():
    """Eight lapped boards: a shadow under each lap, a little weathering along the grain."""
    n = 256
    v, u = np.mgrid[0:n, 0:n] / n
    lap = (v * 8) % 1  # 0 at the top of a board.
    grain = noise(n, 2, 40, 3, (8, 1))
    value = .93 - .42 * np.exp(-lap / .07) + .02 * grain + .025 * noise(n, 1, 5, 4)
    butt = np.zeros((n, n))
    for row in range(8):
        x = rng.integers(0, n)
        butt[row * 32:(row + 1) * 32, x:x + 2] = .16
    return np.dstack([value - butt] * 3), relief(lap * 1.0 + .02 * grain, 1.1)


def shingles():
    n = 256
    v, u = np.mgrid[0:n, 0:n] / n
    row = np.floor(v * 10).astype(int)
    down = (v * 10) % 1
    slot = (u * 8 + .5 * (row % 2) + .13 * (row % 3)) % 8
    tone = rng.uniform(-.10, .10, (10, 8))[row, np.floor(slot).astype(int) % 8]
    gap = np.exp(-np.minimum(slot % 1, 1 - slot % 1) / .035) * (down > .12)
    value = .66 + tone + .055 * noise(n, 30, 110, 7) - .40 * np.exp(-down / .10) - .22 * gap + .04 * noise(n, 1, 4, 8)
    return np.dstack([value, value * .985, value * .96]), relief(down * .8 - gap * .3 + .05 * noise(n, 30, 110, 7), 1.0)


def brick():
    n = 128
    v, u = np.mgrid[0:n, 0:n] / n
    row = np.floor(v * 10).astype(int)
    slot = (u * 4 + .5 * (row % 2)) % 4
    tone = rng.uniform(-.10, .10, (10, 4))[row, np.floor(slot).astype(int) % 4]
    joint = np.maximum(np.exp(-np.minimum(v * 10 % 1, 1 - v * 10 % 1) / .09), np.exp(-np.minimum(slot % 1, 1 - slot % 1) / .035))
    value = .50 + tone + .03 * noise(n, 8, 50, 9)
    color = np.dstack([value * 1.18, value * .76, value * .62])
    return color * (1 - joint[..., None]) + np.array([.60, .56, .50]) * joint[..., None]


def grass():
    """The lawn scan the site already used, regraded from leaf litter to a cut lawn."""
    scan = load_picture('leafy_grass-diff.jpg', 512)[..., :3]
    grey = scan.mean(2)
    broad = np.fft.ifft2(np.fft.fft2(grey) * np.exp(-(np.hypot(*np.meshgrid(*[np.fft.fftfreq(512) * 512] * 2)) / 4) ** 2)).real
    fine = (grey - broad) / (grey - broad).std()
    value = .50 + .105 * fine + .03 * noise(512, 2, 8, 12)
    dry = np.clip(.18 + .16 * noise(512, 2, 12, 13) + .10 * fine, 0, 1)[..., None]
    green = np.dstack([value * .84, value * .95, value * .56])
    straw = np.dstack([value * 1.06, value * .99, value * .70])
    return green * (1 - dry) + straw * dry


def asphalt():
    scan = load_picture('asphalt_02-diff.jpg', 512)[::2, ::2, :3].mean(2)
    return np.dstack([scan * 1.25, scan * 1.24, scan * 1.25])


def concrete():
    n = 256
    scan = load_picture('garage_floor-diff.jpg', 512)[::2, ::2, :3].mean(2)
    value = .74 + .035 * (scan - scan.mean()) / scan.std() + .03 * noise(n, 60, 120, 15) + .025 * noise(n, 2, 7, 16)
    return np.dstack([value, value * .985, value * .95])


def blades():
    """Two clumps of grass, side by side, on a clear ground."""
    w, h = 256, 96
    rgb, alpha = np.full((h, w, 3), (.38, .43, .25)), np.zeros((h, w))
    yy, xx = np.mgrid[0:h, 0:w]
    for clump in (64, 192):
        for _ in range(46):
            x0, lean, tall = clump + rng.normal(0, 24), rng.normal(0, 17), rng.uniform(.38, .97) * h
            t = np.clip((h - yy) / tall, 0, 1)
            middle = x0 + lean * t ** 2
            half = 2.3 * (1 - t) ** .7 + .25
            hit = (np.abs(xx - middle) < half) & (h - yy < tall) & (np.abs(xx - clump) < 62)
            tone = rng.uniform(.65, 1.15)
            tint = np.array([.42, .49, .27]) if rng.random() > .2 else np.array([.56, .52, .30])
            rgb[hit] = (tint * tone * (.62 + .5 * t[..., None]))[hit]
            alpha[hit] = 1
    return np.dstack([rgb, alpha])


def rooms():
    """Four lit windows in one picture: open curtains with a lamp, a blind, drawn sheers, and plain glow."""
    n = 128
    out = np.zeros((2 * n, 2 * n, 3))
    v, u = np.mgrid[0:n, 0:n] / n
    warm = np.array([1, .70, .40])

    def put(k, value, tint=warm):
        out[(k // 2) * n:(k // 2 + 1) * n, (k % 2) * n:(k % 2 + 1) * n] = np.clip(value, 0, 1)[..., None] * tint

    folds = .5 + .5 * np.sin(math.tau * u * 9 + 1.2 * np.sin(math.tau * u * 2))
    glow = .50 + .38 * np.exp(-((u - .62) ** 2 / .06 + (v - .45) ** 2 / .10))
    shade_ = (np.abs(u - .62) < .06 + .07 * (v - .36) / .16) & (v > .36) & (v < .52)
    stand = (np.abs(u - .62) < .012) & (v >= .52)
    table = v > .82
    value = np.where(shade_, 1.0, np.where(stand | table, .14, glow))
    side = np.maximum(np.clip((.24 + .05 * v - u) / .02, 0, 1), np.clip((u - .78 + .05 * v) / .02, 0, 1))
    put(0, value * (1 - side) + side * (.30 + .28 * folds))
    slat = (v * 16) % 1
    put(1, (.66 - .10 * v) * (.62 + .38 * np.clip(np.abs(slat - .5) * 4 - .3, 0, 1)))
    put(2, (.46 + .34 * np.exp(-((u - .4) ** 2 / .10 + (v - .5) ** 2 / .16))) * (.74 + .26 * folds) * (.35 + .65 * np.clip((np.abs(u - .5) - .008) / .03, 0, 1)))
    put(3, .86 - .22 * v)
    return out


siding_map, siding_relief = siding()
roof_map, roof_relief = shingles()
pictures = {'siding': webp(siding_map, 55), 'siding-relief': webp(siding_relief, 50), 'shingles': webp(roof_map, 48),
            'shingles-relief': webp(roof_relief, 40), 'brick': webp(brick(), 60), 'grass': webp(grass(), 15), 'asphalt': webp(asphalt(), 25),
            'concrete': webp(concrete(), 45), 'blades': webp(blades(), 60), 'rooms': webp(rooms(), 65),
            'trees': (SOURCES / 'street-trees.webp').read_bytes()}

# ---------------------------------------------------------------- meshes
parts = {}
for name, mat, tile, smooth, ao in (
        ('Driveway', material('Drive concrete', (.70, .685, .655), .9, map='concrete'), 2.6, 40, 1),
        ('Road', material('Asphalt', (.80, .80, .82), .9, map='asphalt'), 3.4, 40, 1),
        ('Grass', material('Lawn', (.80, .86, .74), 1, map='grass'), 2.8, 60, .7),
        ('Tufts', material('Grass blades', (.80, .86, .74), 1, map='blades', cutout=True, double=True), 1, 40, 0),
        ('Kerb', material('Kerb concrete', (.86, .85, .82), .9, map='concrete'), 2.0, 50, 1),
        ('Pavement', material('Pavement', (.88, .86, .82), .9, map='concrete'), 2.2, 40, 1),
        ('Walls', material('Lapped siding', (1, 1, 1), .8, map='siding', normal='siding-relief', normal_scale=.8), 1.75, 30, 1),
        ('Chimneys', material('Brick', (1, 1, 1), .9, map='brick'), .95, 30, 1),
        ('Roofs', material('Asphalt shingles', (1, 1, 1), .92, map='shingles', normal='shingles-relief', normal_scale=.8), 2.3, 30, .7),
        ('Trim', material('House paint', (1, 1, 1), .6), 1, 40, 1),
        ('Windows', material('Dark window glass', (.035, .042, .052), .1), 1, 30, None),
        ('LitWindows', material('Lit window', (.05, .04, .03), .4, emissive=(1, 1, 1), emissive_map='rooms', strength=1.5), 1, 30, None),
        ('Doors', material('Front doors', (1, 1, 1), .45), 1, 40, 1),
        ('Garages', material('Garage doors', (1, 1, 1), .6), 1, 40, 1),
        ('Trunks', material('Bark', (1, 1, 1), .95), 1, 60, .8),
        ('Trees', material('Leaves', (1, 1, 1), 1, map='trees', emissive=(.1, .1, .1), emissive_map='trees', cutout=True, double=True), 1, 40, 0),
        ('Pole', material('Weathered pole', (1, 1, 1), .85), 1, 50, .6),
        ('Wires', material('Wires', (.012, .012, .013), .7), 1, 80, None)):
    parts[name] = Part(name, mat, tile, smooth, ao, 24)
P = parts.get

# ---------------------------------------------------------------- ground
DRIVE = 4.55
wander = lambda x, z: 1 + .13 * math.sin(x * .9 + z * .7) * math.sin(z * .53 - x * .31) + .08 * math.sin(x * 2.7 + 1.3) * math.sin(z * 2.1)

# The drive: poured bays with rolled edges, so the joints between them are grooves. The last one flares to the road.
bays = [-3.62, -6.15, -8.75, -11.35, -13.98]
flare = lambda z: 1.1 * min(max((-12.4 - z) / 1.6, 0), 1) ** 1.6
fall = lambda z: -.05 * min(max((-12.4 - z) / 1.6, 0), 1)
for k, (z0, z1) in enumerate(zip(bays, bays[1:])):
    for s in (-1, 1):
        tone = random.uniform(.90, 1.06)
        zs = [z0 - .012, z0 - .05, (z0 + z1) / 2, z1 + .05, z1 + .012] if k < 3 else [z0 - .012, z0 - .05, -12.4, -12.9, -13.4, z1]
        us = [0, .012, .35, .6, .9, 1]

        def at(u, z):
            x = u * (DRIVE + .18 + flare(z)) + (.012 if u == 0 else 0)
            low = u == 0 or z == zs[0] or (z == zs[-1] and k < 3)
            return s * x, GROUND + fall(z) - (.02 if low else 0), z

        def stain(p):
            t = tone * wander(p.x, p.z * 1.7) * (.72 if abs(p.x) > DRIVE - .2 else 1)
            return t, t * .99, t * .97

        sheet(P('Driveway'), us, zs, at, color=stain, uv=lambda u, v, p: (p.x / 2.6, p.z / 2.6), flip=s < 0)
sheet(P('Driveway'), [-DRIVE, DRIVE], [-3.55, -13.9], lambda u, v: (u, GROUND - .022 + fall(v), v), color=lambda p: (.16, .15, .13), uv=lambda u, v, p: (u / 2.6, v / 2.6))
sheet(P('Driveway'), [-DRIVE - 1.3, DRIVE + 1.3], [-12.6, -14.02], lambda u, v: (u, GROUND - .08, v), color=lambda p: (.16, .15, .13), uv=lambda u, v, p: (u / 2.6, v / 2.6))

# Near lawns: a soft bank over an earth edge that the drive has worn back unevenly.
SOIL = (.42, .33, .27)


def lawn_tint(p, k=1.0):
    t = k * wander(p.x * .8, p.z * .8)
    return t, t * (1.02 - .03 * math.sin(p.x * .7)), t * .97


edge_line = {-1: [], 1: []}
for s in (-1, 1):
    zs = [-3.62 - .5 * i for i in range(20)] + [-13.4, -13.82]
    rows = []
    for z in zs:
        edge = DRIVE + flare(z) + .05 + .045 * math.sin(z * 3.1 + s) + .035 * math.sin(z * 7.3) + random.uniform(-.02, .03)
        edge_line[s].append((s * (edge + .05), z))
        lift = .02 * math.sin(z * 1.9 + s)
        rows.append([(s * edge, GROUND - .03 + fall(z), z), (s * (edge + .03), GROUND + .07 + lift + fall(z), z), (s * (edge + .13), GROUND + .135 + lift, z),
                     (s * (edge + .6), GROUND + .16, z), (s * (edge + 2.2), GROUND + .18 + .02 * math.sin(z), z), (s * (edge + 6), GROUND + .22, z), (s * 30, GROUND + .3, z)])
    points = [Vector(p) for row in rows for p in row]
    n = 7
    faces = [(i * n + k, i * n + k + 1, i * n + k + 8, i * n + k + 7) for i in range(len(rows) - 1) for k in range(n - 1)]
    if s < 0:
        faces = [f[::-1] for f in faces]
    colors = [SOIL if i % n == 0 else tinted(SOIL, 1.5) if i % n == 1 else lawn_tint(p, .86 if i % n == 2 else 1) for i, p in enumerate(points)]
    P('Grass').add(points, faces, color=colors, uvs=[(p.x / 2.8, p.z / 2.8) for p in points])
    # Kerb stones with a rounded face, laid with narrow gaps; the last one drops to the drive.
    x = DRIVE + 1.2
    while x < 29:
        w, drop = 1.9, .10 if x < DRIVE + 1.3 else 0
        tone = random.uniform(.84, 1.05)
        rings = []
        for q, d in ((x, drop), (x + w - .02, 0)):
            top = GROUND + .12 - d
            rings.append([(s * q, GROUND - .1, -14.07), (s * q, top - .05, -14.055), (s * q, top - .012, -14.035), (s * q, top, -13.99), (s * q, top, -13.83), (s * q, GROUND - .1, -13.83)])
        skin(P('Kerb'), rings, color=(tone, tone * .99, tone * .96), along=True)
        x += w

# Road with a camber, dark along both channels where water runs, and one patched trench.
line = [(-14.0, -.075, .70), (-14.35, -.07, .72), (-14.9, -.05, .95), (-16.5, -.01, 1.05), (-18.1, -.05, .95), (-18.65, -.07, .72), (-18.95, -.075, .70)]
xs = [-32, -20, -12, -7, -3, 1, 5, 9, 14, 21, 32]
sheet(P('Road'), xs, list(range(len(line))), lambda u, v: (u, GROUND + line[v][1], line[v][0]),
      color=lambda p: tinted((1, 1, 1), wander(p.x * .5, p.z) * next(k for z, _, k in line if abs(z - p.z) < 1e-4)), uv=lambda u, v, p: (p.z / 3.4, p.x / 3.4))
P('Road').add([(2.2, GROUND - .040, -14.7), (3.1, GROUND - .038, -14.65), (3.35, GROUND + .002, -16.5), (3.2, GROUND - .036, -18.3), (2.35, GROUND - .037, -18.35), (2.3, GROUND + .003, -16.5)],
              [(0, 1, 2, 5), (5, 2, 3, 4)], color=(.55, .55, .57))

# Far kerb, pavement flags, and lawns that climb to the houses.
sheet(P('Pavement'), [-31, 31], [-18.98, FAR - .1], lambda u, v: (u, GROUND + .06, v), color=lambda p: (.12, .115, .10), uv=lambda u, v, p: (u / 2.2, v / 2.2))
x = -30.0
while x < 30:
    tone = random.uniform(.84, 1.05)
    rings = [[(q, GROUND - .1, -18.93), (q, GROUND + .07, -18.945), (q, GROUND + .108, -18.965), (q, GROUND + .12, -19.01), (q, GROUND + .12, -19.17), (q, GROUND - .1, -19.17)] for q in (x, x + 3)]
    skin(P('Kerb'), rings, color=(tone, tone * .99, tone * .96), along=True, caps=False)
    for q in (x, x + 1.5):
        tone = random.uniform(.82, 1.06)
        sheet(P('Pavement'), [q + .012, q + 1.488], [0, 1], lambda u, v: (u, GROUND + .10 + .012 * v, -19.17 - 1.14 * v), color=lambda p: (tone, tone * .99, tone * .97),
              uv=lambda u, v, p: (p.x / 2.2, p.z / 2.2))
    x += 3
zs = [FAR + .02, FAR - .12, -21.2, -22.4, -23.6, -24.8, -26, -27.3, -31, -38, -60]
xs = [-60, -34, -24, -20, -17, -14, -11, -8, -5, -2, 1, 4, 7, 10, 13, 16, 20, 26, 36, 60]
sheet(P('Grass'), xs, zs, lambda u, v: (u, far_ground(v) + (.05 if v < FAR - .1 else -.03), v), color=lambda p: lawn_tint(p, .8 if p.z > FAR - .05 else 1),
      uv=lambda u, v, p: (p.x / 2.8, p.z / 2.8))


def tuft(x, y, z, size, turn):
    wide = size * 1.35
    side = Vector((math.cos(turn), 0, math.sin(turn))) * wide / 2
    foot, k, pick = Vector((x, y - size * .06, z)), random.uniform(.75, 1.1), random.random() < .5
    u0, u1 = (.015, .485) if pick else (.515, .985)
    if random.random() < .5:
        u0, u1 = u1, u0
    top = Vector((0, size, 0))
    # Shaded as part of the lawn, so blades do not turn into dark signs at dusk.
    P('Tufts').add([foot - side, foot + side, foot + side + top, foot - side + top], [(0, 1, 2, 3)], uvs=[(u0, .01), (u1, .01), (u1, .99), (u0, .99)],
                   color=[tinted((1, 1, 1), k * .7)] * 2 + [(k, k, k)] * 2, normals=[(0, .92, .39)] * 4)


for s in (-1, 1):
    for (x0, z0), (x1, z1) in zip(edge_line[s], edge_line[s][1:]):
        for t in (.1, .43, .76):
            tuft(x0 + (x1 - x0) * t + s * random.uniform(-.01, .07), GROUND + .06 + fall(z0), z0 + (z1 - z0) * t, random.uniform(.12, .24), math.pi / 2 + s * random.uniform(-.5, .9))
    for k in range(14):
        tuft(s * (DRIVE + 1.4 + k * .62 + random.uniform(-.2, .2)), GROUND + .14, -13.78, random.uniform(.12, .2), random.uniform(-.4, .4))
for k in range(34):
    x = -15 + k * .95 + random.uniform(-.3, .3)
    tuft(x, far_ground(FAR) - .03, FAR - .03, random.uniform(.14, .24), random.uniform(-.3, .3))

# ---------------------------------------------------------------- houses
WHITE, GLASS_TILES = (.62, .60, .55), {0: (0, .5), 1: (.5, .5), 2: (0, 0), 3: (.5, 0)}


class House:
    """Real metres in, street units out. x is the middle of the front wall, z its face, y 0 the ground there."""

    def __init__(self, x, z, wall, roof, trim=WHITE):
        self.x, self.z, self.y, self.wall, self.roof, self.trim = x, z, far_ground(z) - .02, wall, roof, trim

    def at(self, x, y, z):
        return Vector((self.x + x * STREET, self.y + y * STREET, self.z + z * STREET))

    def box(self, name, size, centre, color=None, **options):
        box(P(name), [s * STREET for s in size], self.at(*centre), color=color or self.trim, **{'skip': '-z', **options})

    def face(self, name, points, color, uvs=None, flip=False):
        points = [self.at(*p) for p in points]
        P(name).add(points, [tuple(range(len(points)))[::-1 if flip else 1]], color=color, uvs=uvs)

    def front(self, x0, x1, y0, y1, z=0, color=None):
        tile = 1.75 / STREET
        rows = sorted({y0, min(y0 + .5, y1), max(y1 - .55, y0), y1})
        color = color or self.wall
        sheet(P('Walls'), 3, rows, lambda u, v: self.at(x0 + (x1 - x0) * u, v, z), uv=lambda u, v, p: ((x0 + (x1 - x0) * u) / tile, v / tile),
              color=lambda p: tinted(color, .80 if p.y < self.y + (y0 + .1) * STREET and y0 < .5 else 1))

    def side(self, x, z0, z1, y0, y1, way, color=None):
        tile = 1.75 / STREET
        sheet(P('Walls'), [z0, z1], [y0, (y0 + y1) / 2, y1], lambda u, v: self.at(x, v, u), uv=lambda u, v, p: (u / tile, v / tile),
              color=lambda p: color or self.wall, flip=way > 0 if z1 > z0 else way < 0)

    def gable(self, points, color=None, flip=False, name='Walls'):
        tile = 1.75 / STREET
        along = 0 if abs(points[0][0] - points[-1][0]) > .01 else 2
        self.face(name, points, color or self.wall, uvs=[(p[along] / tile, p[1] / tile) for p in points], flip=flip)

    def slope(self, low, high, a, b_, along, thick=.16, edge=True):
        """One roof plane from its eave to its ridge. low and high: (across, y); a and b_: ends along the ridge."""
        place = lambda q, c: (q, c[1], c[0]) if along == 'x' else (c[0], c[1], q)
        length, tile = math.dist(low, high), 2.3 / STREET
        ends = (a, b_)
        points = [self.at(*place(q, (low[0] + (high[0] - low[0]) * t, low[1] + (high[1] - low[1]) * t))) for t in (0, .5, 1) for q in ends]
        uvs = [(q / tile, t * length / tile) for t in (0, .5, 1) for q in ends]
        up = polygon_normal([points[i] for i in (0, 1, 5, 4)]).y > 0
        faces = [(0, 1, 3, 2), (2, 3, 5, 4)]
        P('Roofs').add(points, faces if up else [f[::-1] for f in faces], uvs=uvs, color=[tinted(self.roof, .92)] * 2 + [self.roof] * 2 + [tinted(self.roof, 1.08)] * 2)
        if not edge:
            return
        # The boards seen from below, and barge boards on the ends.
        under = [self.at(*place(q, (c[0], c[1] - .03))) for q, c in ((a, low), (b_, low), (b_, high), (a, high))]
        P('Trim').add(under, [(0, 1, 2, 3) if polygon_normal(under).y < 0 else (3, 2, 1, 0)], color=tinted(self.trim, .5))
        for q, s in ((a, -1), (b_, 1)):
            quad = [place(q, low), place(q, high), place(q, (high[0], high[1] - thick)), place(q, (low[0], low[1] - thick))]
            points = [self.at(*p) for p in quad]
            way = self.at(*place(q + s, low)) - self.at(*place(q, low))
            P('Trim').add(points, [(0, 1, 2, 3) if polygon_normal(points).dot(way) > 0 else (3, 2, 1, 0)], color=self.trim)

    def eave(self, x0, x1, y, z, deep=.4, pipes=()):
        """Soffit, fascia and a half-round gutter along a front eave, with downpipes at the given x."""
        self.face('Trim', [(x0, y - .16, z - deep), (x1, y - .16, z - deep), (x1, y - .16, z), (x0, y - .16, z)], tinted(self.trim, .8))
        self.face('Trim', [(x0, y - .16, z), (x1, y - .16, z), (x1, y + .01, z), (x0, y + .01, z)], self.trim)
        ring = lambda x: [self.at(x, y - .01, z), self.at(x, y - .09, z + .02), self.at(x, y - .12, z + .065), self.at(x, y - .09, z + .11), self.at(x, y - .01, z + .13), self.at(x, y - .035, z + .065)]
        skin(P('Trim'), [ring(x0 - .02), ring(x1 + .02)], color=tinted(self.trim, 1.08))
        for x in pipes:
            path = [self.at(x, y - .1, z + .06), self.at(x, y - .24, z + .04), self.at(x, y - .5, z - deep + .07), self.at(x, .18, z - deep + .07), self.at(x, .08, z - deep + .22)]
            tube(P('Trim'), path, .042 * STREET, 5, caps=False, color=tinted(self.trim, 1.02))

    def window(self, x, y, w=1.0, h=1.3, lit=None, z=0, bars=(1, 1), shutters=None):
        """Casing with a sill and a head, glass set back in it, a meeting rail and glazing bars."""
        c, t = .10, self.trim
        for s in (-1, 1):
            self.box('Trim', (c, h, .09), (x + s * (w + c) / 2, y, z + .045), t, skip='-z -y +y')
        self.box('Trim', (w + 2 * c + .06, c + .03, .12), (x, y + h / 2 + c / 2, z + .06), t)
        self.box('Trim', (w + 2 * c + .14, .07, .17), (x, y - h / 2 - .035, z + .085), t)
        name = 'Windows' if lit is None else 'LitWindows'
        u, v = GLASS_TILES[lit or 0]
        uvs = [(u + .5 * a + (.006 if a == 0 else -.006), v + .5 * b_ + (.006 if b_ == 0 else -.006)) for a, b_ in ((0, 0), (1, 0), (1, 1), (0, 1))]
        self.face(name, [(x - w / 2, y - h / 2, z + .012), (x + w / 2, y - h / 2, z + .012), (x + w / 2, y + h / 2, z + .012), (x - w / 2, y + h / 2, z + .012)], (1, 1, 1), uvs)
        self.box('Trim', (w, .055, .04), (x, y, z + .035), t, skip='-z -x +x')
        for k in range(bars[0]):
            self.box('Trim', (.035, h, .025), (x + w * ((k + 1) / (bars[0] + 1) - .5), y, z + .027), t, skip='-z -y +y')
        if shutters:
            for s in (-1, 1):
                self.box('Doors', (w * .38, h + .08, .05), (x + s * (w / 2 + c + w * .19 + .02), y, z + .03), shutters, skip='-z -y')

    def door(self, x, color, z=0, y=.18, lit=True, head=2.48):
        """head: height of the crown over the sill. A low one leaves out the pane above the door."""
        t = self.trim
        for s in (-1, 1):
            self.box('Trim', (.13, head - .06, .10), (x + s * .555, y + head / 2 - .03, z + .05), t, skip='-z -y')
        self.box('Trim', (1.36, .16, .14), (x, y + head, z + .07), t)
        self.box('Trim', (.98, .06, .06), (x, y + 2.09, z + .04), t, skip='-z -x +x')
        if head > 2.3:
            self.face('LitWindows' if lit else 'Windows', [(x - .49, y + 2.12, z + .015), (x + .49, y + 2.12, z + .015), (x + .49, y + 2.4, z + .015), (x - .49, y + 2.4, z + .015)],
                      (1, 1, 1), [(.52, .06), (.98, .06), (.98, .4), (.52, .4)])
        self.box('Doors', (.98, 2.06, .03), (x, y + 1.03, z + .02), color, skip='-z -y +y -x +x')
        for a, b_, w, h in ((-.22, 1.55, .30, .72), (.22, 1.55, .30, .72), (-.22, .55, .30, .66), (.22, .55, .30, .66)):
            self.box('Doors', (w, h, .02), (x + a, y + b_, z + .045), tinted(color, 1.25))
        self.box('Doors', (.05, .05, .05), (x + .40, y + 1.02, z + .06), (.5, .4, .2))

    def lantern(self, x, y, z=0):
        self.box('Pole', (.16, .04, .16), (x, y + .17, z + .10), (.02, .02, .02), skip='')
        self.box('LitWindows', (.11, .26, .11), (x, y + .02, z + .10), (1, 1, 1), uvs=[(.75, .4)] * 8)

    def post(self, x, z, y0, y1, w=.15):
        self.box('Trim', (w, y1 - y0, w), (x, (y0 + y1) / 2, z), skip='-z -y +y')
        for y in (y0 + .06, y1 - .05):
            self.box('Trim', (w + .07, .11, w + .07), (x, y, z), skip='-z')

    def steps(self, x, w, z, count=2):
        for k in range(count):
            self.box('Pavement', (w + .3 * k, .18 * (count - k) / count, .32), (x, .09 * (count - k) / count, z + .16 + .30 * k), (.85, .83, .80), skip='-z -y')

    def rail(self, x0, x1, y, z, gap=.16):
        self.box('Trim', (x1 - x0, .06, .07), ((x0 + x1) / 2, y + .86, z), skip='-z -x +x')
        self.box('Trim', (x1 - x0, .05, .05), ((x0 + x1) / 2, y + .12, z), skip='-z -x +x')
        n = round((x1 - x0) / gap)
        for k in range(1, n):
            self.face('Trim', [(x0 + (x1 - x0) * k / n - .02, y + .12, z), (x0 + (x1 - x0) * k / n + .02, y + .12, z), (x0 + (x1 - x0) * k / n + .02, y + .86, z), (x0 + (x1 - x0) * k / n - .02, y + .86, z)], self.trim)

    def chimney(self, x, z, w, d, y0, y1, pots=1):
        """Brick stack with two corbelled courses, a cap stone and clay pots."""
        tone = vary((.90, .86, .84), .06)
        self.box('Chimneys', (w, y1 - y0, d), (x, (y0 + y1) / 2, z), tone, skip='-z -y +y')
        self.box('Chimneys', (w + .12, .16, d + .12), (x, y1 - .22, z), tone)
        self.box('Trim', (w + .20, .09, d + .20), (x, y1 + .045, z), (.34, .33, .31))
        for k in range(pots):
            q = x + (k - (pots - 1) / 2) * .4
            tube(P('Trim'), [self.at(q, y1 + .08, z), self.at(q, y1 + .40, z), self.at(q, y1 + .44, z)], [.12, .10, .125], 7, color=(.33, .15, .09))

    def footing(self, x0, x1, z):
        self.box('Pavement', (x1 - x0 + .05, .26, .06), ((x0 + x1) / 2, .11, z + .01), (.62, .60, .57), skip='-z -y')

    def corner(self, x, y0, y1, z=0):
        self.box('Trim', (.12, y1 - y0, .10), (x, (y0 + y1) / 2, z), skip='-z -y +y')


# 1. Left: a long, low ranch in sage, with a carport and a porch that runs from the gable to the end.
a = House(-10.6, -28.2, hexed('#aab098'), hexed('#a89c8c'))
a.front(-4, 6.6, 0, 2.72)
a.side(6.6, 0, -7.6, 0, 2.72, 1)
a.side(-4, 0, -7.6, 0, 2.72, -1)
a.gable([(6.6, 2.7, 0), (6.6, 2.7, -7.6), (6.6, 4.72, -3.8)])
a.gable([(-7.4, 2.7, 0), (-7.4, 2.7, -7.6), (-7.4, 4.72, -3.8)], flip=True)
a.slope((.55, 2.45), (-3.8, 4.78), -7.8, 7.0, 'x')
a.eave(-7.8, 2.2, 2.45, .55, .55, pipes=(-3.85,))
a.box('Roofs', (14.8, .07, .26), (-.4, 4.80, -3.8), tinted(a.roof, .8), skip='-z -y')
# Carport: posts, a beam, dark behind, with the garage door at the back.
for x in (-7.3, -5.65):
    a.post(x, .1, 0, 2.3, .13)
a.box('Trim', (3.5, .22, .12), (-5.65, 2.38, .1))
a.front(-7.4, -4, 0, 2.7, -6.6, tinted(a.wall, .5))
a.side(-7.4, -.1, -6.6, 0, 2.7, 1, tinted(a.wall, .62))
a.face('Pavement', [(-7.4, .03, .3), (-4, .03, .3), (-4, .03, -6.6), (-7.4, .03, -6.6)], (.5, .49, .47))
for k in range(4):
    a.box('Garages', (2.7, .56, .05), (-5.7, .32 + k * .58, -6.52), (.30, .29, .27))
# Front gable over the picture window.
a.front(-2.3, 2.1, 0, 2.75, .7)
a.side(2.1, .7, 0, 0, 2.75, 1)
a.side(-2.3, .7, 0, 0, 2.75, -1)
a.gable([(-2.3, 2.74, .7), (2.1, 2.74, .7), (-.1, 4.28, .7)], (.58, .56, .50))
a.slope((-2.62, 2.52), (-.1, 4.36), -2.6, 1.05, 'z')
a.slope((2.42, 2.52), (-.1, 4.36), -2.6, 1.05, 'z')
a.box('Windows', (.62, .42, .04), (-.1, 3.42, .72), (1, 1, 1))
for k in range(5):
    a.box('Trim', (.62, .03, .05), (-.1, 3.25 + k * .085, .75))
a.box('Trim', (.86, .08, .07), (-.1, 3.67, .74))
a.box('Trim', (4.6, .14, .07), (-.1, 2.74, .74))
a.window(-.1, 1.58, 2.7, 1.45, 0, .7, (3, 1))
a.window(-3.15, 1.75, 1.0, 1.0)
a.window(5.1, 1.7, 1.25, 1.05, 2, shutters=(.035, .06, .05))
a.door(3.1, (.20, .045, .03), head=2.2)
a.lantern(3.95, 2.05)
a.box('Pavement', (4.4, .18, 1.5), (4.3, .09, .75), (.80, .78, .75), skip='-z -y')
a.steps(3.1, 1.3, 1.5, 1)
for x in (2.35, 4.4, 6.4):
    a.post(x, 1.42, .18, 2.32, .12)
a.box('Trim', (4.3, .16, .12), (4.4, 2.38, 1.42))
a.slope((1.75, 2.36), (.2, 2.66), 2.15, 6.75, 'x', .1)
a.eave(2.15, 6.75, 2.36, 1.75, .35, pipes=(6.55,))
a.rail(4.46, 6.34, .18, 1.42)
a.footing(-4, 2.35, 0)
a.footing(-2.3, 2.1, .7)
a.corner(6.56, 0, 2.6)
a.corner(-3.96, 0, 2.6)
a.chimney(4.0, -4.4, 1.25, .8, 3.6, 5.7, 2)

# 2. Middle: two storeys in slate blue with a pale front gable, a porch with a railing and a tall end chimney.
c = House(2.3, -29.4, hexed('#97a1a6'), hexed('#8f9094'))
PALE = hexed('#c9c3b2')
c.front(-4.6, 4.6, 0, 5.5)
c.side(-4.6, 0, -7, 0, 5.5, -1)
c.side(4.6, 0, -7, 0, 5.5, 1)
c.gable([(-4.6, 5.5, 0), (-4.6, 5.5, -7), (-4.6, 7.9, -3.5)], flip=True)
c.gable([(4.6, 5.5, 0), (4.6, 5.5, -7), (4.6, 7.9, -3.5)])
c.slope((.42, 5.24), (-3.5, 7.95), -5.0, 5.0, 'x')
c.eave(-.35, 5.0, 5.24, .42, .42, pipes=(4.5,))
c.box('Roofs', (10, .07, .26), (0, 7.97, -3.5), tinted(c.roof, .8), skip='-z -y')
c.front(-4.1, -.5, 0, 5.6, .6, PALE)
c.side(-.5, .6, 0, 0, 5.6, 1, PALE)
c.side(-4.1, .6, 0, 0, 5.6, -1, PALE)
c.gable([(-4.1, 5.58, .6), (-.5, 5.58, .6), (-2.3, 7.7, .6)], PALE)
c.slope((-4.48, 5.24), (-2.3, 7.85), -3.4, .95, 'z')
c.slope((-.12, 5.24), (-2.3, 7.85), -3.4, .95, 'z')
c.box('Trim', (3.62, .16, .07), (-2.3, 5.5, .63))
c.box('Trim', (3.62, .13, .07), (-2.3, 2.92, .63))
c.box('Windows', (.5, .62, .04), (-2.3, 6.55, .62), (1, 1, 1))
for k in range(6):
    c.box('Trim', (.5, .03, .05), (-2.3, 6.28 + k * .105, .65))
c.window(-2.3, 4.25, 1.7, 1.4, 0, .6, (3, 1))
c.window(-2.3, 1.62, 2.1, 1.5, None, .6, (3, 1))
c.window(1.2, 4.25, 1.0, 1.4, 1, shutters=(.03, .035, .045))
c.window(3.4, 4.25, 1.0, 1.4, None, shutters=(.03, .035, .045))
c.window(3.35, 1.68, 1.7, 1.45, 2, bars=(2, 1))
c.door(1.0, (.03, .065, .085), 0, .36)
c.lantern(1.92, 2.3)
c.box('Pavement', (5.0, .36, 1.75), (2.1, .18, .875), (.60, .58, .55), skip='-z -y')
c.steps(1.0, 1.4, 1.75, 2)
for x in (-.2, 1.95, 4.5):
    c.post(x, 1.6, .36, 2.75, .15)
c.box('Trim', (4.95, .2, .16), (2.15, 2.84, 1.6))
c.slope((1.98, 2.86), (.02, 3.38), -.45, 4.85, 'x', .12)
c.eave(-.45, 4.85, 2.86, 1.98, .4, pipes=(4.62,))
c.rail(2.03, 4.42, .36, 1.6)
c.footing(-4.1, -.5, .6)
for x, z, y in ((-4.06, .6, 5.5), (-.54, .6, 5.5), (4.56, 0, 5.3), (-4.56, 0, 5.3)):
    c.corner(x, 0, y, z)
c.chimney(5.02, -3.5, .85, 1.35, 0, 9.1, 2)

# 3. Right: a Cape Cod in warm shingle red-brown, steep roof, two dormers, a small gabled porch and a side wing.
e = House(14.0, -27.6, hexed('#b39a80'), hexed('#988a7e'))
e.front(-4.2, 4.2, 0, 2.6)
e.side(-4.2, 0, -6.6, 0, 2.6, -1)
e.side(4.2, 0, -6.6, 0, 2.6, 1)
e.gable([(-4.2, 2.6, 0), (-4.2, 2.6, -6.6), (-4.2, 6.5, -3.3)], flip=True)
e.slope((.32, 2.24), (-3.3, 6.55), -4.5, 4.5, 'x')
e.eave(-4.5, 4.5, 2.24, .32, .32, pipes=(-4.05, 4.05))
e.box('Roofs', (9, .07, .26), (0, 6.57, -3.3), tinted(e.roof, .8), skip='-z -y')
for x, lit in ((-2.0, 0), (2.0, None)):
    e.front(x - .75, x + .75, 3.1, 4.86, -.8)
    for s in (-1, 1):
        e.gable([(x + s * .75, 3.1, -.8), (x + s * .75, 4.86, -2.45), (x + s * .75, 4.86, -.8)], flip=s < 0)
        e.slope((x + s * .98, 4.66), (x, 5.68), -2.9, -.55, 'z', .1)
    e.gable([(x - .75, 4.85, -.8), (x + .75, 4.85, -.8), (x, 5.6, -.8)])
    e.window(x, 4.05, .82, 1.15, lit, -.8)
for x, lit in ((-2.6, 2), (2.6, 0)):
    e.window(x, 1.5, 1.4, 1.3, lit, bars=(2, 1), shutters=(.05, .055, .035))
e.door(0, (.045, .075, .05))
e.lantern(-.95, 2.05)
e.box('Pavement', (2.5, .18, 1.35), (0, .09, .68), (.72, .70, .67), skip='-z -y')
e.steps(0, 1.3, 1.35, 1)
for s in (-1, 1):
    e.post(s * 1.02, 1.2, .18, 2.5, .13)
    e.slope((s * 1.42, 2.55), (0, 3.42), -.3, 1.45, 'z', .1)
e.box('Trim', (2.3, .16, .14), (0, 2.58, 1.2))
e.gable([(-1.1, 2.66, 1.22), (1.1, 2.66, 1.22), (0, 3.32, 1.22)], (.62, .60, .55))
e.footing(-4.2, 4.2, 0)
e.corner(4.16, 0, 2.5)
e.corner(-4.16, 0, 2.5)
e.front(-6.1, -4.2, 0, 2.3, -1.5)
e.side(-6.1, -1.5, -5.7, 0, 2.3, -1)
e.gable([(-6.1, 2.3, -1.5), (-6.1, 2.3, -5.7), (-6.1, 3.3, -3.6)], flip=True)
e.slope((-1.2, 2.16), (-3.6, 3.36), -6.25, -4.15, 'x')
e.eave(-6.25, -4.22, 2.16, -1.2, .3, pipes=(-6.0,))
for k in range(4):
    e.box('Garages', (1.45, .48, .05), (-5.12, .27 + k * .5, -1.47), (.42, .40, .36))
e.box('Trim', (1.65, .12, .09), (-5.12, 2.05, -1.46))
e.chimney(.3, -3.6, .85, .85, 5.7, 7.4, 1)

# Drives and paths up the bank, in flags.
for x, w, top in ((a.x - 5.7 * STREET, 2.9, a.z + .3), (e.x - 5.12 * STREET, 1.8, e.z - 1.55), (c.x + 1.0 * STREET, 1.1, c.z + 2.4), (a.x + 3.1 * STREET, 1.0, a.z + 1.8), (e.x, 1.0, e.z + 1.7)):
    n = max(round((FAR - top) / 1.15), 3)
    for k in range(n):
        z0, z1, tone = FAR + .03 + (top - FAR) * k / n, FAR + .03 + (top - FAR) * (k + 1) / n + .025, random.uniform(.78, 1.0)
        points = [(x + s * w / 2, far_ground(q) + .075, q) for q in (z0, z1) for s in (-1, 1)]
        P('Pavement').add(points, [(0, 1, 3, 2)], color=(tone, tone * .985, tone * .95), uvs=[(p[0] / 2.2, p[2] / 2.2) for p in points])
        for s in (-1, 1):
            if random.random() < .6:
                tuft(x + s * (w / 2 + .02), far_ground(z0) + .05, z0 + random.uniform(-.4, 0), random.uniform(.12, .2), random.uniform(-.5, .5))

# A board fence closes the gap between the first two houses, another the gap to the third.
for x0, x1, z in ((-3.3, -2.7 + .1, -32), (7.6, 8.6, -32.5)):
    x = x0
    while x < x1:
        box(P('Pole'), (.14, 1.6, .03), (x, far_ground(z) + .8, z), color=vary((.15, .115, .085), .2), skip='-z -y')
        x += .155

# ---------------------------------------------------------------- pole and wires
px, pz, top, WOOD = 7.6, -19.72, 7.6, (.115, .090, .070)
tube(P('Pole'), [(px, GROUND, pz), (px + .02, 3, pz), (px, top, pz)], [.135, .115, .09], 9, color=[tinted(WOOD, .8), WOOD, tinted(WOOD, 1.15)])
arm = pz + .11
box(P('Pole'), (2.1, .12, .09), (px, top - .5, arm), .012, edges=0, color=tinted(WOOD, 1.2))
for s in (-1, 1):
    beam(P('Pole'), (px + s * .62, top - .55, arm + .05), (px, top - 1.02, arm + .02), .02, .045, 0, color=(.16, .165, .17))
offsets = ((-.95, -.4), (0, .06), (.95, -.4))
for dx, dy in offsets:
    z = arm if dx else pz
    tube(P('Pole'), [(px + dx, top + dy - .06, z), (px + dx, top + dy + .02, z)], .016, 4, caps=False, color=(.2, .2, .2))
    tube(P('Pole'), [(px + dx, top + dy, z), (px + dx, top + dy + .035, z), (px + dx, top + dy + .04, z), (px + dx, top + dy + .11, z)], [.055, .05, .035, .03], 7, color=(.30, .33, .33))
tx = px + .30
tube(P('Pole'), [(tx, top - 1.82, pz), (tx, top - 1.80, pz), (tx, top - 1.12, pz), (tx, top - 1.08, pz), (tx, top - 1.04, pz)], [.17, .185, .185, .20, .12], 12, color=(.27, .285, .29))
for y in (top - 1.62, top - 1.25):
    box(P('Pole'), (.14, .06, .10), (px + .12, y, pz), color=(.2, .2, .2))
for dx in (-.07, .07):
    tube(P('Pole'), [(tx + dx, top - 1.07, pz), (tx + dx, top - .92, pz)], [.028, .018], 6, color=(.35, .20, .12))
tube(P('Wires'), [(tx - .07, top - .92, pz), (px + .55, top - .75, pz + .1), (px + .95, top - .32, arm)], .011, 3, caps=False)
tube(P('Wires'), [(tx + .07, top - .92, pz), (px + .1, top - .5, pz + .12), (px, top + .15, pz)], .011, 3, caps=False)


def hang(a, b_, sag, radius=.016, steps=12):
    a, b_ = Vector(a), Vector(b_)
    tube(P('Wires'), [a.lerp(b_, k / steps) - UP * (sag * 4 * k / steps * (1 - k / steps)) for k in range(steps + 1)], radius, 3, caps=False)


for (dx, dy), sag in zip(offsets, (1.15, 1.0, 1.25)):
    for far, s in ((-24, 1), (34, -1)):
        hang((px + dx, top + dy + .11, arm if dx else pz), (far + dx, top + dy + .11, pz - dx * .25 * s), sag)
hang((px, top - 1.15, pz), c.at(4.55, 5.05, .05), .5, .014, 8)
hang((px, top - 1.3, pz), e.at(-4.2, 2.45, .1), .35, .012, 8)

# ---------------------------------------------------------------- trees
CROWNS = {  # The picture's crowns, in its pixels: x0, y0 (top), x1, y1, and the x where the trunk leaves.
    'jacaranda': (4, 2, 636, 424, 350), 'slender': (640, 2, 962, 334, 795), 'broad': (4, 512, 478, 842, 225)}
WHOLE = {'shrub': (484, 510, 676, 764, 572), 'shrubWide': (682, 510, 904, 764, 797), 'broad': (4, 512, 478, 1016, 235), 'slender': (640, 2, 962, 508, 785), 'jacaranda': (4, 2, 636, 508, 340)}
BARK = (.13, .105, .085)


def card(rect, foot, height, turn=0, mirror=False, tone=1.0, bulge=None, low=.62):
    """One cut-out, standing on foot. Its normals fan out from `bulge`, so a crown shades as a round thing."""
    x0, y0, x1, y1, stem = rect
    k = height / (y1 - y0)
    flip = -1 if mirror else 1
    side = Vector((math.cos(turn), 0, math.sin(turn)))
    foot = Vector(foot)
    points, uvs, normals, colors = [], [], [], []
    for px_, py_ in ((x0, y1), (x1, y1), (x1, y0), (x0, y0)):
        p = foot + side * ((px_ - stem) * k * flip) + UP * ((y1 - py_) * k)
        points.append(p)
        uvs.append((px_ / 1024, 1 - py_ / 1018))
        out = (p - bulge).normalized() if bulge else Vector((0, .5, .6))
        normals.append((out * .8 + Vector((0, .25, .75))).normalized())
        colors.append(tinted((1, 1, 1), tone * (low if py_ == y1 else 1)))
    P('Trees').add(points, [(3, 2, 1, 0) if mirror else (0, 1, 2, 3)], uvs=uvs, normals=normals, color=colors)


def tree(x, z, height, kind, layers=7, tone=1.0):
    """A leaning trunk that forks into the crown, and crowns of several sizes at several depths."""
    rect = CROWNS[kind]
    y, share = far_ground(z) + .02, {'jacaranda': .30, 'slender': .42, 'broad': .30}[kind]
    crown = height * (1 - share)
    wide = crown * (rect[2] - rect[0]) / (rect[3] - rect[1])
    lean, r = random.uniform(-.05, .05) * height, height * .021
    fork = Vector((x + lean, y + height * share, z))
    tube(P('Trunks'), [(x, y - .1, z), (x + lean * .1, y + height * .05, z), (x + lean * .5, y + height * share * .55, z), fork], [r * 1.7, r * 1.15, r * .95, r * .85], 7, caps=False,
         color=[tinted(BARK, .7), BARK, BARK, tinted(BARK, .7)])
    for s in (-1, 1, .25):
        tip = fork + Vector((s * wide * .22, crown * random.uniform(.36, .5), random.uniform(-.06, .06) * wide))
        tube(P('Trunks'), [fork - UP * r, fork.lerp(tip, .5) + Vector((s * wide * .04, 0, 0)), tip], [r * .75, r * .45, r * .18], 5, caps=False, color=tinted(BARK, .6))
    middle = fork + UP * crown * .42
    card(rect, fork - UP * crown * .04 + Vector((0, 0, -.12 * wide)), crown, 0, random.random() < .5, .62 * tone, middle)
    for k in range(layers - 1):
        t = k / max(layers - 2, 1)
        size = crown * random.uniform(.50, .70)
        a_ = math.tau * (k * .382 + .1)
        place = fork + Vector((math.cos(a_) * wide * .20, crown * (.02 + .36 * ((k * .618) % 1)), (-.10 + .26 * t) * wide))
        card(rect, place, size, random.uniform(-.55, .55), k % 2 == 0, (.66 + .34 * t) * tone, middle, .75)


for x, z, height, kind, layers in ((-25, -42, 11.5, 'jacaranda', 5), (-19.5, -45, 13, 'slender', 5), (-14.5, -41, 10, 'broad', 7), (-8.5, -46, 13.2, 'jacaranda', 7),
                                   (-4, -42, 11, 'slender', 6), (-1.6, -48, 12, 'broad', 5), (8.4, -43, 11.8, 'broad', 7), (12, -48, 14, 'slender', 6),
                                   (17, -43, 12.4, 'jacaranda', 7), (21.5, -46, 13, 'broad', 5), (26, -42, 11.4, 'jacaranda', 5)):
    tree(x, z, height, kind, layers, .92)
tree(-3.9, -24.6, 5.8, 'slender', 8)  # The street tree between the first two houses.
# A lower belt of single cards, so no bare horizon shows between houses.
for k in range(40):
    kind = ('broad', 'slender', 'broad', 'jacaranda')[k % 4]
    z = -36.5 - (k * 7 % 5) * .9
    card(CROWNS[kind], (-39 + k * 2 + random.uniform(-.6, .6), far_ground(z) - .35, z), random.uniform(3.4, 5.4), random.uniform(-.25, .25), k % 3 == 0, random.uniform(.55, .8))
# Planting along the house fronts: three shallow layers each.
for house, xs in ((a, (-3.4, -1.7, 1.5, 5.0, 5.9)), (c, (-3.7, -2.9, -1.2, 2.9, 3.9)), (e, (-3.6, -2.5, 1.9, 2.8, 3.7))):
    for x in xs:
        front = .95 if (house is a and -2.4 < x < 2.2) or (house is c and x < -.5) else 2.0 if house is c or (house is a and x > 2.2) else .35
        size = random.uniform(.75, 1.1)
        for k in range(3):
            spot = house.at(x + random.uniform(-.25, .25), 0, front + k * .12)
            leafy = k < 2  # Two dense crowns, with a looser shrub in front.
            card(CROWNS['broad'] if leafy else WHOLE['shrubWide'], (spot.x, far_ground(spot.z) - (.06 if leafy else 0), spot.z), size * random.uniform(.8, 1.05),
                 random.uniform(-.4, .4), k == 1, .68 + .16 * k)
for x, z in ((px, pz + .1), (-3.9, -24.5), (-3.75, -24.6)):
    for k in range(4):
        tuft(x + random.uniform(-.2, .2), far_ground(z) + (.03 if z < FAR else -.0), z + .06, random.uniform(.14, .24), random.uniform(-.6, .6))
# Two mailboxes at the far kerb. No numbers.
for x in (-8.9, 11.6):
    y, z = GROUND + .1, -19.35
    box(P('Pole'), (.09, 1.05, .09), (x, y + .52, z), color=(.17, .14, .11), skip='-y')
    arch = [(-.10, 0), (.10, 0), (.10, .12), (.06, .19), (0, .21), (-.06, .19), (-.10, .12)]
    skin(P('Pole'), [[(x + u, y + 1.05 + v, z + w) for u, v in arch] for w in (.24, -.20)], color=(.10, .11, .12))

ordered = list(parts.values())
solid = [p for p in ordered if p.name not in ('Trees', 'Tufts', 'Wires', 'LitWindows')]
shade([p for p in ordered if p.name in ('Driveway', 'Road', 'Grass', 'Kerb', 'Pavement', 'Walls', 'Chimneys', 'Roofs', 'Trim', 'Doors', 'Garages', 'Trunks', 'Pole')],
      1.3, rays=28, blockers=solid)
write_glb(OUTPUT, ordered, pictures, 13000, 380)
