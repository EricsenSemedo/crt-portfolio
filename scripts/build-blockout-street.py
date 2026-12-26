"""Grey blockout of the street seen through the open door (docs/room-references/street.md).

Origin and axes are the scene's own: load it at (0, 0, 0). STREET units to the metre is smaller
than the props' scale on purpose: the live street is a close miniature, and the doorway shows
only 39 degrees of it. Building at this scale lets three whole houses fit across the opening.
"""
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

reset()
STREET = 1.05
GROUND = -1.16
lawn, paving, road, kerb = grey(.3), grey(.55), grey(.2), grey(.66)
siding, siding2, siding3 = grey(.62), grey(.48), grey(.72)
roof, trim, glass, leaf, bark = grey(.17), grey(.8), grey(.06), grey(.13), grey(.1)
lit = grey(1, 'Lit window')
node = next(n for n in lit.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
node.inputs['Emission Color'].default_value = (1, 1, 1, 1)
node.inputs['Emission Strength'].default_value = 2.5
FAR = -20.3                       # Back of the far pavement.
BANK = .95                        # The far lawns climb, so houses clear the TVs.


def far_ground(z):
    t = min(max((FAR - z) / 7, 0), 1)
    return -1.05 + BANK * t * t * (3 - 2 * t)


# Driveway with a flared apron, between two lawns that stand a hand's height above it.
drive = 4.55
add('Driveway', [(-drive, GROUND, -3.65), (drive, GROUND, -3.65), (drive, GROUND, -12.4), (drive + 1.1, GROUND - .04, -14),
                 (-drive - 1.1, GROUND - .04, -14), (-drive, GROUND, -12.4)], [(0, 1, 2, 3, 4, 5)], paving, up=True)
random.seed(4)
for s in (-1, 1):
    # Lawn section: an uneven lip at the drive, rising to the strip and running out of view.
    rows = []
    stations = [(-3.65, 0), (-5.5, 0), (-7.5, 0), (-9.5, 0), (-11.2, 0), (-12.4, 0), (-13.2, .6), (-13.8, 1.1)]
    for z, flare in stations:
        edge = drive + flare + random.uniform(0, .05)
        rows.append([(s * edge, GROUND - .02, z), (s * (edge + .02), GROUND + .1, z), (s * (edge + .12), GROUND + .155, z),
                     (s * (edge + 1.2), GROUND + .17 + random.uniform(-.02, .02), z), (s * 30, GROUND + .3, z)])
    verts = [p for row in rows for p in row]
    add('Grass', verts, [(i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5) for i in range(len(rows) - 1) for k in range(4)], lawn, up=True)
    box('Kerb', (24.3, .17, .24), (s * (drive + 1.2 + 12.15), GROUND + .035, -13.95), kerb, .03)
add('Road', [(-32, GROUND - .06, -14), (32, GROUND - .06, -14), (32, GROUND - .06, -19), (-32, GROUND - .06, -19)], [(0, 1, 2, 3)], road, up=True)
box('Kerb', (64, .17, .24), (0, GROUND + .035, -19.05), kerb, .03)
box('Pavement', (64, .1, 1.15), (0, GROUND + .05, -19.72), paving)
zs = [FAR, -21.5, -23, -24.5, -26, -27.3, -34, -60]
add('Grass', [(x, far_ground(z), z) for z in zs for x in (-60, 60)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(zs) - 1)], lawn, up=True)


