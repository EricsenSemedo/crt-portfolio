"""Shared helpers for the play set: build-console-black/white.py, build-basketball.py, build-hoop.py.

Models are written in Y up, +Z to the viewer. One material per mesh. The GLB is written here and not
by Blender's exporter, because 8-bit colours and packed normals make the files about a third smaller.
Meshopt comes from the library inside Blender, so nothing is downloaded.
"""
import ctypes
import json
import math
import os
from pathlib import Path
import struct
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
if os.name == 'nt':  # Stay out of the way of whoever is using the PC.
    ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)

parts = {}    # node -> kind -> objects
offsets = {}  # node -> position in the file
anchors = []  # (name, node, position)
here = None


def start():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def use(node, offset=(0, 0, 0)):
    """Everything made after this belongs to one top-level node."""
    global here
    here = node
    parts.setdefault(node, {})
    offsets[node] = offset


def anchor(name, position=(0, 0, 0), node=None):
    anchors.append((name, node or here, tuple(position)))


def blender(x, y, z):
    return (x, -z, y)


# ---------------------------------------------------------------- mesh helpers
def make(kind, vertices, faces, tone=1.0, recalc=True, drop=None):
    """tone: one grey, one RGB, or a list with either per vertex. It multiplies the material colour."""
    mesh = bpy.data.meshes.new(kind)
    mesh.from_pydata([blender(*v) for v in vertices], [], faces)
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if drop is not None:  # A cap nobody can see: it only helps to find the outside.
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[drop]], context='FACES_ONLY')
        bm.to_mesh(mesh)
        bm.free()
    material = bpy.data.materials.get(kind) or bpy.data.materials.new(kind)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(kind, mesh)
    bpy.context.scene.collection.objects.link(obj)
    tones = tone if isinstance(tone, list) else [tone] * len(vertices)
    layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for item, t in zip(layer.data, tones):
        item.color = (*t, 1) if isinstance(t, tuple) else (t, t, t, 1)
    parts[here].setdefault(kind, []).append(obj)
    return obj


def outline(x0, x1, y0, y1, r, side=1, corner=4):
    """Rounded rectangle, anticlockwise from the bottom right corner."""
    if not corner:
        return [(x1, y0), (x1, y1), (x0, y1), (x0, y0)]
    r = max(min(r, (x1 - x0) / 2 - 1e-5, (y1 - y0) / 2 - 1e-5), 1e-5)
    arcs = []
    for cx, cy, sx, sy, begin in [(x1, y0, -1, 1, -90), (x1, y1, -1, -1, 0), (x0, y1, 1, -1, 90), (x0, y0, 1, 1, 180)]:
        arcs.append([(cx + sx * r + r * math.cos(math.radians(begin + 90 * i / corner)),
                      cy + sy * r + r * math.sin(math.radians(begin + 90 * i / corner))) for i in range(corner + 1)])
    points = []
    for i, arc in enumerate(arcs):
        points += arc
        a, b = arc[-1], arcs[(i + 1) % 4][0]
        points += [(a[0] + (b[0] - a[0]) * j / side, a[1] + (b[1] - a[1]) * j / side) for j in range(1, side)]
    return points


def loft(kind, loops, caps=True, closed=False, tones=None):
    """caps: True, False, or 'far' for the last loop only."""
    count = len(loops[0])
    vertices = [v for loop in loops for v in loop]
    faces = []
    for i in range(len(loops) if closed else len(loops) - 1):
        a, b = i * count, (i + 1) % len(loops) * count
        faces += [(a + j, a + (j + 1) % count, b + (j + 1) % count, b + j) for j in range(count)]
    if caps and not closed:
        faces += [tuple(range(count)), tuple(range(len(vertices) - count, len(vertices)))]
    return make(kind, vertices, faces, [t for t in tones for _ in range(count)] if tones else 1.0,
                drop=len(faces) - 2 if caps == 'far' else None)


def flat(points, z):
    return [(x, y, z) for x, y in points]


def plan(points, y):
    return [(x, y, -z) for x, z in points]


