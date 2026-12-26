"""Build the garage: plaster between timber posts, open trusses, a raised sectional door, a worn slab.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-garage.py

Writes public/models/garage/garage.glb, in scene units; load it at (0, 0, 0). Sizes come from GARAGE_BOUNDS.
References, sizes and node names: docs/room-references/garage.md. The left wall holds nothing but its posts.
"""
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from background_model_kit import *

OUTPUT = ROOT / 'public/models/garage/garage.glb'
g = layout('src/three/assets/garageBounds.ts', 'GARAGE_BOUNDS')
FLOOR, CEIL, WIDTH, BACK, FRONT = g['floorY'], g['ceilingY'], g['halfWidth'], g['doorwayZ'], g['frontZ']
DOOR_Y, DOOR_FRONT, DOOR_W = g['raisedDoorY'], g['raisedDoorFrontZ'], g['raisedDoorHalfWidth']
HIGH = CEIL - FLOOR
CHORD, RIDGE = .14, CEIL + 1.95
EAVE = CEIL + CHORD
random.seed(11)
rng = np.random.default_rng(11)


def vary(color, amount=.1):
    k = 1 + random.uniform(-amount, amount)
    return tuple(c * k for c in color)


# ---------------------------------------------------------------- pictures
def timber():
    """Sawn softwood, u along the grain: growth rings, two knots, and fine saw marks across."""
    n = 512
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    bend = noise(n, 1, 4, 3, (3, 1)) * .006
    for x, y, r in ((.22, .3, .035), (.71, .68, .028)):
        dx, dy = (u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5
        bend += .018 * np.exp(-((dx / .09) ** 2 + (dy / .05) ** 2)) * np.sign(dy) * np.exp(-np.abs(dy) / .05)
    rings = .5 + .5 * np.sin(math.tau * (9 * (v + bend) + .7 * np.sin(math.tau * 2 * (v + bend))))
    fibre = noise(n, 6, 120, 5, (9, 1))
    value = .78 - .13 * rings ** 3 + .045 * fibre + .05 * noise(n, 1, 4, 6)
    for x, y, r in ((.22, .3, .035), (.71, .68, .028)):
        dx, dy = (u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5
        d = np.hypot(dx * .75, dy) / r
        value -= .30 * np.exp(-d ** 4) + .1 * np.exp(-((d - 1.25) / .2) ** 2)
    height = value + .03 * np.sin(math.tau * 64 * u) * (noise(n, 1, 4, 8) > .2)
    color = np.dstack([value, value ** 1.22 * .93, value ** 1.6 * .82])
    return color, relief(height, 1.6)[::2, ::2]


def plaster():
    """The scan the garage already used, evened out so that it repeats quietly, with fine trowel relief."""
    scan = load_picture('painted_plaster_wall-diff.webp', 512)[..., :3]
    grey = scan.mean(2)
    broad = np.fft.ifft2(np.fft.fft2(grey) * np.exp(-(np.hypot(*np.meshgrid(*[np.fft.fftfreq(512) * 512] * 2)) / 3) ** 2)).real
    grey = grey - broad * .7
    grey = .80 + (grey - grey.mean()) * 1.7
    height = grey * 2.2 + .035 * noise(512, 12, 70, 21) + .10 * noise(512, 2, 9, 22, (1, 2.2))
    return np.dstack([grey, grey * .975, grey * .93]), relief(height, .9)


def slab():
    """The whole floor in one picture (u across, v from the back of the room to the door): stains and wear."""
    n = 1024
    scan = load_picture('garage_floor-diff.jpg', 512)[..., :3].mean(2)
    scan = (scan - scan.mean()) / scan.std()
    scan = np.tile(scan, (2, 2))
    v, u = np.mgrid[0:n, 0:n] / n
    x, z = (u - .5) * 2 * WIDTH, BACK + v * (FRONT - BACK)
    cloud, mid, fine = noise(n, 1, 4, 31), noise(n, 4, 16, 32), noise(n, 40, 260, 33)
    value = .50 + .030 * cloud + .018 * mid + .008 * fine + .020 * scan
    warm = np.zeros_like(value)

    def spot(cx, cz, rx, rz, seed, ragged=.35):
        edge = noise(n, 6, 40, seed) * ragged * .3 + noise(n, 2, 6, seed + 1) * ragged * .35
        return np.clip(1.25 - np.hypot((x - cx) / rx, (z - cz) / rz) - edge, 0, 1)

    # Where a car stood: one old oil patch, a newer one, and drips that lead away from it.
    for cx, cz, rx, rz, depth, seed in ((.9, 3.6, .62, .45, .15, 41), (-1.7, 4.4, .34, .27, .10, 44), (2.6, 1.9, .26, .20, .09, 47)):
        s = spot(cx, cz, rx, rz, seed)
        value -= depth * np.clip(s * 1.9, 0, 1) ** 1.3
        value -= depth * .22 * np.exp(-((s - .10) / .05) ** 2)
        warm += .12 * s
    for _ in range(60):
        cx, cz = rng.normal(.9, 1.1), rng.normal(3.4, 1.4)
        r = rng.uniform(.012, .05)
        value -= .08 * np.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / r ** 2) ** 2)
    # Two faint tyre tracks from the door.
    for cx in (-1.75, 1.75):
        lane = np.exp(-((x - cx - .06 * np.sin(z * .7)) / .24) ** 4)
        value -= .045 * lane * np.clip(.6 + .35 * mid, 0, 1) * np.clip((8 - z) / 3, 0, 1)
    # Joints and walls hold dirt.
    for at in (-.2, 3.2, 6.6):
        value -= .10 * np.exp(-np.abs(z - at) / .05) * np.clip(.7 + .4 * mid, 0, 1)
    value -= .10 * np.exp(-np.abs(x) / .05) * np.clip(.7 + .4 * mid, 0, 1)
    value -= .11 * np.exp(-(WIDTH - np.abs(x)) / .16) * np.clip(.8 + .4 * cloud, 0, 1.4)
    # The threshold: paler where feet and tyres polish it, chipped to the stones at the lip, silt in front of the seal.
    worn = np.exp(-((z - BACK) / .5) ** 2)
    value += .10 * worn * np.clip(.6 + .5 * mid, 0, 1.4)
    chips = np.clip((noise(n, 24, 90, 51) - 4.2 + 4.6 * np.exp(-(z - BACK) / .13)) * 1.6, 0, 1)
    value = value * (1 - chips) + chips * (.36 + .10 * noise(n, 110, 300, 52))
    value -= .12 * np.exp(-((z - BACK - .30 + .015 * mid) / .05) ** 2)
    # Hairline cracks that start at the joints.
    for sx, sz, turn, length in ((-3.2, -.2, 1.15, 420), (2.1, 3.2, -1.2, 520), (-.9, 6.6, -1.75, 330)):
        px, pz, a = sx, sz, turn
        for _ in range(length):
            a += rng.normal(0, .16)
            a += (turn - a) * .08
            px, pz = px + math.cos(a) * .008, pz + math.sin(a) * .008
            i, j = int((pz - BACK) / (FRONT - BACK) * n), int((px / WIDTH / 2 + .5) * n)
            if 0 <= i < n - 1 and 0 <= j < n - 1:
                value[i:i + 2, j] -= .055
    value = np.clip(value, .1, .85)
    warm = np.clip(warm, 0, 1)
    return np.dstack([value * (1 + .02 * warm), value * (.985 - .01 * warm), value * (.955 - .05 * warm)])