class House:
    """Real metres in, street units out. x is the middle of the front wall, z its face."""

    def __init__(self, x, z):
        self.x, self.z, self.y = x, z, far_ground(z) - .04

    def at(self, x, y, z):
        return (self.x + x * STREET, self.y + y * STREET, self.z + z * STREET)

    def box(self, name, size, centre, mat):
        return box(name, tuple(s * STREET for s in size), self.at(*centre), mat)

    def shape(self, name, points, faces, mat):
        return add(name, [self.at(*p) for p in points], faces, mat)

    def gable(self, x0, x1, z0, z1, eave, ridge, wall, along='x', over=.4):
        """Roof with thickness and overhang, plus the wall triangles. z0 is the front."""
        thick = .2
        if along == 'x':
            mid = (z0 + z1) / 2
            half = (z0 - z1) / 2
            drop = (ridge - eave) * over / half
            line = [(z0 + over, eave - drop), (mid, ridge), (z1 - over, eave - drop)]
            pts = [(x, y + t, z) for x in (x0 - over, x1 + over) for t in (0, thick) for z, y in line]
            ends = [((x, eave, z0), (x, ridge, mid), (x, eave, z1)) for x in (x0, x1)]
        else:
            mid = (x0 + x1) / 2
            drop = (ridge - eave) * over / ((x1 - x0) / 2)
            line = [(x0 - over, eave - drop), (mid, ridge), (x1 + over, eave - drop)]
            pts = [(x, y + t, z) for z in (z0 + over, z1) for t in (0, thick) for x, y in line]
            ends = [((x0, eave, z0), (mid, ridge, z0), (x1, eave, z0))]
        self.shape('Roofs', pts, [(0, 1, 7, 6), (1, 2, 8, 7), (3, 9, 10, 4), (4, 10, 11, 5), (0, 3, 4, 1), (1, 4, 5, 2),
                                  (6, 7, 10, 9), (7, 8, 11, 10), (0, 6, 9, 3), (2, 5, 11, 8)], roof)
        for end in ends:
            self.shape('Walls', end, [(0, 1, 2)], wall)

    def window(self, x, y, w=1.0, h=1.3, on=False, z=0):
        self.box('Trim', (w + .24, h + .24, .1), (x, y, z + .03), trim)
        self.box('Windows' if not on else 'LitWindows', (w, h, .06), (x, y, z + .08), lit if on else glass)
        self.box('Trim', (w, .06, .05), (x, y, z + .11), trim)

    def door(self, x, z=0, on=True):
        self.box('Trim', (1.3, 2.35, .1), (x, 1.35, z + .03), trim)
        self.box('Doors', (.95, 2.05, .08), (x, 1.2, z + .08), roof)
        self.box('LitWindows' if on else 'Windows', (.95, .22, .06), (x, 2.35, z + .08), lit if on else glass)


# 1. Left: a long low ranch, 1950s to 1960s. Shallow roof, big picture window, carport end.
a = House(-10.6, -28.2)
a.box('Walls', (10.6, 2.7, 7.6), (1.3, 1.35, -3.8), siding)
a.gable(-7.4, 6.6, 0, -7.6, 2.7, 4.75, siding)
a.box('Walls', (.2, 2.7, 7.6), (-7.3, 1.35, -3.8), siding)
a.box('Garages', (3.0, 2.6, .1), (-5.6, 1.3, -6.6), glass)
a.box('Trim', (.18, 2.7, .18), (-7.3, 1.35, -.1), trim)
a.window(.1, 1.55, 2.8, 1.5, True)
a.window(-2.6, 1.7, 1.3, 1.0)
a.window(4.9, 1.7, 1.3, 1.0, True)
a.door(2.7)
a.gable(-.2 - 2.1, -.2 + 2.3, .7, -3.8, 2.75, 4.3, siding, 'z', .3)   # Front-facing gable over the big window.
a.box('Windows', (.7, .5, .06), (-.1, 3.4, .74), glass)
a.box('Chimneys', (1.3, 5.7, .8), (4.0, 2.85, -4.2), siding2)

# 2. Middle right: a two-storey with a front cross gable and tall end chimney.
c = House(2.3, -29.4)
c.box('Walls', (9.2, 5.5, 7), (0, 2.75, -3.5), siding2)
c.gable(-4.6, 4.6, 0, -7, 5.5, 7.9, siding2)
c.box('Walls', (3.6, 5.6, 1), (-2.3, 2.8, .1), siding3)
c.gable(-4.1, -.5, .6, -3.5, 5.6, 7.75, siding3, 'z', .35)
for x, on in ((1.2, True), (3.3, False)):
    c.window(x, 4.25, 1.0, 1.4, on)
c.window(-2.3, 4.25, 1.7, 1.4, True, .6)
c.window(-2.3, 1.6, 2.2, 1.5, False, .6)
c.window(3.0, 1.6, 1.8, 1.5, True)
c.door(1.0)
c.box('Trim', (2.4, .22, 1.5), (1.0, 2.75, .7), trim)
for x in (-.05, 2.05):
    c.box('Trim', (.18, 2.7, .18), (x, 1.35, 1.3), trim)
c.box('Chimneys', (.9, 9.2, 1.4), (4.95, 4.6, -3.5), siding)

# 3. Right: a one and a half storey Cape Cod, steep roof, two dormers and a side porch.
e = House(13.1, -27.6)
e.box('Walls', (8.4, 2.6, 6.6), (0, 1.3, -3.3), siding3)
e.gable(-4.2, 4.2, 0, -6.6, 2.6, 6.5, siding3, over=.3)
for x, on in ((-2.0, True), (2.0, False)):
    e.box('Walls', (1.5, 1.7, 2.2), (x, 4.0, -1.9), siding3)
    e.gable(x - .75, x + .75, -.8, -3.4, 4.85, 5.65, siding3, 'z', .2)
    e.window(x, 4.05, .85, 1.15, on, -.8)
for x, on in ((-2.6, True), (2.6, True)):
    e.window(x, 1.5, 1.5, 1.3, on)
