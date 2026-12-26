"""Build the right TV (Contact): an original 1980s moulded portable.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-tv-contact.py -- \
  --output public/models/tv-contact/tv-contact.glb

Outline, sizes and references: docs/room-references/tv-contact.md. No downloaded maps.
"""
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_model_kit import *

args = arguments()
plastic = plastic_maps(128, base=.40)
material('Cabinet', (.60, .125, .030), name='Burnt orange plastic', maps=plastic)
material('Bezel', (.026, .025, .026), name='Black mask', maps=plastic)
material('Back', (.050, .046, .044), name='Back cover plastic', maps=plastic)
material('Panel', (.52, .47, .39), name='Warm grey panel', maps=plastic)
material('Handle', (.034, .032, .032), .45, name='Handle plastic')
material('Dials', (1, 1, 1), .36, name='Dials')
material('Buttons', (1, 1, 1), .34, name='Buttons')
material('Grille', (.030, .028, .027), .5, name='Speaker fins', plain=True)
material('Aerial', (.78, .77, .75), .24, name='Chrome', metallic=.75)
material('Trim', None, share='Aerial')
material('Feet', (.018, .018, .018), .8, name='Rubber', plain=True)
material('Vents', (.004, .004, .004), .95, name='Vent shadow', plain=True)
material('Lip', (.006, .006, .007), .75, name='Tube gasket', plain=True)
material('ScreenGlass', (.012, .014, .015), .22, name='Screen glass')
material('ScreenReflection', (.02, .02, .022), .05, name='Screen reflection', alpha=.16)

FOOT, W, H, FRONT = .05, 1.42, 1.22, .5
Y = FOOT + H / 2
SY = Y + .135
TOP = FOOT + H
BLACK, CREAM, GREY, RED, SILVER = (.024, .023, .023), (.72, .68, .58), (.10, .098, .095), (.55, .035, .02), (.55, .53, .50)

# ---------------------------------------------------------------- shell: one moulding, with two draw lines round it
shell = lambda i, r=.13: rect(W - 2 * i, H - 2 * i, r - i * .8, 0, Y, 1, 7)
opening = lambda g=0: rect(1.20 + 2 * g, .86 + 2 * g, .13 + g, 0, SY, 1, 7)
loops = [at(shell(.012), .150), at(shell(.004), .152), at(shell(0), .160)]
for z in (.265, .305):
    loops += [at(shell(0), z - .008), at(shell(.007), z - .004), at(shell(.007), z + .004), at(shell(0), z + .008)]
loops += [at(shell(0), .445), at(shell(.004), .472), at(shell(.014), .491), at(shell(.030), .5), at(opening(), .5), at(opening(), .40)]
loft('Cabinet', loops, caps=False)

# ---------------------------------------------------------------- tube and mask
tube = Tube(0, SY, 1.05, .7875, .115, .530)
tube.build()
mask = lambda i: rect(1.23 - 2 * i, .885 - 2 * i, .135 - i * .8, 0, SY)
loft('Bezel', [at(mask(0), .49), at(mask(0), .520), at(mask(.004), .530), at(mask(.012), .535), at(tube.outline(.034), .533),
               at(tube.outline(.029), .526), at(tube.outline(.024), tube.above(.012)), at(tube.outline(.022), tube.above(-.02))], caps=False)

# ---------------------------------------------------------------- controls under the tube
PY, FACE = FOOT + .16, FRONT + .016
panel = loft('Panel', [at(rect(1.24 - 2 * i, .20 - 2 * i, .026 - i * .8, 0, PY, 2, 4), z) for i, z in
                       ((0, FRONT - .02), (0, FACE - .007), (.002, FACE - .002), (.007, FACE))])
GX, GW, GH = -.375, .40, .136
cut(panel, [loft('Vents', [at(rect(GW, GH, .020, GX, PY, 1, 3), z) for z in (FACE - .012, FACE + .03)]),
            loft('Vents', [at(rect(.268, .086, .014, .1175, PY, 1, 3), z) for z in (FACE - .010, FACE + .03)])])
