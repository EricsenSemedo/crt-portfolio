"""Build the walnut media console the three televisions stand on.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-console-table.py -- \
  --textures /path/to/walnut_veneer_02 --output public/models/console-table/console-table.glb

Outside size comes from TABLE_LAYOUT in src/three/assets/createTable.ts, so the ball's collider fits.
Outline and references: docs/room-references/console-table.md.
"""
import math
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_model_kit import *

args = arguments()
source = (Path(__file__).resolve().parents[1] / 'src/three/assets/createTable.ts').read_text(encoding='utf8')
t = {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', source.split('export const TABLE_LAYOUT')[1].split('};')[0])}
W, D, H = t['halfWidth'] * 2, t['halfDepth'] * 2, t['topY'] - t['floorY']
TOP, LEG, INSET = t['topThickness'], t['legHeight'], t['caseInset']

material('Top', (.47, .36, .27), name='Oiled walnut', maps=wood_maps(args.textures, 'walnut_veneer_02', 1024, 256, contrast=1.5, rough=(.42, 2.0), bump=.5))
for kind in ('Case', 'Tambour', 'Drawers', 'Legs'):
    material(kind, None, share='Top')
material('Pulls', (.62, .42, .19), .34, name='Aged brass', metallic=.7)
material('Tapes', (1, 1, 1), .5, name='Tape sleeves')
material('Vents', (.010, .007, .005), .9, name='Shadow', plain=True)


def brass(obj, seed=0):
    def color(p, *_):  # Dull brown where hands do not polish it.
        tarnish = .5 + .5 * math.sin(p[0] * 13 + seed) * math.sin(p[1] * 17 + p[2] * 9 + seed)
        return 1 - .35 * tarnish, 1 - .42 * tarnish, 1 - .5 * tarnish
    return paint(obj, color)


# ---------------------------------------------------------------- top: solid edge, undercut so it looks thin
edge = lambda i, y: [(sx * (W / 2 - i) + cx, y, sz * (D / 2 - i) + cz) for sx, sz, cx, cz in
                     ((1, -1, -.02, 0), (1, -1, 0, .02), (1, 1, 0, -.02), (1, 1, -.02, 0), (-1, 1, .02, 0), (-1, 1, 0, -.02), (-1, -1, 0, .02), (-1, -1, .02, 0))]