def grit():
    """Fine float-finish grain for the slab, shared with nothing else, and tiled many times."""
    n = 256
    h = noise(n, 14, 60, 61) * .5 + noise(n, 40, 110, 62) * .5 - .5 * np.clip(noise(n, 10, 34, 63) - 2.4, 0, 1)
    return relief(h, .16)


timber_map, timber_relief = timber()
plaster_map, plaster_relief = plaster()
pictures = {'timber': webp(timber_map, 52), 'timber-relief': webp(timber_relief, 68), 'plaster': webp(plaster_map, 60),
            'plaster-relief': webp(plaster_relief[::2, ::2], 66), 'slab': webp(slab(), 45), 'slab-relief': webp(grit()[::2, ::2], 40)}

# ---------------------------------------------------------------- meshes
WOOD = dict(map='timber', normal='timber-relief', normal_scale=.8)
OLD, PINE, DARK_WOOD = (.44, .37, .30), (.92, .78, .62), (.25, .20, .165)
parts = {}
for name, mat, tile, smooth, ao, *shades in (
        ('Floor', material('Worn concrete slab', (1, .985, .96), .74, map='slab', normal='slab-relief', normal_tile=23, normal_scale=.5), 1, 50, 1),
        ('Joints', material('Dark filler and rubber', (.075, .072, .068), .9), 1, 35, .6),
        ('Walls', material('Old plaster', (.90, .84, .75), .92, map='plaster', normal='plaster-relief', normal_scale=.9), 2.6, 30, 1),
        ('Trim', material('Painted trim', (.78, .75, .68), .62, normal='timber-relief', normal_scale=.35), 1.6, 50, 1),
        ('Roof', material('Roof boards', (.86, .80, .73), .88, **WOOD), 1.7, 35, .9),
        ('Trusses', material('Truss timber', (.86, .80, .74), .84, **WOOD), 1.5, 50, .9),
        ('Door', material('Painted steel door', (.62, .605, .555), .55), 1, 30, 1),
        ('Hinges', material('Galvanised hardware', (.40, .41, .42), .42, .75), 1, 65, .8, 12),
        ('Tracks', material('Zinc door track', (.36, .37, .385), .44, .75), 1, 75, .8, 12),
        ('Bench', material('Bench timber', (.62, .56, .50), .80, **WOOD), 1.3, 50, 1),
        ('Shelf', material('Shelf timber', (.58, .52, .46), .82, **WOOD), 1.3, 50, 1),
        ('Props', material('Dull painted metal and card', (1, 1, 1), .58), 1, 50, 1),
        ('Fittings', material('Conduit and boxes', (1, 1, 1), .5, .35), 1, 65, 1, 24)):
    parts[name] = Part(name, mat, tile, smooth, ao, *shades)
