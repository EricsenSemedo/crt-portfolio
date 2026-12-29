"""Build the garage hoop: painted plank board, steel rim with net hooks, sprung bracket, wall arm.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-hoop.py

Room units, Y up, the board faces +Z. Origin: `RimCenter`, the middle of the rim. No net: the site makes
it from `NetHook00` to `NetHook11`. The arm is cut to meet the left wall at HOOP_PLACE in hoop.ts.
"""
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from play_kit import *

source = (ROOT / 'src/three/basketball/hoop.ts').read_text(encoding='utf8')
place = re.search(r'HOOP_PLACE = \{ rim: new Vector3\((-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\), yaw: \((\d+) \* Math.PI\)', source)
rim_x, yaw = float(place[1]), math.radians(float(place[4]))
half_room = float(re.search(r'halfWidth: ([\d.]+)', (ROOT / 'src/three/assets/garageBounds.ts').read_text(encoding='utf8'))[1])
into_room = Vector((math.cos(yaw), 0, math.sin(yaw)))  # The wall's normal, in the hoop's own axes.
WALL = -half_room - rim_x                               # Points on the wall: into_room . p = WALL.

INSIDE, BAR = .50, .022
RING = INSIDE + BAR
BOARD_W, BOARD_H, BOARD_T, BOARD_Y = 1.45, 1.0, .060, .30
FACE = -.634
BACK = FACE - BOARD_T
ORANGE, RUST, IRON, ZINC = (.50, .085, .018), (.105, .036, .014), (.050, .050, .054), (.36, .36, .35)
rng = np.random.default_rng(21)


def wall_z(x, off=0.0):
    return (WALL + off - into_room.x * x) / into_room.z


def tint(obj, base, spots=(), scatter=0.0):
    """Paint with rust worked in: spots are (x, y, z, reach)."""
    for v, item in zip(obj.data.vertices, obj.data.color_attributes['Color'].data):
        p = Vector((v.co.x, v.co.z, -v.co.y))
        rust = max([max(0, 1 - (p - Vector(s[:3])).length / s[3]) for s in spots], default=0)
        rust = min(rust * 1.2 + scatter * max(0, rng.uniform(-.8, 1)), 1)
        item.color = [b + (r - b) * rust for b, r in zip(base, RUST)] + [1]
    return obj


def block(size, centre, base, bevel=.004, **rust):
    x, y, z = centre
    w, h, d = size
    o = lambda g: outline(x - w / 2 + g, x + w / 2 - g, y - h / 2 + g, y + h / 2 - g, .004, 1, 0)
    return tint(loft('Bracket', [flat(o(0), z - d / 2), flat(o(0), z + d / 2 - bevel), flat(o(bevel), z + d / 2)]), base, **rust)


def bolt(x, y, z, r=.017):
    tint(lathe('Bracket', (x, y, z), [(r * 1.5, -.002), (r * 1.5, .004), (r * 1.3, .005)], 10, 'z'), ZINC)
    tint(lathe('Bracket', (x, y, z), [(r, .004), (r, .016), (r * .8, .019)], 6, 'z', turn=rng.uniform(0, 1)), ZINC)