e.door(0)
e.box('Walls', (2.6, 2.3, 4.2), (-5.5, 1.15, -3.6), siding3)
e.gable(-6.8, -4.2, -1.5, -5.7, 2.3, 3.3, siding3, over=.2)
e.box('Chimneys', (.9, 7.4, .9), (.3, 3.7, -3.5), siding2)

# Drives and paths up the bank.
for x, w, z in ((a.x - 5.6 * STREET, 2.9, a.z - 6), (4.4 + 5.0, 2.6, -31), (c.x + 1.0 * STREET, .95, c.z + 1), (a.x + 2.7 * STREET, .95, a.z), (e.x, .95, e.z)):
    steps = [FAR + .02 + (z - FAR) * k / 6 for k in range(7)]
    add('Pavement', [(x + s * w / 2, far_ground(q) + .035, q) for q in steps for s in (-1, 1)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(6)], paving, up=True)

# Pole and wires: one pole by the far kerb, its neighbours out of sight either side.
px, pz, top = 7.6, -19.7, 7.6
rod('Pole', (px, GROUND, pz), (px, top, pz), .13, bark, 10, .09)
box('Pole', (2.0, .12, .1), (px, top - .5, pz + .08), bark)
rod('Pole', (px + .32, top - 1.75, pz), (px + .32, top - 1.0, pz), .19, siding2, 12)
offsets = ((-.9, -.4), (0, .0), (.9, -.4))
for dx, dy in offsets:
    rod('Pole', (px + dx, top + dy - .05, pz + .08), (px + dx, top + dy + .1, pz + .08), .035, trim, 6)
for (dx, dy), sag in zip(offsets, (1.15, 1.0, 1.25)):
    for far in (-24, 34):
        pts = []
        for k in range(13):
            t = k / 12
            pts.append((px + dx + (far - px) * t, top + dy + .1 - sag * 4 * t * (1 - t), pz + .08 - dx * .25 * (1 if far < 0 else -1)))
        tube('Wires', pts, .018, bark, 4)
tube('Wires', [(px + (c.x + 4 - px) * t, top - 1.1 + (5.0 - top + 1.1) * t - .5 * 4 * t * (1 - t), pz + (c.z - pz) * t) for t in (k / 8 for k in range(9))], .015, bark, 4)


def blob(name, centre, radii, mat):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    # Outward bumps, so the skyline is leafy rather than a row of balls.
    pts = []
    for v in bm.verts:
        k = 1 + random.uniform(-.16, .16)
        pts.append((centre[0] + v.co.x * radii[0] * k, centre[1] + v.co.z * radii[1] * k, centre[2] + v.co.y * radii[2] * k))
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    add(name, pts, faces, mat, smooth=True)


def tree(x, z, height, kind):
    y = far_ground(z)
    if kind == 'fir':
        for k in range(4):
            low, high = .12 + k * .2, .42 + k * .195
            rod('Trees', (x, y + height * low, z), (x, y + height * high, z), height * (.21 - k * .042), leaf, 9, .02)
        rod('Trunks', (x, y, z), (x, y + height * .2, z), height * .025, bark, 6)
        return
    spread = .3 if kind == 'broad' else .2
    rod('Trunks', (x, y, z), (x, y + height * .5, z), height * .03, bark, 6, height * .018)
    blob('Trees', (x, y + height * .66, z), (height * spread, height * .3, height * spread * .8), leaf)
    lobes = 5 if kind == 'broad' else 3
    for k in range(lobes):
        a_ = 6.28 * k / lobes + random.uniform(-.4, .4)
        blob('Trees', (x + math.cos(a_) * height * spread * .75, y + height * random.uniform(.48, .72), z + math.sin(a_) * height * .1),
             (height * spread * .6, height * .19, height * spread * .6), leaf)


# Tree line behind the houses, with real gaps to the sky between crowns.
for x, z, height, kind in ((-25, -42, 11, 'broad'), (-19.5, -45, 12.5, 'fir'), (-14.5, -41, 9.5, 'broad'), (-8.5, -46, 12.8, 'broad'),
                           (-4, -42, 10.5, 'tall'), (-1.6, -48, 11.5, 'fir'), (8.4, -43, 11.4, 'broad'), (12.0, -48, 13.4, 'tall'),
                           (17, -43, 12, 'broad'), (21, -46, 13, 'fir'), (26, -42, 11, 'broad')):
    tree(x, z, height, kind)
tree(-3.9, -24.6, 5.6, 'tall')     # One street tree between the first two houses.
for x, z in ((c.x + 3, c.z + .8), (e.x - 1.3, e.z + .7), (e.x + 1.4, e.z + .7), (a.x + 4.9, a.z + .7)):
    blob('Trees', (x, far_ground(z) + .3, z), (.75, .42, .4), leaf)
export('street')