P = parts.get
Z = lambda v: BACK + v * (FRONT - BACK)

# Slab: eight bays with rounded edges, so each control joint is a real groove. The lip at the door is worn low.
slab_uv = lambda u, v, p: (p.x / WIDTH / 2 + .5, 1 - (p.z - BACK) / (FRONT - BACK))
stops, gap, soft = [BACK, -.2, 3.2, 6.6, FRONT], .008, .018
for z0, z1 in zip(stops, stops[1:]):
    lip = z0 == BACK
    a, b_ = z0 + (0 if lip else gap), z1 - gap
    for x0, x1 in ((-WIDTH, -gap), (gap, WIDTH)):
        inner = [0, .06, .3, .55, .8, 1] if x0 < 0 else [0, .2, .45, .7, .94, 1]
        xs = [x0 + (x1 - x0) * t for t in inner]
        xs = sorted({round(x, 4) for x in xs + ([x1 - soft] if x0 < 0 else [x0 + soft])})
        zs = [a + (b_ - a) * t for t in (0, .12, .35, .65, .9, 1)]
        zs = sorted({round(z, 4) for z in zs + [b_ - soft] + ([a + .05, a + .11] if lip else [a + soft])})

        def at(u, v):
            y = FLOOR
            # A corner drops along both edges, so its facet is one slope and not a flat chip that catches light.
            y -= .016 * ((u == (xs[-1] if x0 < 0 else xs[0])) + (v == zs[-1] or (v == zs[0] and not lip)))
            if lip:
                y -= {zs[0]: .055 + .02 * math.sin(u * 5.3) ** 2, zs[1]: .014 + .008 * math.sin(u * 3.1)}.get(v, 0)
            return u, y, v

        sheet(P('Floor'), xs, zs, at, uv=slab_uv, flip=True)
for z in stops[1:-1]:
    sheet(P('Joints'), [-WIDTH, -2, 2, WIDTH], [z - gap - .002, z + gap + .002], lambda u, v: (u, FLOOR - .0135, v), flip=True)
sheet(P('Joints'), [-gap - .002, gap + .002], [BACK + .1, 0, 5, FRONT], lambda u, v: (u, FLOOR - .0135, v), flip=True)
# The slab's front face, down to the drive.
sheet(P('Floor'), 8, [0, 1], lambda u, v: ((u * 2 - 1) * WIDTH, FLOOR - .055 - (1 - v) * .12, BACK), uv=lambda u, v, p: (u, .985))

# Walls: plaster bays between dark posts, a sole plate under the skirting and a wall plate on top.
TRUSSES = (-1.3, 1.3, 3.9, 6.5, 9.1)


def grime(p):
    """Splash and dust low down, soot high up, and one old damp mark on the right."""
    low = math.exp(-(p.y - FLOOR) / .55)
    high = math.exp(-(CEIL - p.y) / .5)
    damp = .16 * math.exp(-((p.z - 2.9) / .7) ** 2) * min(max((p.y - 1.2) / 2.4, 0), 1) if p.x > 0 else 0
    k = 1 - .30 * low - .14 * high - damp
    return k, k * (1 - .03 * low - .05 * damp), k * (1 - .07 * low - .12 * damp)


