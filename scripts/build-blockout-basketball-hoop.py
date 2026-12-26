"""Grey blockouts of the basketball and the wall hoop (docs/room-references/basketball-hoop.md).

The rim is 0.457 m for a 0.24 m ball, both at PROP scale. Hoop origin: back plate middle at the
wall, level with the rim, +Z out of the wall. Ball origin: its centre.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

mid, dark, light = grey(.5), grey(.16), grey(.72)


def ball():
    """A sphere with its eight-panel seams: two great circles and a bowed loop on each side.

    The seams are dark strips here, so the layout can be judged. The final ball presses them in.
    """
    reset()
    radius, half = .41, .0115
    segments, rings = 48, 24
    verts = [(0, radius, 0), (0, -radius, 0)]
    for j in range(1, rings):
        t = math.pi * j / rings
        verts += [(math.sin(t) * math.cos(a) * radius, math.cos(t) * radius, math.sin(t) * math.sin(a) * radius)
                  for a in (2 * math.pi * i / segments for i in range(segments))]
    at = lambda j, i: 2 + (j - 1) * segments + i % segments
    faces = [(0, at(1, i), at(1, i + 1)) for i in range(segments)]
    faces += [(1, at(rings - 1, i + 1), at(rings - 1, i)) for i in range(segments)]
    faces += [(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)) for j in range(1, rings - 1) for i in range(segments)]
    add('Ball', verts, faces, mid, smooth=True)

    def side(a, sign):
        z = sign * (.52 + .2 * math.cos(2 * a))
        r = math.sqrt(1 - z * z)
        return Vector((math.cos(a) * r, math.sin(a) * r, z))

    steps = 72
    for path in (lambda a: Vector((0, math.cos(a), math.sin(a))), lambda a: Vector((math.cos(a), 0, math.sin(a))),
                 lambda a: side(a, 1), lambda a: side(a, -1)):
        strip = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            p = path(a)
            across = p.cross(path(a + .01) - path(a - .01)).normalized() * half
            strip += [(p * radius + across).normalized() * (radius + .0015), (p * radius - across).normalized() * (radius + .0015)]
        add('Channels', strip, [(2 * k, 2 * k + 1, (2 * k + 3) % (2 * steps), (2 * k + 2) % (2 * steps)) for k in range(steps)], dark)
    export('basketball')


def hoop():
    reset()
    rim_r = .457 * PROP / 2                    # 0.781: to the inside edge.
    bar = .017 * PROP / 2                      # 17 mm steel bar.
    board_w, board_h, board_t = .8 * PROP, .56 * PROP, .028 * PROP
    stand = .11                                # Wall to the back of the board.
    face = stand + board_t
    centre = face + .045 * PROP + rim_r        # Real rims stand 0.15 m off; closer keeps it clear of the TV.
    below = .14 * PROP                         # Board below the rim.
    cy = board_h / 2 - below
    loft('Backboard', [rounded_rect(board_w, board_h, .1, stand, 0, cy), rounded_rect(board_w, board_h, .1, face, 0, cy)], light, .02)
    # The shooter's square, as a raised frame: 0.59 x 0.45 m in real life, scaled to this board.
    for size, at in (((.95, .045, .012), (0, .8)), ((.95, .045, .012), (0, .1)), ((.045, .745, .012), (-.4525, .45)), ((.045, .745, .012), (.4525, .45))):
        box('Backboard', size, (*at, face + .004), dark)
    circle = [2 * math.pi * k / 40 for k in range(40)]
    tube('Rim', [(math.cos(a) * (rim_r + bar), 0, centre + math.sin(a) * (rim_r + bar)) for a in circle], bar, dark, 8, True)
    box('Bracket', (.46, .34, .05), (0, -.1, face + .025), dark, .012)
    box('Bracket', (.34, .035, centre - rim_r - face + .03), (0, -.01, (face + centre - rim_r) / 2), dark)
    for s in (-1, 1):
        rod('Bracket', (s * .15, -.22, face + .03), (s * .36, -.02, centre - rim_r * .93), .02, dark, 6)
        box('Bracket', (.1, board_h * .8, stand), (s * .7, cy, stand / 2), mid, .01)
        box('Bracket', (.26, board_h * .9, .03), (s * .7, cy, .015), mid, .01)
    # Net: 12 loops, crossing cords, 0.40 m long, narrowing to just over the ball.
    loops, rows, length = 12, 6, .4 * PROP
    end_r = .41 * 1.12

    def knot(row, k):
        t = row / rows
        r = rim_r + (end_r - rim_r) * (1 - (1 - t) ** 1.7)
        a = 2 * math.pi * (k + (.5 if row % 2 else 0)) / loops
        return (math.cos(a) * r, -bar - t * (length - bar), centre + math.sin(a) * r)

    for row in range(rows):
        for k in range(loops):
            step = 1 if row % 2 else -1
            rod('Net', knot(row, k), knot(row + 1, k), .013, light, 4)
            rod('Net', knot(row, k), knot(row + 1, k + step), .013, light, 4)
    for k in range(loops):
        a = 2 * math.pi * k / loops
        rod('Rim', (math.cos(a) * rim_r, -bar * 2.2, centre + math.sin(a) * rim_r),
            (math.cos(a) * (rim_r + bar), 0, centre + math.sin(a) * (rim_r + bar)), .012, dark, 4)
    empty('RimCenter', (0, 0, centre))
    print(f'RIM inner radius {rim_r:.4f}, centre {centre:.4f} from the wall, board x +-{board_w / 2:.3f} '
          f'y {cy - board_h / 2:.3f}..{cy + board_h / 2:.3f} z {stand:.3f}..{face:.3f}, net bottom {-length:.3f}')
    export('hoop')


ball()
hoop()
