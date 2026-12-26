"""Grey blockouts of two original game consoles and their controllers.

docs/room-references/game-consoles.md says how each differs from the real machines of its era.
No names, logos or maker's button symbols. Origin: middle of the footprint, +Z is the front.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

black, coal, mid = grey(.12), grey(.05), grey(.42)
white, pale, shade = grey(.82), grey(.62), grey(.3)
M = PROP  # Sizes below are in metres.


def smooth_path(points, steps=5):
    points = [Vector(p) for p in points]
    ends = [points[0] * 2 - points[1]] + points + [points[-1] * 2 - points[-2]]
    out = []
    for i in range(1, len(ends) - 2):
        p0, p1, p2, p3 = ends[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return out + [points[-1]]


def slab(name, outline, layers, mat, smooth=True):
    """Stack a plan outline (x, z) at several heights: (y, inset scale)."""
    cx = sum(p[0] for p in outline) / len(outline)
    cz = sum(p[1] for p in outline) / len(outline)
    loft(name, [[(cx + (x - cx) * s, y, cz + (z - cz) * s) for x, z in outline] for y, s in layers], mat, smooth=smooth)


def ridged():
    """Slim black slab whose cooling ribs run over the top and fold down the front."""
    reset()
    w, h, d = .285 * M, .05 * M, .185 * M
    lift = .006 * M
    plan = [(x, -z) for x, z, _ in rounded_rect(w, d, .05, steps=4)]
    slab('Body', plan, [(lift, .985), (lift + .012, 1), (lift + h * .82, 1), (lift + h * .9, .985)], black)
    top = lift + h * .9
    # Ribs cover the left 60 percent: each is one bent bar, top and front.
    count = 15
    x0, x1 = -w / 2 + .05, w * .12
    for i in range(count):
        x = x0 + (x1 - x0) * (i + .5) / count
        r = (x1 - x0) / count * .29
        section = lambda y, z: [(x - r, y, z), (x + r, y, z)]
        outer = [(top + .022, -d / 2 + .05), (top + .022, d / 2 - .012), (top + .008, d / 2 + .008), (lift + .035, d / 2 + .008)]
        inside = [(top - .02, -d / 2 + .05), (top - .02, d / 2 - .05), (top - .03, d / 2 - .02), (lift + .035, d / 2 - .02)]
        loft('Ribs', [section(y, z) + section(y2, z2)[::-1] for (y, z), (y2, z2) in zip(outer, inside)], black)
    # Round top-loading lid, off to the right, standing a little proud.
    lid = (w * .31, 0)
    rod('Lid', (lid[0], top - .01, lid[1]), (lid[0], top + .02, lid[1]), .058 * M, coal, 32, .056 * M)
    rod('Lid', (lid[0], top + .02, lid[1]), (lid[0], top + .026, lid[1]), .02 * M, mid, 20)
    for i in range(2):
        box('Ports', (.024 * M, .009 * M, .02), (w * .22 + i * .034 * M, lift + h * .42, d / 2), coal, .004)
    rod('Buttons', (w * .46, lift + h * .42, d / 2 - .01), (w * .46, lift + h * .42, d / 2 + .012), .006 * M, mid, 14)
    for x in (-1, 1):
        for z in (-1, 1):
            rod('Feet', (x * w * .42, 0, z * d * .38), (x * w * .42, lift + .01, z * d * .38), .008 * M, coal, 10)
    empty('Foot', (0, 0, 0))
    export('game-consoles', 'console-ridged')


def waisted():
    """White body pinched a third of the way along, flat underneath, dark collar at the waist."""
    reset()
    w, h, d = .30 * M, .083 * M, .225 * M
    lift, waist = .005 * M, -.13
    sections = []
    for k in range(25):
        u = -1 + 2 * k / 24
        x = u * w / 2
        pinch = math.exp(-((u - waist * 2) / .42) ** 2)
        end = max(0, abs(u) - .93) / .07
        height = h * (1 - .30 * pinch) * (1 - .06 * end)
        depth = d * (1 - .20 * pinch) * (1 - .03 * end)
        sections.append([(x, lift + p[1] + height / 2, p[0]) for p in rounded_rect(depth, height, .05, steps=4)])
    split = [i for i in range(25) if abs(-1 + 2 * i / 24 - waist * 2) < .1]
    first, last = split[0], split[-1]
    loft('Body', sections[:first + 1], white, smooth=True)
    loft('Body', sections[last:], white, smooth=True)
    collar = [[(x, (y - lift - h * .33) * .955 + lift + h * .33, z * .965) for x, y, z in s] for s in sections[first:last + 1]]
    loft('Collar', collar, shade, smooth=True)
    # Front of the long end: a slot for discs over a flip-down port cover.
    f = d / 2
    box('Slot', (.135 * M, .0035 * M, .02), (w * .22, lift + h * .68, f - .006), shade)
    box('Ports', (.11 * M, .02 * M, .02), (w * .22, lift + h * .3, f - .004), pale, .006)
    rod('Buttons', (-w * .40, lift + h * .5, f - .02), (-w * .40, lift + h * .5, f + .008), .011 * M, pale, 24)
    # Vents on the back, as slats.
    for i in range(6):
        box('Vents', (.012, h * .5, .012), (w * .1 + i * .04, lift + h * .5, -d / 2), shade)
    for x in (-1, 1):
        for z in (-1, 1):
            box('Feet', (.03 * M, lift + .02, .012 * M), (x * w * .4, lift / 2 + .01, z * d * .33), shade)
    empty('Foot', (0, 0, 0))
    export('game-consoles', 'console-waisted')


def mirror(half):
    return half + [(-x, z) for x, z in reversed(half) if abs(x) > 1e-6]


def outline(half, steps=3):
    """Smooth a closed symmetric outline given its right half, front (+z) to back."""
    pts = [Vector((x * M, 0, z * M)) for x, z in mirror(half)]
    loop = []
    n = len(pts)
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        for k in range(steps):
            t = k / steps
            q = .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            loop.append((q.x, q.z))
    return loop


def stick(x, z, y, mat, cap):
    rod('Sticks', (x * M, y, z * M), (x * M, y + .008 * M, z * M), .012 * M, mat, 16, .006 * M)
    rod('Sticks', (x * M, y + .007 * M, z * M), (x * M, y + .012 * M, z * M), .0085 * M, cap, 16, .009 * M)


def pad_wired():
    """Black wired pad: straight bar body, short flared paddles, both sticks on one centre plate."""
    reset()
    half = [(0, .017), (.03, .02), (.046, .036), (.062, .052), (.079, .046), (.082, .02), (.079, -.015), (.066, -.034), (.035, -.036), (0, -.034)]
    h = .034 * M
    slab('Body', outline(half), [(0, .8), (h * .25, .96), (h * .55, 1), (h * .85, .95), (h, .82)], black)
    plate = [(math.cos(a) * .036 * M, math.sin(a) * .017 * M - .004 * M) for a in (2 * math.pi * k / 24 for k in range(24))]
    slab('Plate', plate, [(h - .02, 1), (h + .008, 1)], coal)
    for x in (-.017, .017):
        stick(x, -.004, h + .004, coal, mid)
    rod('Pad', (-.056 * M, h * .9, -.008 * M), (-.056 * M, h + .012, -.008 * M), .0125 * M, coal, 20, .0115 * M)
    # Four plain buttons on an arc, not a diamond.
    for i in range(4):
        a = math.radians(-68 + i * 45)
        x, z = .05 + math.cos(a) * .0135, .001 - math.sin(a) * .0195 - .006
        rod('Buttons', (x * M, h * .88, z * M), (x * M, h + .012, z * M), .0052 * M, mid, 12)
    for s in (-1, 1):
        box('Shoulders', (.034 * M, .012 * M, .014 * M), (s * .055 * M, h * .6, -.035 * M), coal, .01)
    # The lead runs to the ridged console's front port when both stand where the scene puts them.
    tube('Lead', smooth_path([(0, h * .5, -.034 * M), (.04, .03, -.26), (.26, .02, -.28), (.40, .02, -.05), (.47, .02, .30),
                              (.70, .02, .46), (1.12, .03, .47), (1.2, .1, .36), (1.21, .1, .23)]), .014, coal, 6)
    empty('Foot', (0, 0, 0))
    export('game-consoles', 'controller-wired')


def pad_wireless():
    """White wireless pad: two round lobes and a narrow bridge, sticks level with each other."""
    reset()
    half = [(0, .012), (.022, .018), (.034, .038), (.052, .05), (.071, .042), (.079, .016), (.073, -.014), (.052, -.03), (.024, -.024), (0, -.022)]
    h = .04 * M
    slab('Body', outline(half), [(0, .74), (h * .2, .92), (h * .5, 1), (h * .8, .93), (h, .72)], white)
    for x in (-.05, .05):
        rod('Plate', (x * M, h * .9, .001 * M), (x * M, h + .004, .001 * M), .019 * M, pale, 24)
    stick(-.05, .001, h, shade, pale)
    stick(.05, .001, h, shade, pale)
    # Direction bar in the middle, buttons as a short row over the right lobe.
    box('Pad', (.022 * M, .02, .006 * M), (0, h + .002, -.006 * M), shade, .004)
    box('Pad', (.006 * M, .02, .022 * M), (0, h + .002, -.006 * M), shade, .004)
    for i in range(4):
        rod('Buttons', ((.031 + i * .0115) * M, h * .85, (-.0205 + abs(i - 1.5) * .0015) * M), ((.031 + i * .0115) * M, h + .006, (-.0205 + abs(i - 1.5) * .0015) * M), .0045 * M, shade, 12)
    for s in (-1, 1):
        box('Shoulders', (.03 * M, .013 * M, .012 * M), (s * .05 * M, h * .55, -.0285 * M), pale, .012)
    empty('Foot', (0, 0, 0))
    export('game-consoles', 'controller-wireless')


ridged()
waisted()
pad_wired()
pad_wireless()