top = loft('Top', [edge(.055, H - TOP), edge(.004, H - TOP + .042), edge(0, H - TOP + .052), edge(0, H - .016), edge(.006, H - .005), edge(.017, H)])
# Cut into a grid so years of use can be painted on: rubbed along the front, darker where the sets keep the sun off.
bm = bmesh.new()
bm.from_mesh(top.data)
for axis, cuts in ((0, [i * .42 for i in range(-7, 8)]), (1, [i * .36 for i in range(-3, 4)])):
    for c in cuts:
        way = Vector((1, 0, 0)) if axis == 0 else Vector((0, 1, 0))
        geometry = [f for f in bm.faces if f.normal.z > .9]
        geometry += list({e for f in geometry for e in f.edges} | {v for f in geometry for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=geometry, plane_co=way * c, plane_no=way)
bm.to_mesh(top.data)
bm.free()
board('Top', None, None, 0, shape=top, tint=1.0, offset=(.18, .02), rub=.35)
SETS = ((-2.06, -.16, .95, .55), (0, -.42, .95, .75), (2.10, -.18, .68, .5))
layer = top.data.color_attributes['Color']
for polygon in top.data.polygons:
    for i in polygon.loop_indices:
        x, y, z = to_scene(top.data.vertices[top.data.loops[i].vertex_index].co)
        if y > H - .001:
            shade = min(max(math.hypot((x - cx) / rx, (z - cz) / rz) for cx, cz, rx, rz in [s]) for s in SETS)
            value = .80 + .14 * min(max(shade - .7, 0), 1) + .06 * math.sin(x * 2.3 + 1) * max(z, 0)
            layer.data[i].color = (value, value * .985, value * .96, 1)

# ---------------------------------------------------------------- case
cw, cd, ch = W - 2 * INSET, D - 2 * INSET, H - TOP - LEG
front, cy, wall = cd / 2, LEG + ch / 2, .06
inside = cw - 5 * wall
left_w, bay_w = inside * .27, inside * .46
left0 = -cw / 2 + wall
bay0 = left0 + left_w + wall
right0 = bay0 + bay_w + wall
right_w = cw / 2 - wall - right0
bh, by = ch - 2 * wall, LEG + ch / 2
floor = LEG + wall
for s in (-1, 1):  # Ends: grain upright, so it runs on into the top's edge like a folded sheet.
    board('Case', (wall, ch, cd), (s * (cw / 2 - wall / 2), cy, 0), 1, .010, 2, .97, (.1, .32 + s * .2))
board('Case', (cw - 2 * wall, wall, cd - .006), (0, LEG + wall / 2, -.003), 0, .010, 2, .92, (.3, .44))
board('Case', (cw - 2 * wall, wall, cd - .02), (0, H - TOP - wall / 2 + .004, -.010), 0, .008, 1, .8)
for x in (bay0 - wall / 2, right0 - wall / 2):
    board('Case', (wall, bh + .02, cd - .03), (x, by, -.010), 1, .010, 2)
board('Case', (cw - .02, ch - .02, .04), (0, cy, -front + .03), 0, .004, 1, .6)  # Outer back.
back_z = front - 1.15
board('Case', (bay_w + .02, bh + .02, .03), (bay0 + bay_w / 2, by, back_z - .015), 0, .002, 1, .55, (.55, .7))
# A brass-lipped hole in the back of the bay, for the leads.
hole = (bay0 + bay_w * .62, by + .10)
brass(lathe('Pulls', (*hole, back_z), (0, 0, 1), [(.098, 0), (.096, .012), (.084, .016), (.076, .008), (.074, .002)], 20, caps=False), 2)
lathe('Vents', (*hole, back_z), (0, 0, 1), [(.077, 0), (.077, .004)], 20)
for x in [i * .16 - 2.6 for i in range(5)] + [i * .16 + 1.96 for i in range(5)]:  # Air slots in the outer back.
    box('Vents', (.05, .34, .004), (x, cy, -front + .009))

# ---------------------------------------------------------------- left: tambour door, one length of veneer cut into slats
box('Vents', (left_w, bh, .02), (left0 + left_w / 2, by, front - .095))
stile = .10
slats = 26
pitch = (left_w - stile) / slats
for i in range(slats):
    x, r = left0 + pitch * (i + .5), pitch * .46
    profile = [(-r, -.030), (r, -.030), (r, -.010), (r * .72, .004), (0, .010), (-r * .72, .004), (-r, -.010)]
    slat = loft('Tambour', [[(x + dx, y, front - .045 + dz) for dx, dz in profile] for y in (floor + .004, floor + bh - .004)])
    tint = rng.uniform(.80, 1.0)
    box_uv(slat, WOOD_TILE, 1, (.35 + rng.uniform(-.02, .02), .12))
    # Fingers polish the crowns; dirt stays between the slats.
    middle, reach = x, r
    paint(slat, lambda p, n, f, m=middle, q=reach, c=tint: (c * (1.0 - .55 * min(abs(p[0] - m) / q, 1) ** 3),) * 3)
sx = left0 + left_w - stile / 2
board('Tambour', (stile - .008, bh - .008, .060), (sx, by, front - .045), 1, .010, 2, .95)
for y in (floor + .004, floor + bh - .004):  # Track the slats run in.
    board('Case', (left_w, .016, .05), (left0 + left_w / 2, y, front - .012), 0, .003, 1, .75)


def bar_pull(centre, length, upright, seed):
    # A turned bar on two posts, with collars where they meet the wood.
    c, way = Vector(centre), Vector((0, 1, 0)) if upright else Vector((1, 0, 0))
    r = .0135
    brass(lathe('Pulls', c - way * length / 2 + Vector((0, 0, .044)), way, [(r * .7, 0), (r, .006), (r, length - .006), (r * .7, length)], 10, caps=True), seed)
    for s in (-1, 1):
        at_ = c + way * s * length * .36
        brass(lathe('Pulls', at_, (0, 0, 1), [(.018, -.002), (.017, .005), (.0085, .008), (.0085, .042)], 8, caps=False), seed)


bar_pull((sx, by, front - .015), .30, True, 1)

# ---------------------------------------------------------------- right: three drawers, the grain running on from one to the next
box('Vents', (right_w, bh, .02), (right0 + right_w / 2, by, front - .095))
scale = bh / (.16 + .205 + .225)
y = floor + bh
for n, height in enumerate((.16, .205, .225)):
    height *= scale
    middle = y - height / 2
    board('Drawers', (right_w - .018, height - .014, .062), (right0 + right_w / 2, middle, front - .041), 0, .009, 2, (.98, .94, .97)[n], (.42, .28))
    bar_pull((right0 + right_w / 2, middle + .012, front - .010), .36, False, n * 2 + 3)
    y -= height

# ---------------------------------------------------------------- tapes in the bay; no titles, only bands of colour
INK, CREAM, BLUE, RUST, OCHRE, GREEN = (.020, .020, .022), (.55, .50, .40), (.05, .12, .22), (.36, .07, .03), (.50, .28, .05), (.06, .15, .09)
STYLES = [(INK, CREAM, RUST), (BLUE, CREAM, OCHRE), (INK, CREAM, BLUE), (RUST, CREAM, INK), (INK, OCHRE, RUST), (GREEN, CREAM, INK), (INK, CREAM, GREEN)]
for i, (sleeve, label, band) in enumerate(STYLES):
    h = .5 - .02 * (i % 3)
    lean = Matrix.Rotation(.13, 3, 'Z') if i == 6 else Matrix.Identity(3)
    foot = Vector((bay0 + .055 + i * .091 + (.052 if i == 6 else 0), floor + (.0055 if i == 6 else 0), front - .3 - .012 * ((i * 3) % 4)))
    place = lambda x, yy, z: tuple(lean @ Vector((x, yy, z)) + foot)
    body = box('Tapes', (.082, h, .34), place(0, h / 2, 0), .005, 1, lean)
    paint(body, lambda p, n, f, c=sleeve: tuple(v * (1.0 if max(abs(a) for a in f) > .97 else 2.2) + (.0 if max(abs(a) for a in f) > .97 else .02) for v in c))
    for y0, y1, tone in ((.16, .74, label), (.60, .68, band), (.20, .215, band), (.84, .90, label)):
        z = .1712 if tone is label else .1722
        paint(make('Tapes', [place(x, yy * h, z) for x, yy in ((-.030, y0), (.030, y0), (.030, y1), (-.030, y1))], [(0, 1, 2, 3)], recalc=False), tone)

# ---------------------------------------------------------------- frame and turned legs
for sx_ in (-1, 1):
    for sz in (-1, 1):
        head, foot = Vector((sx_ * (cw / 2 - .32), LEG + .004, sz * (cd / 2 - .24))), Vector((sx_ * (cw / 2 - .22), 0, sz * (cd / 2 - .17)))
        way, length = (foot - head).normalized(), (foot - head).length
        leg = lathe('Legs', head, way, [(.074, 0), (.078, .05), (.074, .10), (.060, length * .5), (.046, length * .80)], 16)
        board('Legs', None, None, 1, shape=leg, tint=.92, offset=(.2 * sx_, .3 * sz))
        brass(lathe('Pulls', head, way, [(.0475, length * .785), (.0485, length * .80), (.0400, length * .965), (.034, length * .975)], 16), sx_ + sz * 2)
        lathe('Vents', (foot.x, .014, foot.z), (0, -1, 0), [(.033, 0), (.032, .014)], 10)
    board('Legs', (.07, .075, cd - .60), (sx_ * (cw / 2 - .32), LEG - .040, 0), 2, .008, 1, .8)
for sz in (-1, 1):
    board('Legs', (cw - .78, .075, .07), (0, LEG - .040, sz * (cd / 2 - .24)), 0, .010, 2, .88)

empty('BayFloor', (bay0 + bay_w / 2 + .32, floor, front - .56))
empty('TopSurface', (0, H, 0))
empty('Foot', (0, 0, 0))
print(f'NOTE bay x {bay0:.3f} to {bay0 + bay_w:.3f}, floor {floor:.3f}, {bh:.3f} high, {front - back_z:.3f} deep; tapes end at {bay0 + .055 + 6 * .091 + .10:.3f}')

finish(smooth={'Vents': 180})
export(args.output, 7500, 150, quality=66)