ys = [FLOOR, FLOOR + .22, FLOOR + .75, .5, 1.8, 3.1, 3.9, CEIL + .02]
zs = [BACK, -3.3, -2.4, -1.4, -1.2, 0, 1.2, 1.4, 2.6, 3.8, 4.0, 5.2, 6.4, 6.6, 8, FRONT]
for s in (-1, 1):
    sheet(P('Walls'), zs, ys, lambda u, v: (s * WIDTH, v, u), color=grime, flip=s < 0,
          uv=lambda u, v, p: (p.z / 2.6 + (.37 if s > 0 else 0), p.y / 2.6))
    for z in TRUSSES[:4]:
        beam(P('Trusses'), (s * (WIDTH - .035), FLOOR + .19, z), (s * (WIDTH - .035), CEIL - .02, z), .2, .075, .014, caps=False,
             color=vary(OLD), shift=(random.random(), random.random()))
    beam(P('Trusses'), (s * (WIDTH - .05), CEIL + .055, BACK + .12), (s * (WIDTH - .05), CEIL + .055, FRONT), .13, .15, .012, caps=False,
         color=vary(OLD), shift=(.2 * s, .4))
    # Skirting: two boards that meet under a post, scuffed.
    for a, b_ in ((BACK + .13, 1.3), (1.306, 6.5), (6.506, FRONT)):
        box(P('Trim'), (.045, .19, b_ - a), (s * (WIDTH - .022), FLOOR + .095, (a + b_) / 2), .012, edges=2, skip='-y', color=vary((.80, .78, .74), .05), grain=2)
    # Door frame: jamb, stop bead and a rubber seal.
    box(P('Trim'), (.30, HIGH, .24), (s * (WIDTH - .15), FLOOR + HIGH / 2, BACK), .014, edges=1, skip='-y +y', grain=1)
    box(P('Trim'), (.05, HIGH - .34, .05), (s * (WIDTH - .325), FLOOR + (HIGH - .34) / 2, BACK - .06), .01, edges=1, skip='-y +y', color=(.86, .85, .82), grain=1)
    box(P('Joints'), (.02, HIGH - .36, .035), (s * (WIDTH - .36), FLOOR + (HIGH - .36) / 2, BACK - .06), skip='-y +y')
box(P('Trim'), (2 * WIDTH - .6, .34, .24), (0, CEIL - .17, BACK), .014, edges=0, skip='-x +x', grain=0)
box(P('Trim'), (2 * WIDTH - .7, .05, .05), (0, CEIL - .365, BACK - .06), .01, edges=0, skip='-x +x', color=(.86, .85, .82), grain=0)
# Gable over the door, plastered, with its rake following the roof.
rows = []
for y in (CEIL - .01, EAVE + .4, EAVE + .85, EAVE + 1.3, RIDGE + .12):
    half = max((WIDTH + .1) * (1 - max(y - EAVE - .12, 0) / (RIDGE - EAVE)), .002)
    rows.append((y, half))
sheet(P('Walls'), 8, list(range(len(rows))), lambda u, v: ((u * 2 - 1) * rows[v][1], rows[v][0], BACK + .06), color=grime, uv=lambda u, v, p: (p.x / 2.6, p.y / 2.6))

# Roof: overlapping boards on each slope, every one its own shade.
slope = math.atan2(RIDGE - EAVE, WIDTH)
run = math.hypot(WIDTH, RIDGE - EAVE) + .2
BOARDS = 13
for s in (-1, 1):
    down = Vector((s * math.cos(slope), -math.sin(slope), 0))
    out = Vector((s * math.sin(slope), math.cos(slope), 0))
    top = Vector((0, RIDGE + .10, 0))
    for k in range(BOARDS):
        wide = run / BOARDS
        a, b_ = top + down * (wide * k - .02), top + down * (wide * (k + 1)) - out * .022
        shift, tint = (random.random(), random.random()), vary(PINE, .22)
        sheet(P('Roof'), [BACK - .1, -1.3, 1.3, 3.9, 6.5, FRONT + .1], [0, 1], lambda u, v: (*(a.lerp(b_, v)).xy, u), color=lambda p: tint,
              uv=lambda u, v, p: (u / 1.7 + shift[0], v * wide / 1.7 + shift[1]), flip=s > 0)
        low = b_ + out * .022
        sheet(P('Roof'), [BACK - .1, FRONT + .1], [0, 1], lambda u, v: (*(b_.lerp(low, v)).xy, u), color=lambda p: (.12, .10, .08),
              uv=lambda u, v, p: (u / 1.7, v * .02), flip=s > 0)

