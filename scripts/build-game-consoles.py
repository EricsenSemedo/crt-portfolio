"""Build the two original game consoles, each with its controller.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python \
  scripts/build-game-consoles.py -- black   (or white)

Modelled in real-life metres, written in room units (3.417 to the metre). Y up, +Z front. Top-level nodes `Console` and `Controller`, each with a `Foot`.
docs/room-references/game-consoles.md says how each differs from the real machines of its era.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from play_kit import *

WHICH = sys.argv[sys.argv.index('--') + 1]
PROP = .82 / .24  # The scale the room's small things were laid out at.
METAL, GOLD, PIN = .46, (.50, .36, .13), .55


# ---------------------------------------------------------------- small shared parts
def screw(x, y, z, axis='-z', r=.0024):
    lathe('Details', (x, y, z), [(r, -.001), (r, .0004), (r * .75, .0009), (r * .34, .0009), (r * .28, -.0002)], 8, axis, tones=[.10, .16, .2, .12, .01])


def hole(x, y, w, h, z, depth, r=.0006, corner=2, kind='Dark', out=.02):
    return slab(kind, x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - depth, z + out, r, corner)


def frame(x, y, w, h, z, wall, depth, tone, r=.0008, kind='Details'):
    """A thin metal or plastic liner around an opening."""
    o = lambda g: outline(x - w / 2 + g, x + w / 2 - g, y - h / 2 + g, y + h / 2 - g, max(r - g, .0002), 1, 2 if r > .001 else 1)
    obj = loft(kind, [flat(o(0), z - .0004), flat(o(wall * .3), z + .0003), flat(o(wall), z + .0003), flat(o(wall), z - depth)], caps=False, tones=[tone] * 3 + [tone * .25])
    if max(obj.data.polygons, key=lambda p: abs(p.normal.y) * p.area).normal.y > 0:  # An open shape can come out inside out.
        obj.data.flip_normals()


def usb(x, y, z):
    frame(x, y, .0134, .0060, z, .0006, .005, METAL)
    slab('Details', x - .0054, x + .0054, y + .0001, y + .0019, z - .008, z - .0008, .0002, 0, tone=.05)
    for i in range(4):
        slab('Details', x - .0041 + i * .0024, x - .0031 + i * .0024, y - .0002, y + .0002, z - .007, z - .0013, .0001, 0, tone=GOLD)


def pad_port(x, y, z):
    """Our own nine-pin socket: a keyed lozenge with a five and a four."""
    frame(x, y, .0300, .0112, z, .0011, .007, .10, .0050)
    slab('Details', x - .0115, x + .0115, y - .0024, y + .0024, z - .008, z - .0022, .0022, 2, 0, .028)
    for row, count in ((.00105, 5), (-.00105, 4)):
        for i in range(count):
            lathe('Details', (x + (i - (count - 1) / 2) * .0042, y + row, z), [(.0006, -.003), (.0005, -.0007)], 4, 'z', tone=GOLD)


def rear(build, z):
    """Build facing the viewer at z = 0, then turn it to face the wall."""
    before = {k: len(b) for k, b in parts['Console'].items()}
    cutters = build()
    turn = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(math.pi, 4, 'Y')
    for k, bucket in parts['Console'].items():
        for obj in bucket[before.get(k, 0):]:
            move(obj, turn)
    return cutters


def figure_eight(x, y):
    c = [hole(x, y, .0150, .0085, 0, .008, .0042, 3)]
    frame(x, y, .0150, .0085, 0, .0008, .006, .06, .0042)
    for s in (-1, 1):
        lathe('Details', (x + s * .0034, y, 0), [(.0011, -.008), (.0011, -.0012), (.0006, -.0006)], 6, 'z', tone=PIN)
    return c


def multi_out(x, y):
    c = [hole(x, y, .0250, .0064, 0, .006)]
    frame(x, y, .0250, .0064, 0, .0006, .005, METAL)
    slab('Details', x - .0105, x + .0105, y - .0009, y + .0009, -.006, -.001, .0002, 0, tone=.04)
    for i in range(6):
        slab('Details', x - .0095 + i * .0035, x - .0080 + i * .0035, y + .0008, y + .0012, -.006, -.0015, .0001, 0, tone=GOLD)
    return c


def network(x, y):
    c = [hole(x, y, .0122, .0100, 0, .009)]
    frame(x, y, .0122, .0100, 0, .0008, .007, .30)
    for i in range(4):
        slab('Details', x - .0036 + i * .0021, x - .0028 + i * .0021, y + .0022, y + .0040, -.008, -.0025, .0001, 0, tone=GOLD)
    return c


def optical(x, y):
    c = [hole(x, y, .0086, .0086, 0, .004)]
    frame(x, y, .0086, .0086, 0, .0008, .003, .05)
    slab('Details', x - .0030, x + .0030, y - .0030, y + .0030, -.004, -.0014, .0004, 1, .0003, .11)
    return c


def rating_plate(x, y, w, h):
    slab('Details', x - w / 2, x + w / 2, y - h / 2, y + h / 2, -.001, .0003, .0008, 2, tone=.30)
    for i, share in enumerate((.8, .62, .4)):
        slab('Details', x - w * .43, x - w * .43 + w * .86 * share, y + h * (.28 - i * .19), y + h * (.33 - i * .19), 0, .00042, .0001, 0, tone=.07)


def stick(x, y, z, r=.0096, lift=.0098):
    """Gimbal dome, thin neck and a cupped cap with a knurled edge and four grip pips."""
    lathe('PadRubber', (x, y, z), [(.0110, -.0030), (.0098, .0000), (.0070, .0020), (.0042, .0032), (.0040, lift - .0030)], 16,
          tones=[.25, .5, .7, .6, .35])
    segments, loops = 24, []
    for radius, h, knurl in [(r * .90, lift - .0026, 0), (r, lift - .0012, .035), (r, lift + .0006, .035), (r * .90, lift + .0016, 0),
                             (r * .70, lift + .0005, 0), (r * .30, lift - .0004, 0)]:
        loops.append([(x + math.cos(a) * radius * (1 - knurl * (i % 2)), y + h, z + math.sin(a) * radius * (1 - knurl * (i % 2)))
                      for i, a in ((i, math.tau * i / segments) for i in range(segments))])
    loft('PadRubber', loops, tones=[.5, .8, 1.1, 1.2, .85, .95])
    for i in range(4):
        a = math.tau * (i + .5) / 4
        lathe('PadRubber', (x + math.cos(a) * r * .5, y + lift, z + math.sin(a) * r * .5), [(.0009, -.0010), (.0006, .0008)], 5, tone=1.0)


def seat(x, y, z, r, segments=14):
    """The dark gap a button moves in."""
    make('Dark', [(x + r * math.cos(a), y + .00012, z - r * math.sin(a)) for a in (math.tau * i / segments for i in range(segments))], [tuple(range(segments))], recalc=False)


def cap(x, y, z, r, high, kind='PadTrim', tone=1.0, segments=15):
    lathe(kind, (x, y, z), [(r, -.0004), (r, high - .0009), (r * .90, high - .0001), (r * .55, high + .0003)], segments, tone=tone)


def pill(kind, x, z, w, d, y0, y1, r, tone=1.0, bevel=.0006, turn=0.0, corner=3):
    obj = slab(kind, -w / 2, w / 2, -d / 2, d / 2, y0, y1, r, corner, bevel, tone, 'y')
    return move(obj, Matrix.Translation((x, 0, z)) @ Matrix.Rotation(turn, 4, 'Y'))


def light(kind, x, y, z, w, h):
    slab(kind, x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - .001, z + .0005, min(w, h) * .45, 2)


def under_screws(field, points, tone=.05):
    for x, z in points:
        ys = np.arange(-.03, .05, .0001)
        inside = field(np.stack([np.full_like(ys, x), ys, np.full_like(ys, z)], -1)) < 0
        y = float(ys[np.argmax(inside)])
        lathe('Dark', (x, y, z), [(.0030, .0005), (.0030, -.0001)], 6)
        lathe('Details', (x, y, z), [(.0020, .0004), (.0018, -.0003)], 5, tone=.25)


# ---------------------------------------------------------------- black: a hi-fi slab, about 2000
def black_console():
    use('Console')
    back, front, top, floor = -.100, .100, .0605, .0290

    def section(x, d, bends=5):
        # The top runs over the front like water. d draws the whole face in.
        zb, zf, t = back + d, front - d, top - d
        pts = [(zb, floor), (zb, t - .005), (zb + .0015, t - .0015), (zb + .005, t)]
        r = .021
        pts += [(zf - r * (1 - math.sin(a)), t - r * (1 - math.cos(a)) * .92) for a in (math.radians(90 * i / bends) for i in range(bends + 1))]
        return [(x, y, z) for z, y in pts + [(zf, floor)]]

    def rounded(x0, x1, left, right, r=.0065):
        """A block of the shell between two x: big round on an outside end, fine chamfer at a gap."""
        end = lambda big: [(r * (1 - math.sin(a)), r * (1 - math.cos(a))) for a in (math.radians(90 * i / 4) for i in range(5))] if big else [(.0005, 0), (0, .0005)]
        loops = [section(x0 + along, inset) for along, inset in (sorted(end(left)))]
        return loops + [section(x1 - along, inset) for along, inset in (sorted(end(right), reverse=True))]

    loft('Shell', rounded(-.1450, -.1278, True, False))
    deck = loft('Shell', rounded(.0078, .1450, False, True))
    # Cooling ribs. The grooves are 3 mm deep and go dark at the bottom.
    ribs, x0, x1 = 14, -.1270, .0070
    pitch = (x1 - x0) / ribs
    loops, tones = [], []
    for i in range(ribs):
        a, b = x0 + i * pitch, x0 + i * pitch + pitch * .64
        for x, d, tone in [(a, .0007, .8), (a + .0007, 0, 1.05), (b - .0007, 0, 1.05), (b, .0007, .8), (b + .0002, .0032, .10), (a + pitch - .0002, .0032, .10)]:
            loops.append(section(x, d, 4))
            tones.append(tone)
    loft('Shell', loops[:-2], tones=tones[:-2])

    # The round lid: a hinge tongue at the back, a real gap all the way round, a thumb scoop in front.
    cx, cz, r = .0765, -.0060, .0605

    def lid_loop(g, y, turn=0):
        half, rr = .0185 + g, r + g
        a0 = math.asin(half / rr)
        arc = [(-math.pi / 2 + a0) + (math.tau - 2 * a0) * i / 36 for i in range(37)]
        pts = [(rr * math.cos(a), rr * math.sin(a)) for a in arc]
        pts += [(-half, -.0745 - g + .002), (-half + .002, -.0745 - g), (half - .002, -.0745 - g), (half, -.0745 - g + .002)]
        return [(cx + x, y, cz + z) for x, z in pts]

    ring = lambda g, y0, y1: loft('Dark', [lid_loop(g, y0), lid_loop(g, y1)])
    scoop = lathe('Shell', (cx, top + .0100, cz + r + .0015), [(.0002, -.0125), (.0040, -.0122), (.0080, -.0108), (.0106, -.0085), (.0118, -.0050), (.0118, .004)], 16, tone=.8, solid=True)
    eject = (.1290, .0690)
    cut(deck, [ring(0, top - .0042, top + .01), lathe('Dark', (eject[0], 0, eject[1]), [(.0062, top - .004), (.0062, top + .01)], 24)])
    cut(deck, [scoop])
    lid = loft('Shell', [lid_loop(-.0006, top - .0040), lid_loop(-.0006, top + .0004), lid_loop(-.0009, top + .0011), lid_loop(-.0018, top + .0014)])
    cut(lid, [lathe('Dark', (cx, 0, cz), [(.0478, top), (.0478, top + .01)], 48)])
    lathe('Trim', (cx, top, cz), [(.0472, .0002), (.0471, .0016), (.0462, .0021), (.0300, .0029), (.0142, .0032)], 44)
    lathe('Details', (cx, top, cz), [(.0142, .0030), (.0140, .0037), (.0126, .0037), (.0124, .0030)], 28, tone=.30)
    lathe('Shell', (cx, top, cz), [(.0123, .0032), (.0060, .0030)], 24)
    cap(eject[0], top, eject[1], .0056, .0014, 'Shell', 1.25, 20)

    # Base: tucked in under the shell, so a shadow line runs right round.
    base_plan = lambda g, y: [(x, y, z) for x, z in outline(-.1412 + g, .1412 - g, -.0962 + g, .0962 - g, .0075, 1, 4)]
    base = loft('Shell', [base_plan(.0035, .0040), base_plan(.0008, .0052), base_plan(0, .0068), base_plan(0, .0276)], tones=[.6, .8, .95, .75])
    slab('Dark', -.1380, .1380, -.0930, .0930, .0270, .0296, .006, 2, axis='y')
    y, face = .0163, .0942
    ports = lambda: [hole(x, y, .0300, .0112, face, .0085, .0050, 3) for x in (-.1080, -.0700)] + [hole(x, y, .0134, .0060, face, .0085, 0, 0) for x in (-.0350, -.0150)] + \
        [hole(.0110 + i * .0058, y, .0030, .0116, face, .0060, .0014, 1) for i in range(11)] + [lathe('Dark', (.1190, y, face), [(.0074, -.006), (.0074, .02)], 24, 'z')]
    cut(base, [slab('Shell', -.1340, .1340, .0076, .0250, .0925, .12, .0022, 3)])
    cut(base, [slab('Dark', -.1300, .1310, .0092, .0234, .0850, .12, 0, 0)])
    fascia = slab('Trim', -.1335, .1335, .0081, .0245, .0915, face, .0018, 3, .0005)
    cut(fascia, ports())
    for x in (-.1080, -.0700):
        pad_port(x, y, face)
    for x in (-.0350, -.0150):
        usb(x, y, face)
    lathe('Details', (.1190, y, face), [(.0074, .0002), (.0072, .0009), (.0066, .0009), (.0065, -.003)], 24, 'z', tone=.26)
    lathe('Trim', (.1190, y, face), [(.0061, -.003), (.0061, .0010), (.0055, .0016), (.0025, .0011)], 24, 'z', tone=2.2)
    light('PowerLight', .1040, y + .0022, face, .0060, .0016)
    light('DriveLight', .1040, y - .0022, face, .0060, .0016)

    sides = [slab('Dark', s * .1410 - .006, s * .1410 + .006, .0100, .0236, -.0610 + i * .0088, -.0576 + i * .0088, 0, 0) for s in (-1, 1) for i in range(14)]
    cut(base, sides)

    def sockets():
        rating_plate(-.030, .0163, .034, .013)
        for x in (-.136, .136):
            screw(x, .0215, 0, 'z')
        vents = [hole(.066 + i * .0050, .0163, .0026, .0130, 0, .008, 0, 0) for i in range(13)]
        return figure_eight(-.1130, .0160) + multi_out(-.0750, .0160) + optical(.0060, .0160) + network(.0260, .0160) + [hole(.0450, .0160, .0134, .0060, 0, .0085)] + vents + (usb(.0450, .0160, 0) or [])
    cut(base, rear(sockets, -.0962))
    for x in (-.118, .118):
        for z in (-.074, .074):
            lathe('PadRubber', (x, 0, z), [(.0088, 0), (.0092, .0050)], 12, tone=.7)
    anchor('Foot')


def black_pad():
    use('Controller', (-.2620, 0, .0120))
    px, pz = .0530, -.0080

    def shape(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        f = f_box(q, (0, .0215, -.0070), (.050, .0118, .0215), .0095)
        f = smin(f, f_box(q, (0, .0210, .0080), (.0350, .0112, .0190), .0095), .010)
        f = smin(f, f_puck(q, (px, .0218, pz), .0265, .0130, .0095), .009)
        return smin(f, f_cone(q, (.0580, .0200, .0060), (.0705, .0142, .0580), .0165, .0122), .013)

    bumper = lambda p, g: f_box(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1), (px, .0278, -.0370), (.0175 + g, .0044 + g, .0125 + g), .0022)
    trigger = lambda p, g: f_box(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1), (px, .0152, -.0390), (.0160 + g, .0052 + g, .0125 + g), .0024)
    deck = height(shape, px, pz)
    plate_y = height(shape, 0, .008)
    oval = lambda g: [((.0335 + g) * math.cos(a) , .0090 + (.0150 + g) * math.sin(a)) for a in (math.tau * i / 36 for i in range(36))]

    def body(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        f = shape(p)
        f = smax(f, -f_puck(q, (px, deck + .0085, pz), .0165, .0100, .0010), .0028)  # Dishes under the pad and buttons.
        e = (np.hypot(p[..., 0] / .0355, (p[..., 2] - .0090) / .0170) - 1) * .0170
        f = smax(f, -smax(e, plate_y - .0010 - p[..., 1], .001), .0028)
        return smax(smax(f, -bumper(p, .0006), .0006), -trigger(p, .0006), .0006)

    soft('PadShell', body, (-.088, -.002, -.040), (.088, .042, .074), 1490, .0008, split=.0217)
    for s in (-1, 1):
        lo, hi = sorted((s * .033, s * .073))
        soft('PadShell', lambda p: smax(shape(p) - .0012, bumper(p, 0), .0016), (lo, .021, -.042), (hi, .035, -.022), 130, .0006, tone=.86)
        soft('PadShell', lambda p: smax(shape(p) - .0052, trigger(p, 0), .0022), (lo, .008, -.046), (hi, .022, -.022), 150, .0006, tone=.80)

    plate = loft('PadTrim', [[(x, y, z) for x, z in oval(g)] for g, y in [(0, plate_y - .0030), (0, plate_y - .0002), (-.0009, plate_y + .0004)]])
    cut(plate, [lathe('Dark', (s * .0175, 0, .0100), [(.0125, plate_y - .0020), (.0125, plate_y + .01)], 24) for s in (-1, 1)])
    for s in (-1, 1):
        lathe('Details', (s * .0175, plate_y, .0100), [(.0125, -.001), (.0127, .0012), (.0135, .0010), (.0137, .0005)], 24, tones=[.06, .16, .14, .08])
        stick(s * .0175, plate_y - .0002, .0100)
    # Left: a round rocker with a raised cross. Right: four plain buttons, set on a lean.
    dish = deck - .0015
    seat(-px, dish, pz, .0146, 28)
    lathe('PadTrim', (-px, dish, pz), [(.0138, 0), (.0137, .0026), (.0130, .0031), (.0060, .0021)], 24, tone=1.6)
    for turn in (0, math.pi / 2):
        arm = slab('PadTrim', -.0126, .0126, -.0032, .0032, dish + .0010, dish + .0043, .0010, 1, .0007, 2.0, 'y')
        move(arm, Matrix.Translation((-px, 0, pz)) @ Matrix.Rotation(turn, 4, 'Y'))
    for i in range(4):
        a = math.radians(18 + 90 * i)
        x, z = px + math.cos(a) * .0093, pz + math.sin(a) * .0093
        seat(x, dish, z, .0056)
        cap(x, dish, z, .0050, .0040, tone=2.4)
    bar = height(shape, .010, -.0190)
    for x, w, tone in ((-.0165, .0095, 1.8), (.0165, .0095, 1.8), (0, .0070, 2.6)):
        pill('Dark', x, -.0165, w + .0011, .0049, bar - .002, bar + .0001, .0024, bevel=0)
        pill('PadTrim', x, -.0165, w, .0038, bar - .001, bar + .0012, .0019, tone)
    under_screws(shape, [(-.066, .038), (.066, .038)])

    # Moulded lead: ribbed strain relief, round the pad, and plugged in to the console's left port.
    relief = [(0, .0215, -.0250 - i * .0022) for i in range(9)]
    tube('PadRubber', relief, [.0047, .0047] + [(.0046 - i * .0002) * (1 if i % 2 else .74) for i in range(7)], 8, .8)
    port = Vector((-.1080, .0163, .0942)) - Vector(offsets['Controller'])
    end = port + Vector((0, 0, .0235))
    lead = thin(spline([(0, .0215, -.0420), (.0040, .0170, -.0530), (.0200, .0070, -.0660), (.0480, .0023, -.0700), (.0820, .0023, -.0600), (.0990, .0023, -.0330),
                        (.0960, .0023, .0020), (.0890, .0023, .0350), (.0930, .0023, .0700), (.1080, .0030, .1020), (.1280, .0080, .1250),
                        (port.x - .0070, .0140, .1270), (port.x - .0010, .0160, end.z + .0100), tuple(end)], 8), .00025)
    tube('PadRubber', lead, .0022, 6, .75)
    turn = Matrix.Translation(end) @ Matrix.Rotation(math.pi, 4, 'Y')
    before = {k: len(v) for k, v in parts['Controller'].items()}
    slab('PadTrim', -.0125, .0125, -.0056, .0056, .0020, .0230, .0045, 3, .0010, 1.5)
    lathe('PadRubber', (0, 0, 0), [(.0032, -.0070), (.0042, -.0040), (.0036, -.0030), (.0050, .0022)], 8, 'z', tone=.8)
    frame(0, 0, .0215, .0082, .0290, .0007, .006, METAL, .0036)
    slab('Details', -.0107, .0107, -.0041, .0041, .0220, .0281, .0035, 2, tone=METAL)
    for i in range(5):
        slab('PadTrim', -.0090 + i * .0040, -.0074 + i * .0040, .0050, .0062, .0060, .0170, 0, 0, tone=1.1)
    for k, bucket in parts['Controller'].items():
        for obj in bucket[before.get(k, 0):]:
            move(obj, turn)
    anchor('Foot')


# ---------------------------------------------------------------- white: one pinched wave, about 2005
def white_console():
    use('Console')
    W, H, D, lift, waist = .150, .0800, .2250, .0050, -.0480

    def section(x, d=0.0, seam=True):
        near = math.exp(-((x - waist) / .034) ** 2)
        lean = 1 + .05 * (x / W)  # A little taller toward the long end.
        h, half = H * lean * (1 - .235 * near), D / 2 * (1 - .115 * near)
        y0, y1, zz, r = lift + d, lift + h - d, half - d, .0150 - d * .4
        ring = outline(-zz, zz, y0, y1, r, 1, 5)  # (z, y): starts bottom front, goes up the front.
        if seam:  # The two half shells meet in a fine groove, front and back.
            ys = lift + .0300 - .0040 * near
            groove = [(0, -.0011), (.0014, -.0007), (.0014, .0007), (0, .0011)]
            ring = ring[:6] + [(zz - a, ys + b) for a, b in groove] + ring[6:18] + [(-zz + a, ys - b) for a, b in groove] + ring[18:]
        return [(x, y, z) for z, y in ring]

    count = len(section(0))
    seam_tones = [.30 if i in (7, 8, 23, 24) else 1.0 for i in range(count)]

    def half_shell(xs, left, right, r=.0110):
        loops = [section(xs[0] + a, b) for a, b in left] + [section(x) for x in xs[1:-1]] + [section(xs[-1] - a, b) for a, b in reversed(right)]
        obj = loft('Shell', loops)
        for i, item in enumerate(obj.data.color_attributes['Color'].data):
            t = seam_tones[i % count]
            item.color = (t, t, t, 1)
        return obj

    big = [(.0110 * (1 - math.sin(a)), .0110 * (1 - math.cos(a))) for a in (math.radians(90 * i / 5) for i in range(5, -1, -1))][::-1]
    big = sorted(((r1, r2) for r1, r2 in big), key=lambda t: t[0])
    fine = [(0, .0009), (.0009, 0)]
    long_end = half_shell([-.0350, -.026, -.016, -.006, .006, .022, .060, .100, W], fine, big)
    short_end = half_shell([-W, -.128, -.112, -.098, -.086, -.076, -.068, -.0610], big, fine)
    collar = loft('Trim', [section(x, .0032, False) for x in (-.0650, -.0600, -.0540, -.0480, -.0420, -.0360, -.0310)])
    # The collar breathes: slots over the top and down the front and back.
    slots = [slab('Dark', -.0565, -.0395, -.0780 + i * .0120, -.0735 + i * .0120, .0590, .09, .0016, 1, axis='y') for i in range(14)]
    slots += [slab('Dark', -.0565, -.0395, .0200 + i * .0100, .0242 + i * .0100, .0925, .12, .0016, 1) for i in range(4)]
    cut(collar, slots)

    face = D / 2
    # Disc tray with its cut line, and a smoked panel of ports below.
    x0, x1, ty = .0130, .1350, .0600
    tray = lambda g: hole((x0 + x1) / 2, ty, x1 - x0 + g, .0140 + g, face, .0060, .0030, 3)
    panel = lambda: hole(.0740, .0195, .1220, .0136, face, .0030, .0040, 4, 'Shell')
    openings = lambda: [hole(x, .0195, .0134, .0060, face, .0110) for x in (.0260, .0450)] + [hole(.0790, .0195, .0290, .0040, face, .0110)]
    cut(long_end, [tray(0)])
    cut(long_end, [panel()])
    cut(long_end, openings())
    slab('Shell', x0 + .0006, x1 - .0006, ty - .0064, ty + .0064, face - .006, face + .0006, .0026, 3, .0007)
    slab('Trim', x0 + .0050, x1 - .0150, ty - .0052, ty - .0040, face, face + .0009, .0005, 2, .0003)
    smoked = slab('Trim', .0136, .1344, .0133, .0257, face - .0050, face - .0014, .0034, 4, .0005)
    cut(smoked, openings())
    for x in (.0260, .0450):
        usb(x, .0195, face - .0014)
    frame(.0790, .0195, .0290, .0040, face - .0014, .0005, .005, .22)
    for i in range(9):  # Memory slot: a row of gold contacts deep inside.
        slab('Details', .0680 + i * .0026, .0692 + i * .0026, .0188, .0194, face - .011, face - .0040, .0001, 0, tone=GOLD)
    lathe('Details', (.1140, .0195, face - .0014), [(.0036, 0), (.0036, .0006), (.0032, .0010), (.0010, .0008)], 18, 'z', tone=.55)
    light('DriveLight', .1262, ty, face + .0006, .0022, .0060)
    # Power button on the short end: a dished disc in a bright ring, with a light bar beside it.
    bx, by, bz = -.1090, .0420, face - .0024
    hold = [lathe('Dark', (bx, by, bz), [(.0134, -.006), (.0134, .02)], 40, 'z')]
    cut(short_end, hold)
    lathe('Details', (bx, by, face), [(.0134, -.006), (.0134, .0004), (.0130, .0010), (.0119, .0010), (.0116, .0002), (.0116, -.006)], 40, 'z', tone=.52)
    lathe('Shell', (bx, by, face), [(.0112, -.006), (.0112, .0004), (.0104, .0014), (.0080, .0010), (.0040, .0002), (.0012, 0)], 36, 'z')
    light('PowerLight', -.1330, by, face - .0002, .0022, .0170)

    ends = [move(slab('Dark', -.0019, .0019, -.0062, .0062, -.007, .007, 0, 0), Matrix.Translation((W, .0270 + row * .0185, -.066 + i * .0132))
                 @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(-.42, 4, 'Z')) for row in range(3) for i in range(11)]
    cut(long_end, ends)
    ends = [move(slab('Dark', -.0019, .0019, -.0062, .0062, -.007, .007, 0, 0), Matrix.Translation((-W, .0270 + row * .0185, -.066 + i * .0132))
                 @ Matrix.Rotation(-math.pi / 2, 4, 'Y') @ Matrix.Rotation(.42, 4, 'Z')) for row in range(2) for i in range(11)]
    cut(short_end, ends)

    def back_long():
        for x in (-.1350, -.0100):
            screw(x, .0640, 0, 'z', .0030)
        rating_plate(-.0480, .0600, .044, .016)
        fan = []
        for ring in range(3):
            for i in range(5):
                a = [math.tau * (i + t) / 5 + ring * .2 for t in (.07, .36, .64, .93)]
                r0, r1 = .0080 + ring * .0062, .0119 + ring * .0062
                loop = [(-.1130 + math.cos(v) * r1, .0400 + math.sin(v) * r1) for v in a] + [(-.1130 + math.cos(v) * r0, .0400 + math.sin(v) * r0) for v in reversed(a)]
                fan.append(loft('Dark', [flat(loop, -.007), flat(loop, .01)]))
        usb(-.0125, .0190, 0)
        return figure_eight(-.0775, .0190) + multi_out(-.0510, .0190) + network(-.0275, .0190) + [hole(-.0125, .0190, .0134, .0060, 0, .0085)] + fan
    cut(long_end, rear(back_long, -face))
    for x in (-.118, .118):
        for z in (-.080, .080):
            pill('PadRubber', x, z, .034, .010, 0, .0065, .0048, .6, 0)
    anchor('Foot')


def white_pad():
    use('Controller', (0, 0, .190))
    sx, sz = .0500, -.0100

    def shape(p):
        q = np.stack([np.abs(p[..., 0]), (p[..., 1] - .0230) * 1.12 + .0230, p[..., 2]], -1)
        f = f_box(q, (0, .0225, -.0060), (.040, .0150, .0230), .0130)
        f = smin(f, f_cone(q, (.0480, .0230, -.0070), (.0560, .0215, .0120), .0258, .0225), .013)
        f = smin(f, f_cone(q, (.0560, .0215, .0120), (.0680, .0160, .0530), .0210, .0136), .012)
        return smax(f, p[..., 1] - .0385 - .02 * np.abs(p[..., 2] + .005), .008)

    mirror = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    bumper = lambda p, g: f_box(mirror(p), (.0500, .0312, -.0350), (.0215 + g, .0046 + g, .0150 + g), .0024)
    trigger = lambda p, g: f_box(mirror(p), (.0520, .0170, -.0400), (.0110 + g, .0084 + g, .0170 + g), .0040)
    hook = lambda p: smin(f_box(mirror(p), (.0520, .0180, -.0330), (.0110, .0074, .0120), .0040), f_box(mirror(p), (.0520, .0128, -.0440), (.0104, .0078, .0052), .0040), .008)
    well = height(shape, sx, sz)
    low = height(shape, .0235, .0135)

    def body(p):
        q = mirror(p)
        f = shape(p)
        f = smax(f, -f_cone(q, (sx, well + .0110, sz), (sx, well + .0300, sz), .0170, .0300), .0030)  # Bowls round the sticks.
        f = smax(f, -f_puck(q, (sx, well - .0010, sz), .0130, .0060, .0010), .0008)
        f = smax(f, .0500 - np.linalg.norm(q - np.array((.0235, low + .0488, .0135)), axis=-1), .0025)  # Shallow thumb dishes.
        return smax(smax(f, -bumper(p, .0006), .0006), -trigger(p, .0010), .0006)

    soft('PadShell', body, (-.088, -.004, -.044), (.088, .046, .076), 1590, .0008, split=.0238)
    for s in (-1, 1):
        lo, hi = sorted((s * .026, s * .074))
        soft('PadTrim', lambda p: smax(shape(p) - .0010, bumper(p, 0), .0018), (lo, .024, -.044), (hi, .040, -.018), 160, .0007, tone=1.0)
        soft('PadTrim', hook, (lo, .002, -.058), (hi, .030, -.018), 230, .0007, tone=1.0)
        lathe('Dark', (s * sx, well, sz), [(.0132, -.0060), (.0130, -.0050)], 20)
        lathe('Details', (s * sx, well, sz), [(.0124, -.0060), (.0124, -.0018), (.0130, -.0004), (.0142, -.0004), (.0148, -.0020), (.0148, -.0050)], 28, tones=[.06, .20, .34, .30, .20, .08])
        stick(s * sx, well - .0050, sz, .0098, .0118)
    # Cross at the left, four plain buttons at the right, both inboard of the sticks.
    dish = low - .0004
    cross = []
    a, b = .0036, .0118
    plus = [(a, a), (a, b), (-a, b), (-a, a), (-b, a), (-b, -a), (-a, -a), (-a, -b), (a, -b), (a, -a), (b, -a), (b, a)]
    hole_at = [(-.0235 + x + math.copysign(.0006, x), dish + .0009, .0135 + z + math.copysign(.0006, z)) for x, z in plus]
    make('Dark', hole_at[::-1], [tuple(range(12))], recalc=False)
    for g, y in [(0, -.0005), (0, .0032), (.0007, .0041)]:
        cross.append([(-.0235 + x - math.copysign(g, x), dish + y + (.0006 if max(abs(x), abs(z)) == b else 0), .0135 + z - math.copysign(g, z)) for x, z in plus])
    loft('PadRubber', cross, tones=[.8, 1.1, 1.3])
    lathe('PadRubber', (-.0235, dish, .0135), [(.0028, .0040), (.0026, .0036), (.0010, .0032)], 14, tone=.8)
    for i in range(4):
        t = math.tau * i / 4
        x, z = .0235 + math.cos(t) * .0088, .0135 + math.sin(t) * .0088
        seat(x, dish, z, .0053)
        cap(x, dish, z, .0047, .0042, tone=1.0)
    top = height(shape, .012, -.0130)
    for x, w, tone in ((-.0130, .0080, .8), (.0130, .0080, .8)):
        pill('Dark', x, -.0130, w + .0011, .0049, top - .002, top + .0001, .0024, bevel=0)
        pill('PadTrim', x, -.0130, w, .0038, top - .001, top + .0012, .0019, tone)
    ring = height(shape, 0, -.0130)
    lathe('Details', (0, ring, -.0130), [(.0062, -.001), (.0062, .0004), (.0058, .0007), (.0051, .0007), (.0050, -.0002)], 24, tone=.5)
    cap(0, ring, -.0130, .0048, .0008, tone=1.0, segments=24)
    under_screws(shape, [(-.064, .040), (.064, .040)])
    anchor('Foot')


def level_pad():
    """Rest the controller on y = 0, whatever the soft shapes came to."""
    objs = [o for bucket in parts['Controller'].values() for o in bucket]
    low = min(v.co.z for o in objs for v in o.data.vertices)
    for o in objs:
        for v in o.data.vertices:
            v.co.z -= low
    print('PAD lifted', round(-low, 5))


start()
black = WHICH == 'black'
(black_console if black else white_console)()
(black_pad if black else white_pad)()
level_pad()

shell = dict(name='Shell plastic', color=(.030, .0305, .034) if black else (.80, .79, .765), rough=.62 if black else .50, tile=.2,
             rough_map='handling', normal_map=('grain', .45 if black else .20, 6), wear=(.24, .05, .30, (1.0, .95, .86)) if black else (.10, .02, .34, (1.0, .93, .80)),
             hidden=(.0290, .0040) if black else (.0050,))
trim = dict(name='Gloss trim', color=(.0075, .0075, .009) if black else (.060, .064, .072), rough=.42 if black else .55, rough_map='prints',
            wear=(.24, .06, .2, (1, .95, .88)), angle=62)
trim['tile'] = .2
plain = {k: v for k, v in trim.items() if k not in ('tile', 'rough_map')} | dict(name='Gloss buttons', rough=.17 if black else .24)
rubber = dict(name='Rubber', color=(.017, .017, .018) if black else (.085, .088, .096), rough=.78, angle=80)
detail = dict(name='Details', color=(1, 1, 1), rough=.36, metal=.35, angle=100)
dark = dict(name='Dark', color=(.0025, .0025, .003), rough=.95, angle=180, colors=False)
glow = lambda name, rgb: dict(name=name, color=tuple(c * .25 for c in rgb), rough=.3, glow=rgb, colors=False)
specs = {'Shell': shell, 'Trim': trim if black else plain, 'Dark': dark, 'Details': detail, 'PadShell': shell, 'PadTrim': plain, 'PadRubber': rubber,
         'PowerLight': glow('Power light', (1, .10, .02) if black else (.45, .85, 1)), 'DriveLight': glow('Drive light', (1, .55, .06))}
name = f'console-{WHICH}'
write(f'public/models/{name}/{name}.glb', specs, {'handling': handling_map(256), 'prints': handling_map(256, True), 'grain': grain_map()}, 14000, 130, scale=PROP)