def slab(kind, x0, x1, y0, y1, z0, z1, r=.001, corner=2, bevel=0.0, tone=1.0, axis='z'):
    """Rounded rectangle pushed along one axis, with its far edge (z1) rounded over.

    axis 'z': faces the viewer. 'y': x and z are the plan, so y0, y1 are then the z range and z0, z1 heights.
    """
    grow = lambda d: outline(x0 + d, x1 - d, y0 + d, y1 - d, max(r - d, .0002), 1, corner)
    steps = [(0, z0)] + ([(0, z1 - bevel), (bevel * .3, z1 - bevel * .3)] if bevel else []) + [(bevel, z1)]
    place = flat if axis == 'z' else (lambda p, h: [(x, h, z) for x, z in p])
    return loft(kind, [place(grow(d), z) for d, z in steps], 'far' if kind in ('Details', 'PowerLight', 'DriveLight', 'PadTrim') else True, tones=[tone] * len(steps))


def lathe(kind, centre, profile, segments=16, axis='y', tones=None, tone=1.0, turn=0, solid=False):
    """profile: (radius, height) pairs along the axis ('y' up, 'z' front, '-z' back, 'x', '-x')."""
    cx, cy, cz = centre
    loops = []
    for r, h in profile:
        ring = [(r * math.cos(math.tau * i / segments + turn), r * math.sin(math.tau * i / segments + turn)) for i in range(segments)]
        loops.append([{'y': (cx + a, cy + h, cz + b), 'z': (cx + a, cy + b, cz + h), '-z': (cx + a, cy + b, cz - h),
                       'x': (cx + h, cy + a, cz + b), '-x': (cx - h, cy + a, cz + b)}[axis] for a, b in ring])
    return loft(kind, loops, 'far' if kind != 'Dark' and not solid else True, tones=tones or [tone] * len(profile))


def tube(kind, points, radius, sides=6, tone=1.0, closed=False):
    points = [Vector(p) for p in points]
    count, rings, ref = len(points), [], None
    for i, p in enumerate(points):
        ahead = points[(i + 1) % count] if closed or i < count - 1 else p
        behind = points[i - 1] if closed or i else p
        axis = (ahead - behind).normalized()
        if ref is None:
            ref = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
        ref = (ref - axis * ref.dot(axis)).normalized()
        up = axis.cross(ref)
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        rings.append([tuple(p + ref * math.cos(a) * r + up * math.sin(a) * r) for a in (math.tau * k / sides for k in range(sides))])
    return loft(kind, rings, closed=closed, tones=[tone] * count)


def spline(points, steps=5):
    points = [Vector(p) for p in points]
    ends = [points[0] * 2 - points[1]] + points + [points[-1] * 2 - points[-2]]
    out = []
    for i in range(1, len(ends) - 2):
        a, b, c, d = ends[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [points[-1]]


def thin(points, slack):
    """Drop points that a straight line already covers."""
    kept, i = [points[0]], 0
    while i < len(points) - 1:
        j = i + 1
        while j + 1 < len(points):
            a, b = Vector(points[i]), Vector(points[j + 1])
            d = (b - a).normalized()
            if max(((Vector(p) - a) - d * (Vector(p) - a).dot(d)).length for p in points[i + 1:j + 1]) > slack:
                break
            j += 1
        kept.append(points[j])
        i = j
    return kept


def move(obj, matrix):
    """matrix works in our Y-up axes."""
    basis = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    obj.data.transform(basis @ matrix @ basis.inverted())
    return obj


def cut(target, cutters):
    """Boolean difference. Cut walls keep the cutter's kind; Dark ones become the Dark mesh later."""
    for cutter in cutters:
        for kinds in parts.values():
            for bucket in kinds.values():
                if cutter in bucket:
                    bucket.remove(cutter)
    bpy.ops.object.select_all(action='DESELECT')
    for cutter in cutters:
        cutter.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    if len(cutters) > 1:
        bpy.ops.object.join()
    cutter = bpy.context.view_layer.objects.active
    modifier = target.modifiers.new('Cut', 'BOOLEAN')
    modifier.object, modifier.operation, modifier.solver = cutter, 'DIFFERENCE', 'EXACT'
    modifier.material_mode = 'TRANSFER'
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter)
    for item in target.data.color_attributes['Color'].data:  # The boolean leaves new points black.
        if sum(item.color[:3]) < .003:
            item.color = (.86, .86, .86, 1)
    return target


