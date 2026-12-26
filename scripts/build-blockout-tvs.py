"""Grey blockouts of the two side televisions (sources: docs/room-references/tv-profile.md, tv-contact.md).

Origin (Foot) is the middle of the footprint on the tabletop, +Z toward the viewer, scale 1.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

wood, mid, dark, light = grey(.36), grey(.5), grey(.16), grey(.72)
glass, shine = grey(.09, 'Screen glass'), grey(.12, 'Screen reflection')


def ring(name, outer, inner, z0, z1, cx, cy, mat):
    """A bezel: front ring from an outer to an inner outline, falling back to the glass."""
    loft(name, [rounded_rect(*outer, z0, cx, cy), rounded_rect(*outer, z1, cx, cy),
                rounded_rect(*inner, z1, cx, cy), rounded_rect(*inner, z0, cx, cy)], mat, caps=False)


def profile():
    """1970s wood table set: wide box, overhanging top, two channel dials, peg legs."""
    reset()
    leg, h, w, d = .2, 1.2, 1.9, 1.12
    y = leg + h / 2
    front = .5
    box('Cabinet', (w, h, d - .1), (0, y, front - .1 - (d - .1) / 2), wood, .02)
    # The wood frame stands proud of the face, and the top overhangs it: the outline of the era.
    box('Cabinet', (w + .1, .08, d + .08), (0, leg + h + .02, front - d / 2 + .02), wood, .02)
    box('Cabinet', (w, .07, .12), (0, leg + .035, front - .05), wood, .015)
    for s in (-1, 1):
        box('Cabinet', (.07, h, .12), (s * (w / 2 - .035), y, front - .05), wood, .015)
    # Back: a shallow bulge for the tube neck.
    loft('Back', [rounded_rect(w - .3, h - .16, .1, front - d, 0, y), rounded_rect(w - .55, h - .4, .1, front - d - .1, 0, y),
                  rounded_rect(.7, .55, .1, front - d - .3, -.2, y)], dark)
    sx, sy = -.225, y + .025
    ring('Bezel', (1.31, 1.03, .13), (1.16, .87, .14), front - .11, front + .015, sx, sy, mid)
    screen(sx, sy, front - .07, 1.18, .885, .15, glass, shine)
    box('Panel', (.4, 1.03, .06), (.69, sy, front - .07), light, .01)
    for cy in (.33, .02):
        rod('Dials', (.69, sy + cy, front - .05), (.69, sy + cy, front - .015), .135, dark, 24)
        rod('Dials', (.69, sy + cy, front - .02), (.69, sy + cy, front + .05), .075, mid, 16, .062)
        box('Dials', (.022, .13, .03), (.69, sy + cy, front + .06), light)
    for cx in (-.1, .1):
        rod('Dials', (.69 + cx, sy - .2, front - .04), (.69 + cx, sy - .2, front + .03), .035, mid, 12)
    for i in range(5):
        box('Grille', (.31, .022, .02), (.69, sy - .3 - i * .042, front - .03), dark)
    for x in (-1, 1):
        for z in (front - .16, front - d + .2):
            rod('Legs', (x * .8, leg + .01, z), (x * .87, .01, z + (.03 if z > 0 else -.03)), .045, wood, 12, .026)
    empty('Foot', (0, 0, 0))
    export('tv-profile')


def contact():
    """1980s portable: near-square moulded shell, controls under the tube, handle and rod aerial."""
    reset()
    foot, w, h = .05, 1.42, 1.22
    y = foot + h / 2
    front = .5
    sy = y + .135
    # The front is a real opening, so the curved glass sits in it and not behind a flat face.
    loft('Cabinet', [rounded_rect(w, h, .13, front - .34, 0, y), rounded_rect(w, h, .13, front, 0, y),
                     rounded_rect(1.2, .86, .13, front, 0, sy), rounded_rect(1.2, .86, .13, front - .12, 0, sy)], mid, .02, 2, True)
    loft('Back', [rounded_rect(w - .06, h - .06, .13, front - .33, 0, y), rounded_rect(w - .14, h - .12, .13, front - .55, 0, y - .01),
                  rounded_rect(.86, .78, .12, front - .98, 0, y - .12), rounded_rect(.8, .72, .12, front - 1.05, 0, y - .13)], dark, smooth=True)
    ring('Bezel', (1.24, .9, .13), (1.04, .77, .12), front - .1, front + .035, 0, sy, dark)
    screen(0, sy, front - .06, 1.05, .7875, .13, glass, shine)
    # Control strip below the tube, so no side panel: the picture fills the width.
    box('Panel', (1.24, .2, .03), (0, foot + .16, front + .005), light, .01)
    for x in (.33, .5):
        rod('Dials', (x, foot + .16, front), (x, foot + .16, front + .07), .062, dark, 16, .054)
    for i in range(4):
        box('Buttons', (.05, .06, .03), (.02 + i * .065, foot + .16, front + .025), dark)
    for i in range(7):
        box('Grille', (.018, .12, .015), (-.54 + i * .055, foot + .16, front + .022), dark)
    # Carry handle, standing clear of the shell so daylight shows through it.
    top = foot + h
    hz = front - .3
    tube('Handle', [(-.46, top - .04, hz), (-.45, top + .1, hz), (-.4, top + .165, hz), (.4, top + .165, hz),
                    (.45, top + .1, hz), (.46, top - .04, hz)], .036, dark, 8)
    # Telescopic aerial from the back right corner.
    base = Vector((.52, top - .1, front - .52))
    way = Vector((.32, 1, -.1)).normalized()
    rod('Aerial', base, base + way * .2, .032, dark, 10)
    for start, end, r in ((.18, .55, .017), (.55, .88, .012), (.88, 1.15, .008)):
        rod('Aerial', base + way * start, base + way * end, r, light, 6)
    box('Aerial', (.03, .05, .03), base + way * 1.16, light)
    for x in (-.52, .52):
        for z in (front - .14, front - .8):
            box('Feet', (.16, .07 if z > 0 else .2, .1), (x * (1 if z > 0 else .6), .035 if z > 0 else .1, z), dark)
    empty('Foot', (0, 0, 0))
    export('tv-contact')


profile()
contact()