# Trusses: a W of sawn timber, with pressed plates at the joints a visitor can see.
for z in TRUSSES:
    tint = vary(PINE, .08)
    nodes = {'l': (-WIDTH, EAVE), 'r': (WIDTH, EAVE), 't': (0, RIDGE - .02)}
    bars = [((-WIDTH, CEIL + CHORD / 2), (WIDTH, CEIL + CHORD / 2), .15)]
    for s in (-1, 1):
        bars += [((s * WIDTH, EAVE + .02), (0, RIDGE), .15), ((s * WIDTH / 3, EAVE - .05), (s * WIDTH / 2, (EAVE + RIDGE) / 2), .10),
                 ((s * WIDTH / 3, EAVE - .05), (0, RIDGE - .05), .10)]
    for i, (a, b_, deep) in enumerate(bars):
        thick = .09 if i in (0, 1, 4) else .075  # Webs sit a little inside the chords.
        beam(P('Trusses'), (*a, z), (*b_, z), thick, deep, .010, caps=False, color=vary(tint, .1), shift=(random.random(), random.random()))
    if z > 5:
        continue
    for x, y, w, h, a in ((-WIDTH / 3, CEIL + .11, .42, .17, 0), (WIDTH / 3, CEIL + .11, .42, .17, 0), (0, RIDGE - .13, .40, .20, 0),
                          (-WIDTH / 2, (EAVE + RIDGE) / 2 - .03, .30, .16, slope), (WIDTH / 2, (EAVE + RIDGE) / 2 - .03, .30, .16, -slope)):
        box(P('Hinges'), (w, h, .012), (x, y, z + .05), rot=Matrix.Rotation(a, 4, 'Z'), skip='-z', color=vary((.66, .66, .66)))

# ---------------------------------------------------------------- the raised door
COUNT, START = 7, BACK + .1
SPAN = (DOOR_FRONT - START) / COUNT
HINGE_X = (-2.2, 0, 2.2)  # The roller brackets are the outer hinges.


def dusty(p, k=1.0):
    # Handled near the lifting edge, dusty towards the room, a little streaked.
    k *= 1 - .10 * math.exp(-(p.z - BACK) / .5) + .03 * math.sin(p.x * 7 + p.z * 3) * math.sin(p.x * 2.3)
    return k, k * .99, k * .965


for i in range(COUNT):
    z0, z1 = START + SPAN * i + .008, START + SPAN * (i + 1) - .008
    tone = random.uniform(.93, 1.04)
    # Section skin: the edge rolls up, then a flat frame, and four pressed panels that sink in.
    xs = [-DOOR_W, -4.18, -2.32, -2.08, -.12, .12, 2.08, 2.32, 4.18, DOOR_W]
    cols = xs
    lines = [z0, z0 + .075, z1 - .075, z1]
    for a in range(len(cols) - 1):
        for b_ in range(3):
            panel = a % 2 == 1 and b_ == 1
            x0, x1, q0, q1 = cols[a], cols[a + 1], lines[b_], lines[b_ + 1]
            ring = lambda d, y: [(x0 + d, y, q0 + d), (x1 - d, y, q0 + d), (x1 - d, y, q1 - d), (x0 + d, y, q1 - d)]
            if not panel:
                quad = ring(0, DOOR_Y)
                P('Door').add(quad, [(0, 1, 2, 3)], color=[dusty(Vector(p), tone) for p in quad])
                continue
            rings = ring(0, DOOR_Y) + ring(.022, DOOR_Y + .020) + ring(.062, DOOR_Y + .020) + ring(.082, DOOR_Y + .006)
            faces = [(r + k, r + (k + 1) % 4, r + 4 + (k + 1) % 4, r + 4 + k) for r in (0, 4, 8) for k in range(4)] + [(12, 13, 14, 15)]
            P('Door').add(rings, faces, color=[dusty(Vector(p), tone * (.90 if 4 <= n < 12 else 1.0)) for n, p in enumerate(rings)])
    for z, s in ((z0, -1), (z1, 1)):  # Edges up into the gap, so sections part with a dark line.
        P('Door').add([(-DOOR_W, DOOR_Y, z), (DOOR_W, DOOR_Y, z), (DOOR_W, DOOR_Y + .09, z), (-DOOR_W, DOOR_Y + .09, z)],
                      [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], color=(.62, .61, .58))
    if i < COUNT - 1:
        P('Joints').add([(-DOOR_W, DOOR_Y + .05, z1 - .002), (DOOR_W, DOOR_Y + .05, z1 - .002), (DOOR_W, DOOR_Y + .05, z1 + .018), (-DOOR_W, DOOR_Y + .05, z1 + .018)], [(0, 1, 2, 3)])
        z = z1 + .008
        for x in HINGE_X:
            box(P('Hinges'), (.10, .012, .20), (x, DOOR_Y - .006, z), skip='+y', color=vary((.8, .8, .8)))
            tube(P('Hinges'), [(x - .052, DOOR_Y - .017, z), (x + .052, DOOR_Y - .017, z)], .016, 6, caps=False, color=(.6, .6, .6))
    for s in (-1, 1):  # Roller on its stem.
        z = z0 + .05 if i else z0 + .12
        tube(P('Tracks'), [(s * (DOOR_W - .12), DOOR_Y - .02, z), (s * 4.50, DOOR_Y - .02, z)], .014, 5, caps=False, color=(.8, .8, .8))
        box(P('Hinges'), (.12, .012, .11), (s * (DOOR_W - .09), DOOR_Y - .006, z), skip='+y', color=(.75, .75, .75))
        tube(P('Tracks'), [(s * 4.485, DOOR_Y - .02, z), (s * 4.525, DOOR_Y - .02, z)], .042, 10, color=(.55, .55, .56))
