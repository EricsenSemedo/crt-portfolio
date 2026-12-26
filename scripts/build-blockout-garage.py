"""Grey blockout of the garage, fitted to GARAGE_BOUNDS (docs/room-references/garage.md).

Origin and axes are the scene's own: load it at (0, 0, 0). Sparse on purpose ("minimal items"):
the left wall holds only the hoop, the right wall a bench, one shelf and the poster.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

g = layout('src/three/assets/garageBounds.ts', 'GARAGE_BOUNDS')
FLOOR, CEIL, WIDTH, BACK, FRONT = g['floorY'], g['ceilingY'], g['halfWidth'], g['doorwayZ'], g['frontZ']
DOOR_Y, DOOR_FRONT, DOOR_W = g['raisedDoorY'], g['raisedDoorFrontZ'], g['raisedDoorHalfWidth']
DEPTH, MID, HIGH = FRONT - BACK, (FRONT + BACK) / 2, CEIL - FLOOR
reset()
wall, floor, trim = grey(.55), grey(.42), grey(.75)
wood, metal, dark, door = grey(.4), grey(.3), grey(.15), grey(.68)
CHORD, RIDGE = .14, CEIL + 1.95

# Shell: slab with a kerb lip under the door, side walls, and the header over the opening.
box('Floor', (2 * WIDTH + .4, .16, DEPTH), (0, FLOOR - .08, MID), floor)
for z in (-.2, 3.2, 6.6):
    box('Joints', (2 * WIDTH, .002, .014), (0, FLOOR + .001, z), dark)
for s in (-1, 1):
    box('Walls', (.2, HIGH + CHORD, DEPTH), (s * (WIDTH + .1), FLOOR + (HIGH + CHORD) / 2, MID), wall)
    box('Trim', (.04, .2, DEPTH - .3), (s * (WIDTH - .02), FLOOR + .1, MID + .15), trim)
    box('Trim', (.3, HIGH, .24), (s * (WIDTH - .15), FLOOR + HIGH / 2, BACK), trim, .01)
box('Trim', (2 * WIDTH, .34, .24), (0, CEIL - .17, BACK), trim, .01)
for z in (BACK, FRONT):
    add('Walls', [(-WIDTH - .2, CEIL, z - .1), (WIDTH + .2, CEIL, z - .1), (0, RIDGE + .1, z - .1),
                  (-WIDTH - .2, CEIL, z + .1), (WIDTH + .2, CEIL, z + .1), (0, RIDGE + .1, z + .1)],
        [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], wall)

# Open roof: two decks on five simple W trusses. The bottom chord sits on ceilingY, so the ball's
# ceiling in garageBounds.ts still holds.
eave = CEIL + CHORD
slope = math.atan2(RIDGE - eave, WIDTH)
run = math.hypot(WIDTH, RIDGE - eave)
for s in (-1, 1):
    turn = Matrix.Rotation(-s * slope, 4, 'Z')
    box('Roof', (run + .3, .06, DEPTH + .3), (s * WIDTH / 2, (eave + RIDGE) / 2 + .13, MID), wood, rot=turn)


def member(a, b_, z):
    a, b_ = Vector((*a, z)), Vector((*b_, z))
    way = b_ - a
    box('Trusses', (way.length, CHORD, .09), (a + b_) / 2, wood, rot=Matrix.Rotation(math.atan2(way.y, way.x), 4, 'Z'))


for z in (-1.3, 1.3, 3.9, 6.5, 9.1):
    box('Trusses', (2 * WIDTH, CHORD, .09), (0, CEIL + CHORD / 2, z), wood)
    for s in (-1, 1):
        member((s * WIDTH, eave), (0, RIDGE), z)
        member((s * WIDTH / 3, eave), (s * WIDTH / 2, (eave + RIDGE) / 2), z)
        member((s * WIDTH / 3, eave), (0, RIDGE - .05), z)

# Sectional door, run up under the trusses on its tracks.
count, start = 7, BACK + .1
span = (DOOR_FRONT - start) / count
for i in range(count):
    z = start + span * (i + .5)
    box('Door', (2 * DOOR_W, .09, span - .02), (0, DOOR_Y + .045, z), door, .012)
    for x in (-3.3, -1.1, 1.1, 3.3):
        box('Door', (1.9, .02, span - .2), (x, DOOR_Y - .005, z), door, .01)
    if i:
        for x in (-4.2, -1.4, 1.4, 4.2):
            box('Hinges', (.09, .03, .14), (x, DOOR_Y - .008, start + span * i), metal)
for s in (-1, 1):
    x = s * 4.52
    path = [(x, FLOOR + .05, BACK + .17), (x, DOOR_Y - .4, BACK + .17)]
    path += [(x, DOOR_Y - .4 + .45 * math.sin(a), BACK + .62 - .45 * math.cos(a)) for a in (math.pi / 2 * k / 6 for k in range(1, 7))]
    path += [(x, DOOR_Y + .05, DOOR_FRONT + .3)]
    tube('Tracks', path, .035, metal, 6)
    for z in (-2.2, DOOR_FRONT + .15):
        box('Tracks', (.05, CEIL - DOOR_Y, .05), (x, (CEIL + DOOR_Y) / 2 + .03, z), metal)
rod('Tracks', (-WIDTH + .3, CEIL - .16, BACK + .24), (WIDTH - .3, CEIL - .16, BACK + .24), .035, metal, 8)

# Right wall: a workbench by the door with a shelf over it, and three things on them.
bx, bz, bd, bw, bt = WIDTH, -2.15, 1.05, 2.1, FLOOR + 2.1
box('Bench', (bd, .11, bw), (bx - bd / 2, bt - .055, bz), wood, .015)
for z in (bz - bw / 2 + .1, bz + bw / 2 - .1):
    for x in (bx - .1, bx - bd + .1):
        box('Bench', (.13, 2, .13), (x, FLOOR + 1.0, z), wood, .01)
    box('Bench', (bd - .3, .13, .08), (bx - bd / 2, FLOOR + .5, z), wood)
box('Bench', (bd - .1, .06, bw - .1), (bx - bd / 2, FLOOR + .56, bz), wood)
box('Shelf', (.6, .08, bw), (bx - .3, 2.35, bz), wood, .01)
for z in (bz - .7, bz + .7):
    box('Shelf', (.5, .05, .05), (bx - .27, 2.29, z), metal)
    box('Shelf', (.04, .4, .05), (bx - .02, 2.12, z), metal)
box('Props', (.42, .3, .85), (bx - .5, bt + .15, bz + .45), metal, .03)                 # Toolbox.
rod('Props', (bx - .5, bt + .4, bz + .2), (bx - .5, bt + .4, bz + .7), .025, dark, 8)
for z in (.2, .7):
    rod('Props', (bx - .5, bt + .28, bz + z), (bx - .5, bt + .4, bz + z), .02, dark, 6)
box('Props', (.48, .42, .7), (bx - .32, 2.6, bz - .5), wall, .015)                       # Storage box.
for z in (.25, .62):
    rod('Props', (bx - .32, 2.39, bz + z), (bx - .32, 2.39 + .36, bz + z), .16, metal, 18)  # Paint tins.
print(f'NOTE bench collider min ({bx - bd:.2f}, {FLOOR:.2f}, {bz - bw / 2:.2f}) max ({bx:.2f}, {bt:.2f}, {bz + bw / 2:.2f})')
export('garage')