for i in range(11):  # Speaker slots: upright fins across a dark well.
    x = GX - GW / 2 + (i + .5) * GW / 11
    z = FACE - .001
    loft('Grille', [[(x - .0105, y, FACE - .011), (x + .0105, y, FACE - .011), (x + .0105, y, z - .004), (x + .006, y, z), (x - .006, y, z), (x - .0105, y, z - .004)]
                    for y in (PY - GH * .492, PY + GH * .492)])
for i in range(4):  # Push buttons; the third is pressed in.
    x, deep = .02 + i * .065, .012 if i == 2 else 0
    key = loft('Buttons', [at(rect(.054 - 2 * g, .066 - 2 * g, .010 - g * .7, x, PY, 1, 2), z - deep) for g, z in
                           ((0, FACE - .012 + deep), (0, FACE + .012), (.003, FACE + .017), (.010, FACE + .0155))])
    paint(key, lambda p, n, f, lit=(RED if i == 0 else SILVER): tuple(c * (1.15 if .5 < abs(f[2]) < .97 else 1) for c in lit))
    paint(make('Dials', [(x + sx * .010, PY + .053 + sy * .0018, FACE + .001) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], recalc=False), BLACK)


def tick(cx, cy, angle, r0, r1, half, z, color):
    way, side = Vector((math.sin(angle), math.cos(angle), 0)), Vector((math.cos(angle), -math.sin(angle), 0))
    points = [Vector((cx, cy, z)) + way * r + side * s for r, s in ((r0, half), (r1, half), (r1, -half), (r0, -half))]
    paint(make('Dials', [tuple(p) for p in points], [(0, 1, 2, 3)], recalc=False), color)


for x, turned in ((.33, -.8), (.50, .5)):
    paint(lathe('Dials', (x, PY, FACE), (0, 0, 1), [(.062, -.002), (.062, .006), (.057, .010)], 24), GREY)
    paint(lathe('Dials', (x, PY, FACE), (0, 0, 1), [(.052, .006), (.050, .046), (.045, .052)], 36, .05), BLACK)
    lathe('Trim', (x, PY, FACE), (0, 0, 1), [(.037, .050), (.036, .055), (.031, .0555)], 20)
    tick(x, PY, turned, .010, .034, .0030, FACE + .0575, BLACK)
    for k in range(-5, 6):
        tick(x, PY, k * .48, .067, .077 if k % 5 else .082, .0020 if k % 5 else .0028, FACE + .001, BLACK)