P('Door').add([(-DOOR_W, DOOR_Y + .09, START), (DOOR_W, DOOR_Y + .09, START), (DOOR_W, DOOR_Y + .09, DOOR_FRONT), (-DOOR_W, DOOR_Y + .09, DOOR_FRONT)], [(3, 2, 1, 0)], color=(.6, .6, .58))
# Rubber seal and lifting handle on the edge by the opening.
tube(P('Joints'), [(-DOOR_W, DOOR_Y + .035, START - .012), (DOOR_W, DOOR_Y + .035, START - .012)], .032, 8)
box(P('Hinges'), (.34, .012, .10), (0, DOOR_Y - .006, START + .055), .004, skip='+y', color=(.7, .7, .7))
tube(P('Hinges'), [(-.11, DOOR_Y - .005, START + .055), (-.10, DOOR_Y - .045, START + .055), (.10, DOOR_Y - .045, START + .055), (.11, DOOR_Y - .005, START + .055)], .013, 6)

# Tracks: a rolled C section that opens towards the door, up the jamb and back under the trusses.
TRACK, BEND = 4.505, .45
line = [(FLOOR + .06, BACK + .19), (1.2, BACK + .19), (DOOR_Y - .47, BACK + .19)]
line += [(DOOR_Y - .47 + BEND * math.sin(a), BACK + .19 + BEND - BEND * math.cos(a)) for a in (math.pi / 2 * k / 6 for k in range(1, 7))]
line += [(DOOR_Y - .02, -1.2), (DOOR_Y - .02, DOOR_FRONT + .32)]
for s in (-1, 1):
    rings = []
    for i, (y, z) in enumerate(line):
        ahead, behind = line[min(i + 1, len(line) - 1)], line[max(i - 1, 0)]
        way = Vector((0, ahead[0] - behind[0], ahead[1] - behind[1])).normalized()
        over = Vector((0, way.z, -way.y))  # Away from the room on the jamb, up overhead.
        profile = [(0, -.052), (.06, -.052), (.06, .052), (0, .052), (0, .036), (.046, .044), (.046, -.044), (0, -.036)]
        rings.append([Vector((s * (TRACK + a), y, z)) + over * b_ for a, b_ in profile])
    skin(P('Tracks'), rings, color=[vary((.9, .9, .9), .04) for _ in rings])
    for y in (-.6, .9, 2.4):  # Jamb brackets.
        box(P('Tracks'), (.09, .10, .06), (s * (TRACK + .06), y, BACK + .15), color=(.7, .7, .7))
    for z in (-1.3, 1.24):  # Slotted hangers from the trusses.
        box(P('Tracks'), (.012, .50, .055), (s * (TRACK + .07), DOOR_Y + .20, z), color=(.75, .75, .75))
        box(P('Tracks'), (.055, .50, .012), (s * (TRACK + .045), DOOR_Y + .20, z - .03), color=(.75, .75, .75))
    # Extension spring over the track, with its pulley and cable. It is slack: the door is up.
    x, y, rings, turns = s * (TRACK + .035), DOOR_Y + .15, [], 22
    for k in range(turns * 2 + 1):
        z, r = 1.16 - k * .031, .050 if k % 2 else .034
        rings.append([(x + r * math.cos(math.tau * i / 6), y + r * math.sin(math.tau * i / 6), z) for i in range(6)])
    skin(P('Tracks'), rings, round_=True, color=[(.62, .60, .58) if k % 2 else (.16, .16, .16) for k in range(len(rings))])
    tube(P('Tracks'), [(x, y, 1.16), (x, y, 1.25)], .012, 5, caps=False)
    end = 1.16 - turns * .062
    tube(P('Tracks'), [(x - .014, y, end - .09), (x + .014, y, end - .09)], .058, 10, color=(.6, .6, .6))
    tube(P('Tracks'), [(x, y, end), (x, y, end - .09)], .012, 5, caps=False)
    for dy in (-.05, .05):
        tube(P('Tracks'), [(x, y + dy, end - .09), (x, y + dy * .6, BACK + .34)], .006, 3, caps=False, color=(.5, .5, .5))
    tube(P('Tracks'), [(x - .014, y, BACK + .30), (x + .014, y, BACK + .30)], .055, 10, color=(.6, .6, .6))