# ---------------------------------------------------------------- soft shapes, from distance fields
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def f_box(p, centre, half, r):
    q = np.abs(p - np.array(centre)) - (np.array(half) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - r


def f_cone(p, a, b, ra, rb):
    """A capsule that changes radius along the way."""
    a, b = np.array(a), np.array(b)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)


def f_puck(p, centre, r, half, soft):
    d = p - np.array(centre)
    q = np.stack([np.hypot(d[..., 0], d[..., 2]) - (r - soft), np.abs(d[..., 1]) - (half - soft)], -1)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - soft


def gradient(field, p, e=.0003):
    g = np.stack([field(p + np.eye(3)[i] * e) - field(p - np.eye(3)[i] * e) for i in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def height(field, x, z, top=.08):
    """Where a line straight down first meets the shape."""
    ys = np.arange(top, -.03, -.0001)
    inside = field(np.stack([np.full_like(ys, x), ys, np.full_like(ys, z)], -1)) < 0
    return float(ys[np.argmax(inside)])


def edge_use(mesh):
    use = {}
    for polygon in mesh.polygons:
        for key in polygon.edge_keys:
            use[key] = use.get(key, 0) + 1
    return use


def soft(kind, field, low, high, triangles, step=.0009, split=None, gap=.0007, tone=1.0):
    """Mesh a distance field: surface nets, then fewer triangles, then exact normals from the field.

    split: a height to part the shell at, with a real gap and a dark return on both sides.
    """
    axes = [np.arange(a, b + step, step) for a, b in zip(low, high)]
    value = field(np.stack(np.meshgrid(*axes, indexing='ij'), -1))
    inside = value < 0
    shape = np.array(value.shape)
    total, count = np.zeros((*(shape - 1), 3)), np.zeros(shape - 1)
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    at = lambda c: tuple(slice(c[i], shape[i] - 1 + c[i]) for i in range(3))
    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = tuple(1 if i == axis else a[i] for i in range(3))
            va, vb = value[at(a)], value[at(b)]
            crosses = (va < 0) != (vb < 0)
            t = np.where(crosses, va / np.where(crosses, va - vb, 1), 0)
            for i in range(3):
                total[..., i] += np.where(crosses, a[i] + (t if i == axis else 0), 0)
            count += crosses
    cells = np.argwhere(count > 0)
    index = np.full(count.shape, -1)
    index[tuple(cells.T)] = np.arange(len(cells))
    points = (cells + total[tuple(cells.T)] / count[tuple(cells.T)][:, None]) * step + np.array([a[0] for a in axes])
    faces = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        cut_at = [slice(1, -1)] * 3
        cut_at[axis] = slice(0, -1)
        ahead = [slice(1, -1)] * 3
        ahead[axis] = slice(1, None)
        first, second = inside[tuple(cut_at)], inside[tuple(ahead)]
        for flip, found in ((False, first & ~second), (True, ~first & second)):
            c = np.argwhere(found)
            c[:, u] += 1
            c[:, v] += 1
            du, dv = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
            quad = [index[tuple((c - o).T)] for o in (du + dv, dv, du * 0, du)]
            faces.append(np.stack(quad[::-1] if flip else quad, -1))
    faces = np.concatenate(faces)

    def settle(p, rounds=2):
        for _ in range(rounds):
            p = p - gradient(field, p) * field(p)[:, None] * .9
        return p

    obj = make(kind, [tuple(p) for p in points], [tuple(int(i) for i in f) for f in faces], tone, recalc=False)
    mesh = obj.data

    def reduce(target, count):
        temp = bpy.data.objects.new('reduce', target)
        bpy.context.scene.collection.objects.link(temp)
        bpy.context.view_layer.objects.active = temp
        modifier = temp.modifiers.new('Fewer', 'DECIMATE')
        modifier.ratio = min(count / sum(len(p.vertices) - 2 for p in target.polygons), 1)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        result = temp.data
        bpy.data.objects.remove(temp)
        rim = {i for key, n in edge_use(result).items() if n == 1 for i in key}
        inner = [v for v in result.vertices if v.index not in rim]
        co = settle(np.array([(v.co.x, v.co.z, -v.co.y) for v in inner]), 1)
        for v, p in zip(inner, co):
            v.co = blender(*p)
        return result

    lips = 0
    if split is None:
        obj.data = bpy.data.meshes.new('reduced')
        obj.data = mesh = reduce(mesh, triangles)
    else:
        merged = bmesh.new()
        for side, share in ((1, .72), (-1, .28)):  # The underside needs far fewer.
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6,
                                   plane_co=(0, 0, split + side * gap / 2), plane_no=(0, 0, side), clear_inner=True)
            half = bpy.data.meshes.new('half')
            bm.to_mesh(half)
            bm.free()
            merged.from_mesh(reduce(half, triangles * share))
        layer = merged.verts.layers.float_color['Color']
        edges = [e for e in merged.edges if e.is_boundary]
        ring = {v for e in edges for v in e.verts}
        inner, deep = {}, {}
        for v in ring:
            n = gradient(field, np.array([[v.co.x, v.co.z, -v.co.y]]))[0]
            away = Vector((n[0], -n[2], 0)).normalized()
            inner[v] = merged.verts.new(v.co - away * .0016)
            inner[v][layer] = (.05, .05, .05, 1)
            if v.co.z > split:  # The top half carries a dark wall down behind the gap.
                deep[v] = merged.verts.new(inner[v].co - Vector((0, 0, gap * 1.6)))
                deep[v][layer] = (.03, .03, .03, 1)
        for e in edges:
            a, b = next(l for l in e.link_loops).vert, None
            b = e.other_vert(a)
            merged.faces.new((b, a, inner[a], inner[b])).smooth = True
            if a in deep and b in deep:
                merged.faces.new((inner[b], inner[a], deep[a], deep[b])).smooth = True
        merged.to_mesh(mesh)
        merged.free()
        lips = len(inner) + len(deep)
    mesh.shade_smooth()
    co = np.array([(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices])
    n = gradient(field, co)
    normals = [Vector(blender(*v)) for v in n]
    if lips:  # The return of the gap faces up or down, not out.
        corner = [None] * len(mesh.loops)
        first_lip = len(mesh.vertices) - lips
        for polygon in mesh.polygons:
            lip = any(mesh.loops[i].vertex_index >= first_lip for i in polygon.loop_indices)
            for i in polygon.loop_indices:
                corner[i] = polygon.normal.copy() if lip else normals[mesh.loops[i].vertex_index]
        mesh.normals_split_custom_set(corner)
    else:
        mesh.normals_split_custom_set_from_vertices(normals)
    obj['exact'] = True
    return obj


# ---------------------------------------------------------------- maps
def noise(size, low, high, seed):
    """Band-limited noise that tiles. low and high are cycles per tile."""
    spectrum = np.fft.fft2(np.random.default_rng(seed).standard_normal((size, size)))
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size))
    result = np.fft.ifft2(spectrum * np.exp(-(f / high) ** 2) * (1 - np.exp(-(f / max(low, .01)) ** 2))).real
    return result / result.std()