# ---------------------------------------------------------------- the board
def board():
    planks = 5
    high = BOARD_H / planks
    for row in range(planks):
        y0, y1 = BOARD_Y - BOARD_H / 2 + row * high + .003, BOARD_Y - BOARD_H / 2 + (row + 1) * high - .003
        if row == 0:
            y0 -= .003
        if row == planks - 1:
            y1 += .003
        x0, x1 = -BOARD_W / 2 + rng.uniform(0, .006) * (row % 2), BOARD_W / 2 - rng.uniform(0, .006) * (row % 3)
        if row == 2:
            x0, x1 = -BOARD_W / 2, BOARD_W / 2
        ring = []  # (x, y, inward x, inward y)
        low, up = 22 if row == 0 else 9, 22 if row == planks - 1 else 9
        for i in range(low):
            ring.append((x0 + (x1 - x0) * i / low, y0, 1 if i == 0 else 0, 1))
        for i in range(3):
            ring.append((x1, y0 + (y1 - y0) * i / 3, -1, 1 if i == 0 else 0))
        for i in range(up):
            ring.append((x1 + (x0 - x1) * i / up, y1, -1 if i == 0 else 0, -1))
        for i in range(3):
            ring.append((x0, y1 + (y0 - y1) * i / 3, 1, -1 if i == 0 else 0))
        chips = []
        for x, y, ix, iy in ring:
            outside = abs(abs(x) - BOARD_W / 2) < .02 or abs(abs(y - BOARD_Y) - BOARD_H / 2) < .01
            deep = rng.random() < (.26 if outside else .2)
            chips.append((rng.uniform(.014, .028) if outside else rng.uniform(.006, .012)) if deep else rng.uniform(.002, .005))
        side = [(x + ix * c * .25, y + iy * c * .25, FACE - .006 - c * .6) for (x, y, ix, iy), c in zip(ring, chips)]
        front = [(x + ix * c, y + iy * c, FACE) for (x, y, ix, iy), c in zip(ring, chips)]
        loft('Backboard', [[(x, y, BACK) for x, y, _, _ in ring], side, front], tones=[.55, .85, 1.0])


ATLAS = .30  # The share of the map, at the bottom, that is bare wood.


def board_uv(obj):
    mesh = obj.data
    uv = mesh.uv_layers.new(name='UVMap')
    for polygon in mesh.polygons:
        facing = -polygon.normal.y > .97
        for i in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[i].vertex_index].co
            u = co.x / BOARD_W + .5
            if facing:
                uv.data[i].uv = (u, ATLAS + (1 - ATLAS) * ((co.z - BOARD_Y) / BOARD_H + .5))
            else:
                uv.data[i].uv = (u, .02 + (ATLAS - .05) * ((co.z * 1.7 - co.y * 2) % 1.0))


def board_map(size=512):
    """Cream paint over planks, worn to grey-brown wood, with a shooter's square in two worn coats."""
    split = int(size * ATLAS)
    h = size - split
    r = np.random.default_rng(8)
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    spectrum = np.fft.fft2(r.standard_normal((size, size)))
    fy, fx = np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size, indexing='ij')
    grain = np.fft.ifft2(spectrum * np.exp(-(fx / 5) ** 2 - (fy / 70) ** 2) * (np.abs(fy) > 3)).real
    grain /= grain.std()
    wood = np.dstack([.44 + .055 * grain, .325 + .045 * grain, .215 + .035 * grain])
    x, y = (xx + .5) / size * BOARD_W - BOARD_W / 2, (yy - split + .5) / h * BOARD_H - BOARD_H / 2
    blotch, fine = noise(size, 1, 9, 31), noise(size, 20, 60, 32)
    paint = np.dstack([.845 + .02 * blotch, .800 + .022 * blotch, .690 + .030 * blotch]) + (grain * .008)[..., None]
    # Square, and a border line round the board.
    band = lambda cx, cy, w, hh, t: (np.maximum(np.abs(x - cx) - w, np.abs(y - cy) - hh) < t / 2) & (np.maximum(np.abs(x - cx) - w, np.abs(y - cy) - hh) > -t / 2)
    red = np.array([.70, .245, .105])
    lines = band(0, 0, .31, .21, .034) | band(0, 0, BOARD_W / 2 - .045, BOARD_H / 2 - .045, .026)
    thin_paint = np.clip(.93 + .10 * blotch + .08 * grain, .55, 1)[..., None]
    paint = np.where(lines[..., None], paint * (1 - thin_paint) + (red + .02 * blotch[..., None]) * thin_paint, paint)
    # Wear: along plank joints, the board's edge, and where the ball lands inside the square.
    pitch = BOARD_H / 5
    joint = np.abs((y + BOARD_H / 2 + pitch / 2) % pitch - pitch / 2)
    rim = np.minimum(BOARD_W / 2 - np.abs(x), BOARD_H / 2 - np.abs(y))
    bare = np.exp(-joint / .011) * 1.25 + np.exp(-rim / .020) * 1.3 + .62 * np.exp(-((x / .24) ** 2 + ((y + .08) / .17) ** 2))
    bare = np.clip((bare + .30 * grain * .5 + .30 * blotch * .6 + .22 * fine * .5 - .86) * 4, 0, 1)[..., None]
    paint = paint * (1 - bare) + (wood * .96) * bare
    # Grey ball marks, and rust that has run down from the bolts.
    for _ in range(16):
        cx, cy, rr = r.normal(0, .26), r.normal(.02, .17), r.uniform(.035, .075)
        mark = np.exp(-((np.hypot(x - cx, (y - cy) * 1.1) - rr) / .016) ** 2) * r.uniform(.03, .10)
        paint *= (1 - mark)[..., None]
    for bx in (-.43, .43):
        for by in (-.30, .30):
            run = np.exp(-((x - bx) / (.008 + .02 * np.clip(by - y, 0, 1))) ** 2) * np.clip(1 - (by - y) / .20, 0, 1) * (y < by) * .42
            run = np.maximum(run, .5 * np.exp(-(np.hypot(x - bx, y - by) / .030) ** 2))
            paint = paint * (1 - run[..., None]) + np.array([.40, .215, .115]) * run[..., None]
    paint *= (1 - .16 * np.clip(-y / BOARD_H + .1, 0, 1))[..., None]  # Dirtier low down.
    paint *= np.where(joint < .004, .45, 1)[..., None]
    return np.where((yy >= split)[..., None], paint, wood * .92)