# ---------------------------------------------------------------- right wall: a dark bench, a shelf, few things
bx, bz, deep, wide, top = WIDTH, -2.15, 1.05, 2.1, FLOOR + 2.1
for k in range(4):  # Four planks with worn, uneven ends.
    w = deep / 4
    box(P('Bench'), (w - .008, .11, wide + random.uniform(-.03, .03)), (bx - deep + w * (k + .5), top - .055 + random.uniform(-.004, .004), bz), .012, edges=2,
        color=vary(DARK_WOOD, .16), grain=2, shift=(random.random(), random.random()))
for z in (bz - wide / 2 + .12, bz + wide / 2 - .12):
    for x in (bx - .1, bx - deep + .1):
        box(P('Bench'), (.13, 1.99, .13), (x, FLOOR + .995, z), .012, edges=1, skip='-y +y', color=vary(DARK_WOOD), grain=1, shift=(random.random(), 0))
    box(P('Bench'), (deep - .12, .16, .06), (bx - deep / 2, top - .20, z), .01, edges=0, color=vary(DARK_WOOD), grain=0)
    box(P('Bench'), (deep - .2, .12, .06), (bx - deep / 2, FLOOR + .46, z), .01, edges=0, color=vary(DARK_WOOD), grain=0)
box(P('Bench'), (.05, .16, wide - .3), (bx - deep + .09, top - .20, bz), .01, edges=2, color=vary(DARK_WOOD), grain=2)
for k in range(3):
    w = (deep - .16) / 3
    box(P('Bench'), (w - .012, .05, wide - .14), (bx - deep + .10 + w * (k + .5), FLOOR + .55, bz), .008, edges=2, color=vary(DARK_WOOD, .15), grain=2, shift=(random.random(), random.random()))
box(P('Shelf'), (.52, .06, wide), (bx - .27, 2.35, bz), .012, color=vary(DARK_WOOD), grain=2)
for z in (bz - .7, bz + .7):
    box(P('Shelf'), (.44, .05, .05), (bx - .24, 2.295, z), .008, edges=0, color=(.16, .13, .11), grain=0)
    box(P('Shelf'), (.04, .42, .05), (bx - .02, 2.12, z), .008, edges=1, color=(.16, .13, .11), grain=1)
    beam(P('Shelf'), (bx - .04, 1.95, z), (bx - .40, 2.28, z), .035, .04, 0, color=(.16, .13, .11))
# Toolbox: a folded steel body, a ridged lid, two catches and a tube handle. Faded green, not a feature.
tx, ty, tz, GREEN = bx - .52, top, bz + .42, (.050, .072, .058)
box(P('Props'), (.40, .20, .84), (tx, ty + .10, tz), .014, color=GREEN, skip='-y')
section = [(-.205, .20), (.205, .20), (.205, .235), (.10, .30), (-.10, .30), (-.205, .235)]
skin(P('Props'), [[(tx + a, ty + b_, tz + z) for a, b_ in section] for z in (-.425, .425)], color=vary(GREEN, .05))
for z in (-.24, .24):
    box(P('Props'), (.018, .085, .07), (tx - .208, ty + .205, tz + z), .004, color=(.22, .22, .21))