def normal_from(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def webp(rgb, quality, colour=False):
    """Rows start at the bottom, as in Blender. rgb is already in the file's own encoding."""
    h, w = rgb.shape[:2]
    image = bpy.data.images.new('map', w, h, alpha=False)
    image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    pixels = np.ones((h, w, 4), np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    path = Path(tempfile.mkdtemp()) / 'map.webp'
    image.file_format = 'WEBP'
    image.save(filepath=str(path), quality=quality)
    data = path.read_bytes()
    path.unlink()
    path.parent.rmdir()
    bpy.data.images.remove(image)
    return data


def grain_map():
    """Spark-eroded mould texture: fine flat-topped cells. One tile is 33 mm."""
    h = np.tanh(noise(256, 30, 62, 1) * 1.1)
    return webp(normal_from(h, .12), 60)


def handling_map(size=512, gloss=False):
    """Roughness of plastic that has been picked up for years. One tile is 200 mm."""
    rng = np.random.default_rng(12 if gloss else 5)
    smear = noise(size, 1, 6, 8)
    base = np.full((size, size), .40 if gloss else .74) + smear * (.05 if gloss else .08)
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    mm = size / 200
    for _ in range(9 if gloss else 7):  # Fingerprints: loops of ridges inside a soft oval.
        cx, cy, turn = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(0, math.pi)
        dx, dy = (xx - cx + size / 2) % size - size / 2, (yy - cy + size / 2) % size - size / 2
        u, v = dx * math.cos(turn) + dy * math.sin(turn), -dx * math.sin(turn) + dy * math.cos(turn)
        oval = np.clip(1.25 - np.hypot(u / (7.5 * mm), v / (10 * mm)), 0, .35) / .35
        ridges = .5 + .5 * np.sin(np.hypot(u, (v + 3 * mm) * .72) / mm * math.tau / 1.5)
        base += oval * (.35 + .65 * ridges) * (.42 if gloss else -.17) * rng.uniform(.5, 1)
    for _ in range(34):  # Hairline scuffs.
        x, y, a, n = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(-.6, .6), rng.integers(20, 120)
        t = np.arange(n)
        base[(y + t * math.sin(a)).astype(int) % size, (x + t * math.cos(a)).astype(int) % size] += .22 if gloss else -.13
    base = np.clip(base, .05, 1)
    return webp(np.dstack([np.ones_like(base), base, np.zeros_like(base)]), 45)


# ---------------------------------------------------------------- finish
def box_uv(mesh, tile):
    uv = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
    for polygon in mesh.polygons:
        axis = max(range(3), key=lambda a: abs(polygon.normal[a]))
        a, b = [(1, 2), (0, 2), (0, 1)][axis]
        for i in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = (co[a] / tile, co[b] / tile)


def wear(mesh, edge_gain, dust, hollow, dust_tint):
    """Rubbed outer edges, dust on tops and in corners, dark undersides. Multiplies the painted tone."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    rng = np.random.default_rng(7)
    layer = mesh.color_attributes['Color']
    for v in bm.verts:
        angles = [e.calc_face_angle_signed(0) for e in v.link_edges if len(e.link_faces) == 2]
        out, into = min(max(max(angles, default=0) - .3, 0) / .7, 1), min(max(-min(angles, default=0) - .3, 0) / .7, 1)
        up, down = max(v.normal.z, 0) ** 2, max(-v.normal.z, 0)
        value = .76 + edge_gain * out * rng.uniform(.3, 1) + dust * up - .22 * down - hollow * into * (1 - out)
        dirt = min(up * .4 + into * .6, 1)
        old = layer.data[v.index].color
        layer.data[v.index].color = [min(max(old[i] * value * (1 + (dust_tint[i] - 1) * dirt), 0), 1) for i in range(3)] + [1]
    bm.free()


def finish(kind, bucket, spec):
    for obj in bucket:
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if not obj.get('exact'):
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
            hidden = [f for f in bm.faces if any(all(abs(v.co.z - y) < 2e-5 for v in f.verts) for y in spec.get('hidden', ()))]
            bmesh.ops.delete(bm, geom=hidden, context='FACES')  # Undersides nobody sees.
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(obj.data)
            bm.free()
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(spec.get('angle', 38)))
            modifier = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
            modifier.keep_sharp, modifier.weight = True, 80
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        if 'wear' in spec:
            wear(obj.data, *spec['wear'])
        if 'tile' in spec:
            box_uv(obj.data, spec['tile'])
    return bucket


def split_dark(node):
    """Faces cut by a Dark cutter move to the Dark mesh, so every mesh keeps one material."""
    for kind, bucket in list(parts[node].items()):
        if kind == 'Dark':
            continue
        for obj in list(bucket):
            names = [m.name for m in obj.data.materials]
            if 'Dark' not in names:
                continue
            dark = names.index('Dark')
            other = obj.copy()
            other.data = obj.data.copy()
            bpy.context.scene.collection.objects.link(other)
            for item, keep in ((obj, False), (other, True)):
                bm = bmesh.new()
                bm.from_mesh(item.data)
                bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index == dark) != keep], context='FACES')
                bm.to_mesh(item.data)
                bm.free()
            parts[node].setdefault('Dark', []).append(other)


# ---------------------------------------------------------------- GLB
def meshopt():
    lib = ctypes.CDLL(str(Path(bpy.app.binary_path).parent / 'blender.shared/meshoptimizer.dll'))
    for name in ('meshopt_encodeVertexBufferBound', 'meshopt_encodeVertexBuffer', 'meshopt_encodeIndexBufferBound',
                 'meshopt_encodeIndexBuffer', 'meshopt_optimizeVertexFetchRemap'):
        getattr(lib, name).restype = ctypes.c_size_t
    lib.meshopt_encodeVertexVersion(0)
    return lib


def ptr(array):
    return array.ctypes.data_as(ctypes.c_void_p)


def corners_of(bucket, spec):
    """All corners of a mesh as rows: position, normal, UV, colour."""
    rows = []
    for obj in bucket:
        mesh = obj.data
        mesh.calc_loop_triangles()
        n = len(mesh.loops)
        index, normal = np.zeros(n, np.int32), np.zeros(n * 3, np.float32)
        mesh.loops.foreach_get('vertex_index', index)
        mesh.corner_normals.foreach_get('vector', normal)
        co, colour = np.zeros(len(mesh.vertices) * 3, np.float32), np.zeros(len(mesh.vertices) * 4, np.float32)
        mesh.vertices.foreach_get('co', co)
        mesh.color_attributes['Color'].data.foreach_get('color', colour)
        uv = np.zeros(n * 2, np.float32)
        if mesh.uv_layers:
            mesh.uv_layers[0].data.foreach_get('uv', uv)
        co, normal, colour = co.reshape(-1, 3)[index], normal.reshape(-1, 3), colour.reshape(-1, 4)[index, :3]
        swap = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1)
        row = np.concatenate([swap(co), swap(normal), uv.reshape(-1, 2) * (1, -1) + (0, 1), colour], 1)
        loops = np.zeros(len(mesh.loop_triangles) * 3, np.int32)
        mesh.loop_triangles.foreach_get('loops', loops)
        rows.append(row[loops])
    return np.concatenate(rows)


def write(path, specs, images, limit_triangles, limit_kb, grid=2 ** -12, scale=1.0):
    """specs: kind -> material settings. images: name -> WebP bytes. scale: to room units."""
    lib = meshopt()
    blob, views, accessors, meshes, nodes, materials = bytearray(), [], [], [], [], []
    raw_size = 0

    def add_view(data):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
        blob.extend(data)
        return len(views) - 1

    def add_packed(encoded, count, stride, mode, filter_name=None):
        nonlocal raw_size
        view = add_view(encoded)
        packed = {**views[view], 'byteStride': stride, 'count': count, 'mode': mode}
        if filter_name:
            packed['filter'] = filter_name
        views[view] = {'buffer': 1, 'byteOffset': raw_size, 'byteLength': count * stride, 'extensions': {'EXT_meshopt_compression': packed}}
        if mode == 'ATTRIBUTES':
            views[view].update(byteStride=stride, target=34962)
        else:
            views[view]['target'] = 34963
        raw_size += (count * stride + 3) // 4 * 4
        return view

    def encode_vertices(data):
        count, stride = data.shape[0], data.shape[1] * data.itemsize
        data = np.ascontiguousarray(data)
        bound = lib.meshopt_encodeVertexBufferBound(ctypes.c_size_t(count), ctypes.c_size_t(stride))
        out = np.zeros(bound, np.uint8)
        size = lib.meshopt_encodeVertexBuffer(ptr(out), ctypes.c_size_t(bound), ptr(data), ctypes.c_size_t(count), ctypes.c_size_t(stride))
        assert size
        return out[:size].tobytes()

    pools = {}  # One stream per attribute for the whole file: short JSON, and it packs better.

    def attribute(pool, data, component, kind, normalized=False, extra=None):
        chunks = pools.setdefault(pool, [])
        offset = sum(len(c) for c in chunks) * data.shape[1] * data.itemsize
        chunks.append(data)
        accessors.append({'bufferView': pool, **({'byteOffset': offset} if offset else {}), 'componentType': component, 'count': data.shape[0],
                          'type': kind, **({'normalized': True} if normalized else {}), **(extra or {})})
        return len(accessors) - 1

    def exponential(data, bits):
        data = np.ascontiguousarray(data, np.float32)
        out = np.zeros(data.shape, np.uint32)
        lib.meshopt_encodeFilterExp(ptr(out), ctypes.c_size_t(len(data)), ctypes.c_size_t(data.shape[1] * 4), ctypes.c_int(bits), ptr(data), ctypes.c_int(2))
        back = out.copy()
        lib.meshopt_decodeFilterExp(ptr(back), ctypes.c_size_t(len(data)), ctypes.c_size_t(data.shape[1] * 4))
        return out, back.view(np.float32)

    order = list(images)
    image_views = [add_view(images[name]) for name in order]
    slots = {}

    def material(kind):
        spec = specs[kind]
        if spec['name'] in slots:
            return slots[spec['name']]
        pbr = {'baseColorFactor': [*spec['color'], 1], 'roughnessFactor': spec['rough'], 'metallicFactor': spec.get('metal', 0)}
        result = {'name': spec['name'], 'pbrMetallicRoughness': pbr}
        if 'rough_map' in spec:
            pbr['metallicRoughnessTexture'] = {'index': order.index(spec['rough_map'])}
        if 'color_map' in spec:
            pbr['baseColorTexture'] = {'index': order.index(spec['color_map'])}
        if 'normal_map' in spec:
            name, strength, repeat = spec['normal_map']
            result['normalTexture'] = {'index': order.index(name), 'scale': strength}
            if repeat != 1:
                result['normalTexture']['extensions'] = {'KHR_texture_transform': {'scale': [repeat, repeat]}}
        if 'glow' in spec:
            result['emissiveFactor'] = list(spec['glow'])
        materials.append(result)
        slots[spec['name']] = len(materials) - 1
        return slots[spec['name']]

    total, report = 0, []
    low, high = {}, {}
    for node, kinds in parts.items():
        split_dark(node)
        children = []
        for kind, bucket in kinds.items():
            if not bucket:
                continue
            spec = specs[kind]
            finish(kind, bucket, spec)
            rows = corners_of(bucket, spec)
            rows[:, :3] = np.round(rows[:, :3] * scale / grid) * grid
            rows[:, 3:6] = np.round(rows[:, 3:6] * 127)
            rows[:, 6:8] = np.round(rows[:, 6:8] * 256) if ('tile' in spec or 'color_map' in spec) else 0
            rows[:, 8:] = np.round(rows[:, 8:] * 21) * 12 if spec.get('colors', True) else 0
            unique, indices = np.unique(rows, axis=0, return_inverse=True)
            triangles = indices.reshape(-1, 3)
            keep = (triangles[:, 0] != triangles[:, 1]) & (triangles[:, 1] != triangles[:, 2]) & (triangles[:, 0] != triangles[:, 2])
            indices = np.ascontiguousarray(triangles[keep].ravel(), np.uint32)
            count, size = len(unique), ctypes.c_size_t
            assert count < 65536
            lib.meshopt_optimizeVertexCacheStrip(ptr(indices), ptr(indices.copy()), size(len(indices)), size(count))
            remap = np.zeros(count, np.uint32)
            used = lib.meshopt_optimizeVertexFetchRemap(ptr(remap), ptr(indices), size(len(indices)), size(count))
            data = np.zeros((used, unique.shape[1]))
            valid = remap != 0xffffffff
            data[remap[valid]] = unique[valid]
            indices = np.ascontiguousarray(remap[indices], np.uint32)

            packed, back = exponential(data[:, :3], 13)
            attributes = {'POSITION': attribute('position', packed, 5126, 'VEC3', extra={
                'min': [float(str(v)) for v in back.min(0)], 'max': [float(str(v)) for v in back.max(0)]})}
            n = np.zeros((used, 4), np.float32)
            n[:, :3] = data[:, 3:6] / np.maximum(np.linalg.norm(data[:, 3:6], axis=1, keepdims=True), 1e-6)
            octs = np.zeros((used, 4), np.int8)
            lib.meshopt_encodeFilterOct(ptr(octs), size(used), size(4), ctypes.c_int(8), ptr(n))
            attributes['NORMAL'] = attribute('normal', octs, 5120, 'VEC3', True)
            if 'tile' in spec or 'color_map' in spec:
                packed, _ = exponential(data[:, 6:8] / 256, 12)
                attributes['TEXCOORD_0'] = attribute('uv', packed, 5126, 'VEC2')
            if spec.get('colors', True):
                rgba = np.full((used, 4), 255, np.uint8)
                rgba[:, :3] = data[:, 8:]
                attributes['COLOR_0'] = attribute('colour', rgba, 5121, 'VEC4', True)
            offset = sum(len(c) for c in pools.setdefault('index', [])) * 2
            pools['index'].append(indices)
            accessors.append({'bufferView': 'index', **({'byteOffset': offset} if offset else {}), 'componentType': 5123, 'count': len(indices), 'type': 'SCALAR'})
            meshes.append({'name': kind, 'primitives': [{'attributes': attributes, 'indices': len(accessors) - 1, 'material': material(kind)}]})
            nodes.append({'name': spec.get('node', kind), 'mesh': len(meshes) - 1})
            children.append(len(nodes) - 1)
            total += len(indices) // 3
            report.append(f'{spec.get("node", kind)} {len(indices) // 3} tris {used} verts')
            low[node] = np.minimum(low.get(node, np.full(3, 9.)), back.min(0))
            high[node] = np.maximum(high.get(node, np.full(3, -9.)), back.max(0))
        for name, owner, position in anchors:
            if owner == node:
                nodes.append({'name': name, **({'translation': [round(float(v) * scale, 5) for v in position]} if any(position) else {})})
                children.append(len(nodes) - 1)
        if node:
            nodes.append({'name': node, 'children': children, **({'translation': [round(v * scale, 5) for v in offsets[node]]} if any(offsets[node]) else {})})
            parts[node]['_top'] = [len(nodes) - 1]
        else:
            parts[node]['_top'] = children
    names = {}
    for pool, chunks in pools.items():
        data = np.concatenate(chunks)
        if pool == 'index':
            data = np.ascontiguousarray(data, np.uint32)
            bound = lib.meshopt_encodeIndexBufferBound(ctypes.c_size_t(len(data)), ctypes.c_size_t(65536))
            out = np.zeros(bound, np.uint8)
            length = lib.meshopt_encodeIndexBuffer(ptr(out), ctypes.c_size_t(bound), ptr(data), ctypes.c_size_t(len(data)))
            names[pool] = add_packed(out[:length].tobytes(), len(data), 2, 'TRIANGLES')
        else:
            names[pool] = add_packed(encode_vertices(data), len(data), data.shape[1] * data.itemsize, 'ATTRIBUTES',
                                     {'position': 'EXPONENTIAL', 'uv': 'EXPONENTIAL', 'normal': 'OCTAHEDRAL'}.get(pool))
        report.append(f'{pool}: {views[-1]["extensions"]["EXT_meshopt_compression"]["byteLength"]} bytes for {len(data)}')
    for accessor in accessors:
        accessor['bufferView'] = names[accessor['bufferView']]
    top = [i for kinds in parts.values() for i in kinds.pop('_top')]
    used_ext = ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_texture_transform']
    gltf = {'asset': {'version': '2.0', 'generator': 'CRT Portfolio play_kit'}, 'extensionsUsed': used_ext, 'extensionsRequired': used_ext[:3],
            'scene': 0, 'scenes': [{'nodes': top}], 'nodes': nodes, 'meshes': meshes, 'materials': materials,
            'textures': [{'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(order))],
            'images': [{'name': name, 'mimeType': 'image/webp', 'bufferView': v} for name, v in zip(order, image_views)],
            'accessors': accessors, 'bufferViews': views}
    while len(blob) % 4:
        blob.append(0)
    gltf['buffers'] = [{'byteLength': len(blob)}, {'byteLength': raw_size, 'extensions': {'EXT_meshopt_compression': {'fallback': True}}}]
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    data = struct.pack('<III', 0x46546c67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4e4f534a) + text
    data += struct.pack('<II', len(blob), 0x004e4942) + bytes(blob)
    path = ROOT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print('\n'.join(report))
    for node in low:
        print(f'{node or path.stem}: min {np.round(low[node], 4).tolist()} max {np.round(high[node], 4).tolist()}')
    print('MAPS', {name: len(images[name]) for name in order}, 'JSON', len(text))
    print(f'WROTE {path.name} {total} triangles {len(data) / 1024:.1f} KB')
    assert total <= limit_triangles and len(data) <= limit_kb * 1024, 'Over budget'