start()
use(None)
board()

# ---------------------------------------------------------------- the rim and its hooks
welds = []
steps, sides = 52, 8
loops = []
for i in range(steps):
    a = math.tau * i / steps
    out = (math.cos(a), math.sin(a))
    loops.append([(out[0] * (RING + math.cos(b) * BAR), math.sin(b) * BAR, out[1] * (RING + math.cos(b) * BAR)) for b in (math.tau * k / sides for k in range(sides))])
HOOK_DROP = .050
for i in range(12):
    a = math.radians(15 + 30 * i)
    out, along = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
    at = lambda t, y, r=RING - .008: tuple(out * r + along * t + Vector((0, y, 0)))
    tint(tube('Rim', [at(-.040, -.012), at(-.030, -.024), at(-.016, -.030), at(-.013, -.047), at(0, -.058), at(.013, -.047), at(.016, -.030), at(.030, -.024), at(.040, -.012)],
              .0062, 5), ORANGE, [(*at(0, -.055), .030)])
    welds += [(*at(-.036, -.016), .040), (*at(.036, -.016), .040)]
    anchor(f'NetHook{i:02d}', at(0, -.058 + .0062))
ring = loft('Rim', loops, closed=True)
tint(ring, ORANGE, welds + [(0, 0, -RING, .16)], .16)
for v, item in zip(ring.data.vertices, ring.data.color_attributes['Color'].data):  # The ball has rubbed the top inside.
    n = Vector((v.co.x, v.co.y, 0)).length
    if n < RING - .008 and v.co.z > -.004:
        item.color = [c * .55 + s * .45 for c, s in zip(item.color[:3], (.30, .13, .075))] + [1]
anchor('RimCenter')

# ---------------------------------------------------------------- the sprung bracket in front
PLATE = FACE + .016
block((.32, .205, .016), (0, -.040, FACE + .008), ORANGE, spots=[(0, -.14, PLATE, .10), (.15, .06, PLATE, .05)], scatter=.18)
for x in (-.125, .125):
    for y in (-.110, .030):
        bolt(x, y, PLATE)