tube(P('Props'), [(tx, ty + .29, tz - .17), (tx, ty + .37, tz - .15), (tx, ty + .37, tz + .15), (tx, ty + .29, tz + .17)], .018, 6, color=(.03, .03, .03))
# A taped carton on the low shelf, and two tins above with drips down the side.
box(P('Props'), (.52, .36, .74), (bx - .52, FLOOR + .755, bz - .38), .008, color=(.155, .105, .062), skip='-y')
box(P('Props'), (.525, .006, .07), (bx - .52, FLOOR + .937, bz - .38), color=(.24, .19, .12))
box(P('Props'), (.005, .10, .07), (bx - .7825, FLOOR + .885, bz - .38), color=(.24, .19, .12))
for z, h, r, tint, drip in ((.30, .34, .155, (.115, .118, .12), (.10, .13, .15)), (.66, .27, .135, (.095, .092, .088), (.22, .19, .14))):
    x, y, z = bx - .29, 2.38, bz + z
    ring = lambda q, e: [(x + q * math.cos(math.tau * i / 14), y + e, z + q * math.sin(math.tau * i / 14)) for i in range(14)]
    skin(P('Props'), [ring(r * 1.03, 0), ring(r * 1.03, .018), ring(r, .024), ring(r, h - .03), ring(r * 1.04, h - .022), ring(r * 1.04, h), ring(r * .92, h), ring(r * .90, h - .02)], color=tint)
    P('Props').add([(x - (r + .003) * math.cos(a), y + e, z + (r + .003) * math.sin(a)) for a, e in ((-.35, h - .03), (.30, h - .03), (.22, h * .55), (.05, h * .28), (-.12, h * .5), (-.28, h * .62))],
                   [(5, 4, 3, 2, 1, 0)], color=drip)

# ---------------------------------------------------------------- switch, socket and conduit, right wall only
STEEL, IVORY = (.30, .305, .31), (.46, .43, .36)
wx, rail = WIDTH - .028, 3.98


def back_box(y, z):
    box(P('Fittings'), (.075, .30, .20), (WIDTH - .0375, y, z), .012, skip='+x', color=STEEL)
    box(P('Fittings'), (.012, .25, .16), (WIDTH - .081, y, z), .004, skip='+x', color=IVORY)
    for dy in (-.10, .10):
        box(P('Fittings'), (.004, .018, .018), (WIDTH - .089, y + dy, z), skip='+x', color=(.12, .12, .12))


back_box(1.12, .62)
box(P('Fittings'), (.03, .055, .022), (WIDTH - .098, 1.135, .62), .004, rot=Matrix.Rotation(-.5, 4, 'Z'), color=(.40, .37, .31))
back_box(1.46, bz - .2)
for y in (1.41, 1.51):
    box(P('Fittings'), (.004, .062, .072), (WIDTH - .089, y, bz - .2), skip='+x', color=(.36, .34, .29))
    for dz in (-.016, .016):
        box(P('Fittings'), (.003, .028, .007), (WIDTH - .0922, y + .004, bz - .2 + dz), skip='+x', color=(.02, .02, .02))
bend = lambda z, s: [(wx, rail - .14, z), (wx, rail - .055, z + s * .02), (wx, rail - .01, z + s * .07), (wx, rail, z + s * .16)]
tube(P('Fittings'), [(wx, 1.27, .62), *bend(.62, -1), (wx, rail, -1.0), (wx, rail, bz + .1)], .026, 7, caps=False, color=STEEL)
box(P('Fittings'), (.07, .17, .17), (WIDTH - .035, rail, bz), .01, skip='+x', color=STEEL)
tube(P('Fittings'), [(wx, 1.61, bz - .2), (wx, rail - .30, bz - .2), (wx, rail - .20, bz - .16), (wx, rail - .08, bz - .02)], .026, 7, caps=False, color=STEEL)
tube(P('Fittings'), [(wx, rail, bz - .08), (wx, rail, BACK + .3)], .026, 7, caps=False, color=STEEL)
for y, z, flat in ((1.9, .62, 0), (3.2, .62, 0), (rail, -.4, 1), (rail, -1.55, 1), (rail, -2.8, 1), (1.85, bz - .2, 0), (2.9, bz - .2, 0)):
    box(P('Fittings'), (.056, .03 if not flat else .13, .13 if not flat else .03), (WIDTH - .028, y, z), .006, skip='+x', color=(.24, .24, .245))

parts = list(parts.values())
shade(parts, 1.1)
write_glb(OUTPUT, parts, pictures, 9000, 180)
