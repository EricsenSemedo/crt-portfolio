"""Grey blockout of the media console for three sets (docs/room-references/console-table.md).

Outside size, top height and leg height come from TABLE_LAYOUT, so today's collider still fits.
Origin: floor level, middle of the footprint. Empties mark where the game consoles stand.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

t = layout('src/three/assets/createTable.ts', 'TABLE_LAYOUT')
W, D, H = t['halfWidth'] * 2, t['halfDepth'] * 2, t['topY'] - t['floorY']
TOP, LEG, INSET = t['topThickness'], t['legHeight'], t['caseInset']
reset()
wood, inner, dark, light = grey(.38), grey(.2), grey(.13), grey(.7)

box('Top', (W, TOP, D), (0, H - TOP / 2, 0), wood, .02)
cw, cd, ch = W - 2 * INSET, D - 2 * INSET, H - TOP - LEG
front, cy, wall = cd / 2, LEG + ch / 2, .06
# Case as real boards, so the open bay is a true hole you can see into.
box('Case', (cw, wall, cd), (0, LEG + wall / 2, 0), wood, .01)
box('Case', (cw, ch, .04), (0, cy, -front + .02), inner)
inside = cw - 5 * wall
left_w, bay_w, right_w = inside * .27, inside * .46, inside * .27
x = -cw / 2
posts = []
for width in (left_w, bay_w, right_w, 0):
    box('Case', (wall, ch, cd), (x + wall / 2, cy, 0), wood, .01)
    posts.append(x + wall)
    x += wall + width
    if width == right_w and len(posts) == 3:
        x = cw / 2 - wall
bh = ch - wall
by = LEG + wall + bh / 2
# Left: sliding tambour door, vertical ribs.
a, b_ = posts[0], posts[0] + left_w
ribs = 18
for i in range(ribs):
    rx = a + (i + .5) * left_w / ribs
    box('Tambour', (left_w / ribs * .78, bh - .03, .05), (rx, by, front - .05), wood, .008)
box('Tambour', (left_w, bh - .02, .02), (a + left_w / 2, by, front - .085), inner)
box('Pulls', (.05, .3, .035), (b_ - .09, by, front - .01), light, .008)
# Middle: one wide open bay for a console and a row of tapes.
bay_x = posts[1] + bay_w / 2
box('Case', (bay_w, bh, .03), (bay_x, by, front - 1.15), inner)
right_x = posts[2]
right_w = cw / 2 - wall - right_x
for i in range(7):
    box('Tapes', (.085, .5 - .02 * (i % 3), .34), (posts[1] + .1 + i * .093, LEG + wall + .25 - .01 * (i % 3), front - .3), dark if i % 2 else inner, .006)
# Right: three drawers, shallow one on top.
y = LEG + wall + bh
for height in (.16, .205, .225):
    box('Drawers', (right_w - .02, height - .014, .05), (right_x + right_w / 2, y - height / 2, front - .035), wood, .01)
    box('Pulls', (.34, .025, .035), (right_x + right_w / 2, y - height / 2 + .02, front + .005), light, .008)
    y -= height
# Splayed legs joined by rails, so the case floats on a frame.
for sx in (-1, 1):
    for sz in (-1, 1):
        rod('Legs', (sx * (cw / 2 - .32), LEG + .01, sz * (cd / 2 - .24)), (sx * (cw / 2 - .22), .012, sz * (cd / 2 - .17)), .075, wood, 14, .04)
    box('Legs', (.07, .07, cd - .5), (sx * (cw / 2 - .32), LEG - .045, 0), wood, .01)
for sz in (-1, 1):
    box('Legs', (cw - .64, .07, .07), (0, LEG - .045, sz * (cd / 2 - .24)), wood, .01)
empty('BayFloor', (bay_x + .32, LEG + wall, front - .56))
empty('TopSurface', (0, H, 0))
empty('Foot', (0, 0, 0))
print(f'NOTE bay {bay_w:.2f} wide {bh:.2f} high from x {posts[1]:.2f}; BayFloor ({bay_x + .32:.3f}, {LEG + wall:.3f}, {front - .56:.3f})')
export('console-table')