# Top plate, folded down at its lip, running out to the ring.
near = -RING + .004
tongue = [(-.085, .012, PLATE), (.085, .012, PLATE), (.085, -.004, PLATE), (-.085, -.004, PLATE)]
tint(loft('Bracket', [[(x * 1.0, y, PLATE - .002) for x, y, _ in tongue], [(x * 1.25, y, near) for x, y, _ in tongue]]), ORANGE, [(0, 0, near, .07)], .15)
for s in (-1, 1):  # Side cheeks, and two bars that hug the ring.
    cheek = [(PLATE, -.004), (PLATE, -.128), (PLATE + .022, -.128), (near - .010, -.040), (near - .004, -.004)]
    tint(loft('Bracket', [[(s * .078, y, z) for z, y in cheek], [(s * .088, y, z) for z, y in cheek]]), ORANGE, [(s * .08, -.12, PLATE, .08)], .15)
    hug = [Vector((s * .140, -.012, PLATE - .002)), Vector((s * .165, -.010, PLATE + .040))]
    hug += [Vector((math.cos(a) * (RING + .030), -.006, math.sin(a) * (RING + .030))) for a in (math.radians(-90 + s * d) for d in (22, 29, 36))]
    tint(tube('Bracket', hug, .0125, 6), ORANGE, [(*hug[-1], .07)], .2)
    # Spring on its bolt, between the plate and the lower lip.
    sx, sz = s * .040, PLATE + .042
    turns, per = 5, 6
    coil = [(sx + math.cos(math.tau * i / per) * .021, -.010 - .092 * i / (turns * per), sz + math.sin(math.tau * i / per) * .021) for i in range(turns * per + 1)]
    tint(tube('Bracket', coil, .0050, 4), (.20, .20, .205))
    tint(lathe('Bracket', (sx, 0, sz), [(.008, -.122), (.008, -.004)], 6), ZINC)
    tint(lathe('Bracket', (sx, 0, sz), [(.017, -.127), (.017, -.115)], 6), ZINC)
block((.17, .010, .068), (0, -.108, PLATE + .034), ORANGE, .002)

# ---------------------------------------------------------------- behind: straps and the wall arm
block((BOARD_W * .9, BOARD_H * .86, .006), (0, BOARD_Y, BACK + .012), (.010, .009, .008), .001)  # Shuts the plank gaps.
for x in (-.43, .43):
    block((.070, .90, .022), (x, BOARD_Y, BACK - .011), IRON)
    for dy in (-.30, .30):  # Coach bolts go through the board to the straps.
        tint(lathe('Bracket', (x, BOARD_Y + dy, FACE), [(.022, -.004), (.021, .004), (.013, .010), (.004, .012)], 10, 'z'), ZINC)
for y in (.12, .48):
    block((.93, .056, .030), (0, y, BACK - .037), IRON)
    # Square tube back to the wall, its far end cut to the wall's angle.
    r = .026
    square = [(-r, y - r), (r, y - r), (r, y + r), (-r, y + r)]
    arm = loft('Bracket', [[(px, py, BACK - .045) for px, py in square], [(px, py, wall_z(px, .020)) for px, py in square]])
    tint(arm, IRON, [(0, y, wall_z(0), .16)], .15)
brace = [(0, .14, BACK - .09), (0, .46, wall_z(0, .05))]
tint(tube('Bracket', brace, .014, 6), IRON)
# The wall plate: flat on the wall, so it stands at the wall's own angle.
middle = into_room * WALL
centre = Vector((0, 0, wall_z(0)))
flat_on = Matrix.Translation(centre) @ Matrix.Rotation(math.atan2(into_room.x, into_room.z), 4, 'Y')
before = len(parts[None]['Bracket'])
block((.24, .60, .020), (0, .30, .010), IRON, scatter=.35)
for x in (-.085, .085):
    for y in (.045, .555):
        bolt(x, y, .020)
for obj in parts[None]['Bracket'][before:]:
    move(obj, flat_on)

steel = dict(rough=.52, metal=.25, wear=(.22, .02, .10, (1, .97, .92)))
specs = {
    'Backboard': dict(name='Painted planks', color=(1, 1, 1), rough=.80, color_map='planks', angle=30),
    'Rim': dict(name='Painted steel', color=(1, 1, 1), angle=70, **steel),
    'Bracket': dict(name='Bracket steel', color=(1, 1, 1), angle=62, **steel),
}
for obj in parts[None]['Backboard']:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    board_uv(obj)
print(f'WALL {-wall_z(0):.3f} behind the rim centre, {BACK - wall_z(0):.3f} behind the board')
write('public/models/hoop/hoop.glb', specs, {'planks': webp(board_map(), 50, True)}, 5000, 50, grid=2 ** -11)