def screw(position, axis, r=.014):
    # Cross-head: a domed cap with a dark cross let into it.
    axis = Vector(axis).normalized()
    lathe('Trim', position, axis, [(r, -.001), (r * .92, .003), (r * .5, .005)], 8)
    side = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
    up = axis.cross(side)
    middle = Vector(position) + axis * .0062
    for a, b_ in ((side, up), (up, side)):
        quad = [middle + a * (s * r * .55) + b_ * (t * r * .12) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        face = [0, 1, 2, 3] if (quad[1] - quad[0]).cross(quad[2] - quad[1]).dot(axis) > 0 else [3, 2, 1, 0]
        paint(make('Dials', [tuple(p) for p in quad], [face], recalc=False), BLACK)


for x in (-.603, .603):
    for y in (PY - .083, PY + .083):
        screw((x, y, FACE), (0, 0, 1), .0095)

# ---------------------------------------------------------------- handle: moulded grip on two chrome-pinned lugs
HZ = FRONT - .3
for s in (-1, 1):
    loft('Cabinet', [[(s * .46 + x, TOP + y, HZ + z) for x, z in rect(.115 - 2 * i, .150 - 2 * i, .030 - i * .5, 0, 0, 1, 3)]
                     for i, y in ((0, -.012), (0, .020), (.004, .027), (.012, .030))], caps='end')
    lathe('Trim', (s * .492, TOP + .062, HZ), (s, 0, 0), [(.021, -.012), (.021, .008), (.012, .013)], 12)
bend = [(-.360 - .100 * math.cos(math.radians(a)), .065 + .100 * math.sin(math.radians(a))) for a in range(0, 91, 15)]
path = [(-.457, .010)] + bend + [(-.325, .165)]
grips = [(.040, .025)] * 8 + [(.046, .033)]
points = [(x, TOP + y, HZ) for x, y in path] + [(-x, TOP + y, HZ) for x, y in reversed(path)]
sweep('Handle', points, grips + grips[::-1], 10)

# ---------------------------------------------------------------- telescopic aerial on a swivel
base, way = Vector((.52, TOP - .1, FRONT - .52)), Vector((.32, 1, -.1)).normalized()
lathe('Handle', (base.x, TOP - .115, base.z), (0, 1, 0), [(.066, 0), (.064, .075), (.050, .092), (.034, .096)], 16)
lathe('Aerial', base + way * .055, way, [(.022, 0), (.034, .020), (.036, .036), (.030, .054), (.020, .062)], 14)
lathe('Aerial', base + way * .115, way, [(.0205, 0), (.0205, .070), (.0165, .076)], 12)
for start, end, r in ((.18, .55, .0150), (.54, .88, .0110), (.87, 1.15, .0072)):
    # Each stage ends in the rolled lip that stops the next one falling out.
    lathe('Aerial', base + way * start, way, [(r, 0), (r, end - start - .020), (r * 1.22, end - start - .016), (r * 1.22, end - start - .004), (r * .8, end - start)], 10)
lathe('Handle', base + way * 1.145, way, [(.010, 0), (.0165, .010), (.0175, .022), (.012, .034), (.004, .038)], 10)

# ---------------------------------------------------------------- back cover
sections = [(W - .035, H - .035, .115, .165, Y), (W - .035, H - .035, .115, .13, Y), (W - .08, H - .07, .12, -.02, Y - .005), (W - .14, H - .12, .13, -.05, Y - .01),
            (.90, .82, .12, -.44, Y - .115), (.86, .78, .11, -.50, Y - .12), (.83, .75, .10, -.542, Y - .128), (.80, .72, .085, -.55, Y - .13)]
back = loft('Back', [at(rect(w, h, r, 0, y, 1, 6), z) for w, h, r, z, y in sections])
slope = math.atan2((Y - .01 + (H - .12) / 2) - (Y - .115 + .41), .39)
cutters = [box('Vents', (.022, .05, .235), (-.308 + i * .056, Y + .4225, -.245), turn=Matrix.Rotation(-slope, 3, 'X')) for i in range(12)]
lean = math.atan2((W - .14) / 2 - .45, .39)
for s in (-1, 1):
    cutters += [box('Vents', (.05, .022, .20), (s * .545, Y - .30 + i * .056, -.245), turn=Matrix.Rotation(s * lean, 3, 'Y')) for i in range(8)]
REAR = -.55
cutters.append(loft('Vents', [at(rect(.42, .16, .02, -.14, Y - .36, 1, 3), z) for z in (REAR + .025, REAR - .05)]))
cut(back, cutters)
for x, color in ((-.29, SILVER), (-.22, SILVER)):  # Aerial, earphone and power sockets.
    lathe('Trim', (x, Y - .36, REAR + .026), (0, 0, -1), [(.024, 0), (.024, .014), (.014, .016), (.013, .004)], 10)
for x in (-.13, -.05):
    paint(lathe('Dials', (x, Y - .36, REAR + .026), (0, 0, -1), [(.022, 0), (.022, .012), (.010, .012), (.009, .002)], 10), GREY)
paint(lathe('Dials', (.20, Y - .40, REAR + .004), (0, 0, -1), [(.034, 0), (.030, .024), (.014, .028), (.012, .085)], 10), BLACK)
paint(box('Dials', (.22, .12, .004), (.24, Y - .24, REAR - .001)), (.30, .29, .27))  # Rating plate, left blank.
for x, y in ((-.36, Y + .19), (.36, Y + .19), (-.36, Y - .45), (.36, Y - .45)):
    screw((x, y, REAR), (0, 0, -1), .016)
for s in (-1, 1):
    screw((s * .46, TOP + .030, HZ + .052), (0, 1, 0), .010)

# ---------------------------------------------------------------- feet
for x in (-.52, .52):
    box('Feet', (.17, .062, .11), (x, .031, FRONT - .14), .012)
    box('Feet', (.17, .17, .11), (x * .6, .085, FRONT - .80), .012)
empty('Foot', (0, 0, 0))

finish(tiles={}, smooth={'Vents': 180, 'Cabinet': 50})
export(args.output, 8000, 90, uv_bits=11)
