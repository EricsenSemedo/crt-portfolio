"""Build the left TV (Profile): an original 1970s wood table set.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-tv-profile.py -- \
  --textures /path/to/rosewood_veneer_02 --output public/models/tv-profile/tv-profile.glb

Outline, sizes and references: docs/room-references/tv-profile.md.
"""
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_model_kit import *

args = arguments()
plastic, metal = plastic_maps(128, base=.48), metal_maps()
weave = (np.indices((64, 64)) // 8).sum(0) % 2
thread = np.abs(np.sin((np.arange(64) + .5) * math.pi / 8))
cloth = np.where(weave[..., None], (.62, .47, .28), (.34, .22, .12)) * (.55 + .45 * np.where(weave, thread[None], thread[:, None]))[..., None]

material('Cabinet', (.42, .40, .38), name='Rosewood veneer', maps=wood_maps(args.textures, 'rosewood_veneer_02'))
material('Legs', None, share='Cabinet')
material('Bezel', (.030, .024, .021), name='Dark brown mask', maps=plastic)
material('Back', (.075, .048, .032), .85, name='Pressed board back')
material('Panel', (.60, .52, .40), name='Champagne panel', metallic=.6, maps=metal)
material('Trim', (.78, .76, .72), .28, name='Worn chrome', metallic=.75)
material('Dials', (1, 1, 1), .38, name='Dials')
material('Grille', (1, 1, 1), .95, name='Speaker cloth', maps=dict(color=save_image('cloth', cloth, 'sRGB')))
material('Vents', (.004, .003, .003), .95, name='Vent shadow', plain=True)
material('Lip', (.006, .006, .007), .75, name='Tube gasket', plain=True)
material('PilotLight', (1, .20, .02), .3, name='Pilot light', emission=1.4)
material('ScreenGlass', (.012, .014, .015), .22, name='Screen glass')
material('ScreenReflection', (.02, .02, .022), .05, name='Screen reflection', alpha=.16)

LEG, H, W, D, FRONT = .2, 1.2, 1.9, 1.12, .5
Y = LEG + H / 2
SX, SY = -.225, Y + .025
BLACK, WHITE, SILVER, IVORY = (.022, .020, .019), (.78, .75, .66), (.42, .40, .37), (.50, .43, .31)


def chrome(obj, seed=0):
    # Bright plating that has gone brown and thin in patches.
    def color(p, *_):
        patch = math.sin(p[0] * 9 + seed) * math.sin(p[1] * 11 + seed * 1.7) + .5 * math.sin(p[0] * 31 + p[1] * 27)
        worn = min(max((patch - .55) * 1.6, 0), 1)
        return 1 - .45 * worn, 1 - .58 * worn, 1 - .72 * worn
    return paint(obj, color)


# ---------------------------------------------------------------- cabinet: boards, each with its own grain
back = FRONT - D
board('Cabinet', (W + .1, .08, D + .08), (0, LEG + H + .02, FRONT - D / 2 + .02), 0, .022, 3, 1.0, (.13, .52))
for s in (-1, 1):
    board('Cabinet', (.06, H - .02, D - .122), (s * (W / 2 - .03), Y, back + (D - .122) / 2), 1, .010, 1, .95)
    board('Cabinet', (.07, H - .02, .12), (s * (W / 2 - .035), Y, FRONT - .05), 1, .014, 2, .93, (.1 + s * .3, .42 - s * .06))
board('Cabinet', (W - .1, .06, D - .1), (0, LEG + .03, back + (D - .1) / 2), 0, .006, 1, .7)
board('Cabinet', (W - .13, .108, .115), (0, LEG + .054, FRONT - .0525), 0, .012, 2)
board('Cabinet', (W - .13, .045, .115), (0, LEG + H - .0375, FRONT - .0525), 0, .008, 1, .8)
board('Cabinet', (.050, 1.04, .105), (.4600, SY, FRONT - .0525), 1, .010, 2, .92, (.3, .15))
box('Vents', (W - .12, H - .1, .04), (0, Y, FRONT - .16))  # Dark board behind the front.
# A turned bead under the overhanging top.
chrome(box('Trim', (W - .02, .012, .012), (0, LEG + H - .026, FRONT + .012), .003), 3)

# ---------------------------------------------------------------- tube, mask and chrome frame
tube = Tube(SX, SY, 1.18, .885, .135, .528)
tube.build()
frame = lambda grow, r: rect(1.31 + 2 * grow, 1.03 + 2 * grow, r, SX, SY)
loft('Bezel', [at(frame(-.004, .11), .40), at(frame(-.004, .11), .498), at(frame(-.016, .10), .508),
               at(tube.outline(.048), .506), at(tube.outline(.040), .494),
               at(tube.outline(.030), tube.above(.012)), at(tube.outline(.028), tube.above(-.02))], caps=False)
chrome(loft('Trim', [at(frame(g, .11 + g), z) for g, z in ((.004, .485), (.004, .513), (-.004, .518), (-.009, .503))], caps=False), 1)
chrome(loft('Trim', [at(tube.outline(g), z) for g, z in ((.0475, .503), (.0455, .512), (.0400, .511), (.0385, .496))], caps=False), 5)

# A flat plate fills the opening's square corners behind the frame.
loft('Bezel', [at(rect(1.35, 1.05, .002, SX, SY), .484), at(frame(-.02, .10), .484)], caps=False)

# ---------------------------------------------------------------- control panel
PX, FACE = .69, FRONT - .035
panel = loft('Panel', [at(rect(.392 - 2 * i, 1.03 - 2 * i, .02 - i * .8, PX, SY, 1, 3), z) for i, z in
                       ((0, FACE - .05), (0, FACE - .006), (.002, FACE - .0015), (.006, FACE))])
cloth_y, cloth_h = SY - .385, .215
cut(panel, [loft('Vents', [at(rect(.318, cloth_h, .022, PX, cloth_y, 1, 3), z) for z in (FACE - .022, FACE + .05)])])
chrome(loft('Trim', [at(rect(.318 + 2 * g, cloth_h + 2 * g, .022 + g, PX, cloth_y, 1, 3), FACE + dz) for g, dz in
                     ((.012, -.003), (.010, .006), (.002, .007), (-.002, .001), (-.003, -.018))], caps=False), 2)
grille = make('Grille', [(PX + sx * .158, cloth_y + sy * cloth_h * .495, FACE - .016) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], recalc=False)
paint(box_uv(grille, .15), (1, 1, 1))
for i in range(5):
    box('Panel', (.314, .013, .016), (PX, SY - .3 - i * .042, FACE - .005), .0035)
for sx in (-1, 1):  # Countersunk screws at the panel's corners.
    for sy in (-1, 1):
        x, y = PX + sx * .172, SY + sy * .491
        chrome(lathe('Trim', (x, y, FACE), (0, 0, 1), [(.0115, -.001), (.0075, .004)], 8), 4)
        paint(box('Dials', (.016, .003, .002), (x, y, FACE + .004)), BLACK)


def tick(cx, cy, angle, r0, r1, half, z, color):
    # A printed mark: a thin bar pointing at the middle of the dial, a hair above it.
    way, side = Vector((math.sin(angle), math.cos(angle), 0)), Vector((math.cos(angle), -math.sin(angle), 0))
    middle = Vector((cx, cy, 0))
    top = [middle + way * r + side * s for r, s in ((r0, -half), (r1, -half), (r1, half), (r0, half))]
    paint(make('Dials', [(p.x, p.y, z + .002) for p in top], [(3, 2, 1, 0)], recalc=False), color)


def dial(cy, marks, turned):
    z = FACE
    # Skirt with a dished edge, a chrome ring, then the grip.
    paint(lathe('Dials', (PX, cy, z), (0, 0, 1), [(.135, -.004), (.135, .010), (.130, .016), (.080, .020)], 32), BLACK)
    chrome(lathe('Trim', (PX, cy, z), (0, 0, 1), [(.084, .016), (.084, .026), (.079, .029)], 24), cy * 9)
    paint(lathe('Dials', (PX, cy, z), (0, 0, 1), [(.071, .026), (.069, .060), (.063, .067)], 36, .06), (.032, .028, .026))
    # The bar you turn it by, with a pointer line.
    turn = Matrix.Rotation(-turned, 3, 'Z')
    paint(box('Dials', (.030, .118, .034), (PX, cy, z + .080), .007, 2, turn), (.05, .044, .040))
    tick(PX, cy, turned, .018, .057, .0032, z + .0985, WHITE)
    for i in range(marks):
        major = marks < 20 or i % 5 == 0
        tick(PX, cy, math.tau * i / marks, .102 if major else .112, .124, .0026 if major else .0016, z + .0185, WHITE if major else IVORY)


dial(SY + .33, 13, .97)
dial(SY + .02, 30, -.63)
for cx in (-.1, .1):
    paint(lathe('Dials', (PX + cx, SY - .2, FACE), (0, 0, 1), [(.040, -.003), (.036, .007)], 14), BLACK)
    paint(lathe('Dials', (PX + cx, SY - .2, FACE), (0, 0, 1), [(.031, .004), (.029, .044), (.024, .049)], 18, .08), (.032, .028, .026))
    chrome(lathe('Trim', (PX + cx, SY - .2, FACE), (0, 0, 1), [(.020, .047), (.020, .051), (.016, .053)], 10), cx * 30)
    for k in range(-3, 4):
        tick(PX + cx, SY - .2, k * .7, .048, .056, .0016, FACE + .001, BLACK)
chrome(lathe('Trim', (PX, SY - .2, FACE), (0, 0, 1), [(.015, -.002), (.015, .005), (.010, .007)], 12), 8)
lathe('PilotLight', (PX, SY - .2, FACE), (0, 0, 1), [(.0095, .004), (.0085, .011), (.0040, .014)], 10)

# ---------------------------------------------------------------- legs
for sx in (-1, 1):
    for z in (FRONT - .16, back + .2):
        top, foot = Vector((sx * .80, LEG + .01, z)), Vector((sx * .87, 0, z + (.03 if z > 0 else -.03)))
        way, length = (foot - top).normalized(), (foot - top).length
        leg = lathe('Legs', top, way, [(.050, 0), (.050, .035), (.033, length * .72)], 12)
        board('Legs', None, None, 1, shape=leg, tint=.9)
        chrome(lathe('Trim', top, way, [(.0345, length * .70), (.0285, length * .955), (.024, length * .965)], 10), sx + z)
        paint(lathe('Dials', (foot.x, .012, foot.z), (0, -1, 0), [(.023, 0), (.022, .012)], 8), BLACK)

# ---------------------------------------------------------------- back
paint(loft('Back', [at(rect(W - .13, H - .07, .02, 0, Y + .02, 1, 2), z) for z in (back + .03, back - .004)]), (.8, .8, .8))
hump = loft('Back', [at(rect(1.60, 1.04, .10, 0, Y, 2, 4), back + .01), at(rect(1.60, 1.04, .10, 0, Y, 2, 4), back - .012), at(rect(1.37, .82, .12, 0, Y, 2, 4), back - .092),
                     at(rect(1.33, .78, .12, 0, Y, 2, 4), back - .10), at(rect(.74, .59, .11, -.2, Y, 2, 4), back - .285),
                     at(rect(.70, .55, .10, -.2, Y, 2, 4), back - .30)])
slots = []
for row, y in enumerate((Y + .315, Y - .315)):
    slots += [box('Vents', (.030, .085, .30), (-.52 + i * .095, y, back - .235)) for i in range(12)]
for i in range(6):  # Cooling slots over the neck housing.
    slots.append(box('Vents', (.022, .30, .12), (-.36 + i * .064, Y, back - .335)))
cut(hump, slots)
paint(hump, lambda p, n, f: (.86 + .14 * max(n[1], 0),) * 3)
for x, y in ((-.82, 1.27), (0, 1.29), (.82, 1.27), (-.82, .33), (0, .31), (.82, .33)):
    chrome(lathe('Trim', (x, y, back - .003), (0, 0, -1), [(.018, 0), (.010, .008)], 7), x * 3)
paint(box('Dials', (.22, .11, .10), (.52, .50, back - .115), .008), (.10, .075, .05))  # Aerial terminals.
for x in (.47, .57):
    chrome(lathe('Trim', (x, .50, back - .165), (0, 0, -1), [(.017, 0), (.011, .016)], 8), x)
paint(lathe('Dials', (-.62, .44, back - .08), (0, 0, -1), [(.030, 0), (.027, .06), (.013, .064), (.011, .13)], 10), BLACK)
empty('Foot', (0, 0, 0))

finish(tiles={'Bezel': .3, 'Panel': .5}, smooth={'Vents': 180})
export(args.output, 8000, 110, quality=50)
