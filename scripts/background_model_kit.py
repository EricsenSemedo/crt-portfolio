"""Shared helpers for the room's detailed background models (build-garage, build-street, build-wanted-poster).

Scene units and axes: Y up, +Z toward the viewer, every file loads at (0, 0, 0) unless its doc says so.
Shapes are made with bmesh, shaded with ray-traced corner shadows in vertex colour (the site has no
ambient occlusion of its own), and written as GLB here rather than by Blender's exporter: that rounds
positions to 12 bits of their distance from the origin, too coarse for a street 30 units away.
"""
import ctypes
import json
import math
from pathlib import Path
import re
import struct
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'assets/source-models/room'
UP = Vector((0, 1, 0))


def layout(path, name):
    """Numbers from one exported constant, so models follow the scene's source of truth."""
    source = (ROOT / path).read_text(encoding='utf8').split(f'export const {name}')[1].split('};')[0]
    return {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', source)}


# ---------------------------------------------------------------- pictures
def noise(size, low, high, seed, stretch=(1, 1)):
    """Band-limited noise that tiles. low and high are cycles per tile; stretch squeezes u or v."""
    spectrum = np.fft.fft2(np.random.default_rng(seed).standard_normal((size, size)))
    f = np.fft.fftfreq(size) * size
    fu, fv = np.meshgrid(f * stretch[0], f * stretch[1])
    f = np.hypot(fu, fv)
    out = np.fft.ifft2(spectrum * np.exp(-(f / high) ** 2) * (1 - np.exp(-(f / low) ** 2))).real
    return out / out.std()


def relief(height, strength):
    """Tangent-space normal map (OpenGL, row 0 at the top) from a tiling height field."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def load_picture(name, size=None):
    image = bpy.data.images.load(str(SOURCES / name))
    if size:
        image.scale(size, size)
    w, h = image.size
    pixels = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(h, w, 4)[::-1]


def webp(rgb, quality):
    """Encode an array (values as stored, row 0 at the top) to WebP bytes."""
    h, w = rgb.shape[:2]
    alpha = rgb.shape[2] == 4
    image = bpy.data.images.new('map', w, h, alpha=alpha)
    image.colorspace_settings.name = 'Non-Color'
    if alpha:
        image.alpha_mode = 'CHANNEL_PACKED'
    pixels = np.ones((h, w, 4), np.float32)
    pixels[..., :rgb.shape[2]] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels[::-1].ravel())
    path = Path(tempfile.mkdtemp()) / 'map.webp'
    image.filepath_raw, image.file_format = str(path), 'WEBP'
    image.save(quality=quality)
    data = path.read_bytes()
    path.unlink()
    path.parent.rmdir()
    return data


def srgb(value):
    return np.where(value <= .0031308, value * 12.92, 1.055 * np.maximum(value, 1e-6) ** (1 / 2.4) - .055)


def linear(value):
    value = np.asarray(value, dtype=float)
    return np.where(value <= .04045, value / 12.92, ((value + .055) / 1.055) ** 2.4)


def hexed(color):
    return tuple(float(linear(int(color[i:i + 2], 16) / 255)) for i in (1, 3, 5))


# ---------------------------------------------------------------- shapes
class Part:
    """One mesh with one material. Faces carry their own uv and colour, corner by corner."""

    def __init__(self, name, material, tile=1.0, smooth=35, ao=1.0, shades=36):
        self.name, self.material, self.tile, self.smooth, self.ao, self.shades = name, material, tile, smooth, ao, shades
        self.verts, self.faces, self.uvs, self.colors, self.normals = [], [], [], [], {}

    def add(self, verts, faces, color=(1, 1, 1), uvs=None, normals=None, grain=None, tile=None, shift=(0, 0)):
        """uvs: per vertex, or None for a box projection. grain: axis 0 to 2 that u should follow."""
        base = len(self.verts)
        verts = [Vector(v) for v in verts]
        self.verts += verts
        tile = tile or self.tile
        for face in faces:
            self.faces.append(tuple(base + i for i in face))
            if uvs is not None:
                self.uvs.append([uvs[i] for i in face])
            else:
                n = polygon_normal([verts[i] for i in face])
                axis = max(range(3), key=lambda a: abs(n[a]))
                a, b_ = [(2, 1), (0, 2), (0, 1)][axis]
                if grain is not None and b_ == grain:
                    a, b_ = b_, a
                self.uvs.append([(verts[i][a] / tile + shift[0], verts[i][b_] / tile + shift[1]) for i in face])
            self.colors.append([color[i] if isinstance(color, list) else color for i in face])
        if normals is not None:
            self.normals.update({base + i: Vector(n) for i, n in enumerate(normals)})

    def solid(self, bm, **options):
        """Take a finished bmesh in scene axes."""
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.verts.index_update()
        self.add([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], **options)
        bm.free()


def polygon_normal(points):
    n = Vector((0, 0, 0))
    for i, p in enumerate(points):
        q = points[(i + 1) % len(points)]
        n += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
    return n.normalized() if n.length else Vector((0, 1, 0))


FACES = {'-x': (0, 1, 3, 2), '+x': (4, 6, 7, 5), '-y': (0, 4, 5, 1), '+y': (2, 3, 7, 6), '-z': (0, 2, 6, 4), '+z': (1, 5, 7, 3)}


def box(part, size, center, bevel=0, rot=None, skip='', edges=None, segments=1, **options):
    """skip: faces nobody sees, such as '-z -y'. edges: bevel only the edges along this axis (0 to 2)."""
    half = Vector(size) / 2
    verts = [Vector((sx * half.x, sy * half.y, sz * half.z)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    turn, center = rot or Matrix(), Vector(center)
    faces = [f for k, f in FACES.items() if k not in skip.split()]
    if not bevel:
        part.add([turn @ v + center for v in verts], faces, **options)
        return
    bm = bmesh.new()
    made = [bm.verts.new(v) for v in verts]
    for f in FACES.values():
        bm.faces.new([made[i] for i in f])
    picked = [e for e in bm.edges if edges is None or abs((e.verts[0].co - e.verts[1].co).normalized()[edges]) > .9]
    bmesh.ops.bevel(bm, geom=picked, offset=min(bevel, min(half) * .9), segments=segments, affect='EDGES', profile=.5)
    axes = {'-x': (-1, 0, 0), '+x': (1, 0, 0), '-y': (0, -1, 0), '+y': (0, 1, 0), '-z': (0, 0, -1), '+z': (0, 0, 1)}
    bm.normal_update()
    gone = [f for f in bm.faces for k in skip.split() if f.normal.dot(Vector(axes[k])) > .99]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.verts.index_update()
    part.add([turn @ v.co + center for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], **options)
    bm.free()


def frame_of(axis):
    side = axis.cross(UP if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
    return side, axis.cross(side)


def beam(part, a, b_, width, depth, bevel=.012, caps=True, **options):
    """A timber from a to b, `depth` in its upright direction, with u along the grain."""
    a, b_ = Vector(a), Vector(b_)
    axis = (b_ - a).normalized()
    side, over = frame_of(axis)
    w, d, c = width / 2, depth / 2, bevel
    outline = [(-w + c, -d), (w - c, -d), (w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c)] if c else \
        [(-w, -d), (w, -d), (w, d), (-w, d)]
    skin(part, [[p + side * x + over * y for x, y in outline] for p in (a, b_)], caps=caps, along=True, **options)


def skin(part, rings, caps=True, along=False, round_=False, tile=None, shift=(0, 0), color=(1, 1, 1), **options):
    """Skin rings that have the same point count. u runs along the rings when `along`,
    else around. round_ points every normal away from the ring's middle."""
    n, tile = len(rings[0]), tile or part.tile
    rings = [[Vector(p) for p in ring] for ring in rings]
    around = [0]
    for k in range(n):
        around.append(around[-1] + (rings[0][(k + 1) % n] - rings[0][k]).length)
    length, spot = [0], [sum(ring, Vector()) / n for ring in rings]
    for i in range(1, len(rings)):
        length.append(length[-1] + (spot[i] - spot[i - 1]).length)
    verts, uvs, colors = [], [], []
    for i, ring in enumerate(rings):
        for k in range(n + 1):
            verts.append(ring[k % n])
            u, v = length[i] / tile + shift[0], around[k] / tile + shift[1]
            uvs.append((u, v) if along else (v, u))
            colors.append(color[i] if isinstance(color, list) else color)
    faces = [(i * (n + 1) + k, i * (n + 1) + k + 1, (i + 1) * (n + 1) + k + 1, (i + 1) * (n + 1) + k)
             for i in range(len(rings) - 1) for k in range(n)]
    if round_:
        options['normals'] = [(ring[k % n] - spot[i]).normalized() for i, ring in enumerate(rings) for k in range(n + 1)]
    first = polygon_normal([verts[i] for i in faces[0]])
    if first.dot(sum((verts[i] for i in faces[0]), Vector()) / 4 - (spot[0] + spot[1]) / 2) < 0:
        faces = [f[::-1] for f in faces]
    part.add(verts, faces, uvs=uvs, color=colors, **options)
    if caps:
        for ring, way, tint in ((rings[0], spot[0] - spot[1], colors[0]), (rings[-1], spot[-1] - spot[-2], colors[-1])):
            order = list(range(n))
            if polygon_normal(ring).dot(way) < 0:
                order.reverse()
            part.add(ring, [tuple(order)], color=tint, tile=tile, shift=shift)


def tube(part, points, radius, sides=6, caps=True, **options):
    """A bent rod. radius may be one number or one per point."""
    points = [Vector(p) for p in points]
    rings, ref = [], None
    for i, p in enumerate(points):
        axis = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        if ref is None:
            ref = frame_of(axis)[0]
        ref = (ref - axis * ref.dot(axis)).normalized()
        over, r = axis.cross(ref), radius[i] if isinstance(radius, (list, tuple)) else radius
        rings.append([p + (ref * math.cos(a) + over * math.sin(a)) * r for a in (math.tau * k / sides for k in range(sides))])
    skin(part, rings, caps=caps, round_=True, **options)


def sheet(part, columns, rows, at, color=None, uv=None, flip=False, normals=None):
    """An open grid. at(u, v) gives the place; color(p) and uv(u, v, p) are optional."""
    us = columns if isinstance(columns, (list, tuple)) else [i / columns for i in range(columns + 1)]
    vs = rows if isinstance(rows, (list, tuple)) else [j / rows for j in range(rows + 1)]
    points = [Vector(at(u, v)) for v in vs for u in us]
    n = len(us)
    faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(vs) - 1) for i in range(n - 1)]
    if flip:
        faces = [f[::-1] for f in faces]
    part.add(points, faces, uvs=[uv(u, v, points[j * n + i]) for j, v in enumerate(vs) for i, u in enumerate(us)] if uv else None,
             color=[color(p) for p in points] if color else (1, 1, 1), normals=normals)


# ---------------------------------------------------------------- finish
def shade(parts, reach, rays=40, floor=.3, blockers=None):
    """Darken corners: cast rays from every corner of every face and store the open share in its colour."""
    verts, faces = [], []
    for part in blockers or parts:
        base = len(verts)
        verts += part.verts
        faces += [tuple(base + i for i in f) for f in part.faces]
    tree = BVHTree.FromPolygons(verts, faces)
    golden = math.pi * (3 - math.sqrt(5))
    fan = [(math.sqrt((k + .5) / rays), golden * k) for k in range(rays)]  # Cosine-weighted.
    for part in parts:
        if not part.ao:
            continue
        known = {}
        for f, face in enumerate(part.faces):
            points = [part.verts[i] for i in face]
            normal = polygon_normal(points)
            centre = sum(points, Vector()) / len(points)
            side, over = frame_of(normal)
            tints = []
            for i, p, tint in zip(face, points, part.colors[f]):
                key = (*(round(c, 3) for c in p), *(round(c, 1) for c in normal))
                if key not in known:
                    start = p.lerp(centre, .04) + normal * .004
                    dark = 0
                    for r, a in fan:
                        way = side * (r * math.cos(a)) + over * (r * math.sin(a)) + normal * math.sqrt(1 - r * r)
                        hit = tree.ray_cast(start, way, reach)
                        if hit[3] is not None:
                            dark += (1 - hit[3] / reach) ** .7
                    known[key] = 1 - (1 - floor) * min(dark / rays * 1.25, 1) * part.ao
                tints.append(tuple(c * known[key] for c in tint))
            part.colors[f] = tints


def corner_data(part):
    """Flat arrays, one row per triangle corner. Large faces lead the shared normals, so a chamfer
    shades like a round edge while the flats beside it stay flat, and both use the same vertices."""
    limit = math.cos(math.radians(part.smooth))
    spots = [tuple(round(c, 4) for c in v) for v in part.verts]
    flat, area, around = [], [], {}
    for f, face in enumerate(part.faces):
        assert len({spots[i] for i in face}) == len(face), f'{part.name}: a face has two corners in one place'
        points = [part.verts[i] for i in face]
        flat.append(polygon_normal(points))
        area.append(sum(((points[k] - points[0]).cross(points[k + 1] - points[0])).length for k in range(1, len(points) - 1)))
        for i in face:
            around.setdefault(spots[i], []).append(f)
    place, normal, uv, color = [], [], [], []
    for f, face in enumerate(part.faces):
        corners = []
        for k, i in enumerate(face):
            if i in part.normals:
                n = part.normals[i]
            else:
                n = sum((flat[o] * area[o] for o in around[spots[i]] if flat[o].dot(flat[f]) > limit), Vector()).normalized()
            corners.append((part.verts[i][:], n[:], part.uvs[f][k], part.colors[f][k]))
        for tri in tessellate([part.verts[i] for i in face]):
            for k in tri:
                for bucket, value in zip((place, normal, uv, color), corners[k]):
                    bucket.append(value)
    place, normal, uv, color = (np.array(bucket, dtype=float) for bucket in (place, normal, uv, color))
    normal = np.round(normal * 32) / 32
    # Corners that share a place and a normal share one shadow value: smoother, and fewer vertices.
    _, group = np.unique(np.round(np.hstack([place, normal]), 4), axis=0, return_inverse=True)
    group = group.ravel()
    for channel in range(3):
        color[:, channel] = (np.bincount(group, color[:, channel]) / np.bincount(group))[group]
    return place, normal, uv, np.round(color * part.shades) / part.shades


def tessellate(points):
    if len(points) == 3:
        return [(0, 1, 2)]
    if len(points) == 4:  # The shorter diagonal.
        return [(0, 1, 2), (0, 2, 3)] if (points[0] - points[2]).length <= (points[1] - points[3]).length else [(0, 1, 3), (1, 2, 3)]
    normal = polygon_normal(points)
    out = []
    for tri in tessellate_polygon([points]):
        turned = (points[tri[1]] - points[tri[0]]).cross(points[tri[2]] - points[tri[0]]).dot(normal) < 0
        out.append(tri[::-1] if turned else tri)
    return out


class Encoder:
    """Blender ships meshoptimizer with its glTF add-on; this calls it directly."""

    def __init__(self):
        folder = next(Path(p) for p in map(Path, bpy.utils.script_paths()) if (p / 'addons_core/io_scene_gltf2').exists())
        library = next((folder / 'addons_core/io_scene_gltf2').glob('*meshopt_bridge*'))
        self.lib = ctypes.CDLL(str(library))
        self.lib.encodeIndexVersion(1)
        self.lib.encodeVertexVersion(0)
        for name in ('encodeIndexBufferBound', 'encodeVertexBufferBound', 'encodeIndexBuffer', 'encodeVertexBuffer'):
            getattr(self.lib, name).restype = ctypes.c_size_t

    def run(self, encode, bound, data, count, last):
        size = ctypes.c_size_t
        limit = bound(size(count), size(last))
        out = (ctypes.c_ubyte * limit)()
        tail = () if encode is self.lib.encodeIndexBuffer else (size(last),)
        written = encode(out, size(limit), data.ctypes.data_as(ctypes.c_void_p), size(count), *tail)
        assert written
        return bytes(out[:written])

    def vertices(self, data):
        data = np.ascontiguousarray(data)
        return self.run(self.lib.encodeVertexBuffer, self.lib.encodeVertexBufferBound, data, len(data), data.strides[0])

    def indices(self, data, count):
        data = np.ascontiguousarray(data, dtype=np.uint32)
        return self.run(self.lib.encodeIndexBuffer, self.lib.encodeIndexBufferBound, data, len(data), count)


def material(name, color=(1, 1, 1), roughness=.9, metallic=0.0, map=None, normal=None, normal_scale=1.0, normal_tile=None,
             orm=None, emissive=None, emissive_map=None, strength=1.0, cutout=False, double=False):
    """color is linear. map, normal, orm and emissive_map name pictures handed to write_glb.
    normal_tile repeats the normal map (and orm) that many times over the colour map's uvs."""
    return dict(name=name, color=color, roughness=roughness, metallic=metallic, map=map, normal=normal, normal_scale=normal_scale,
                normal_tile=normal_tile, orm=orm, emissive=emissive, emissive_map=emissive_map, strength=strength, cutout=cutout, double=double)


def write_glb(path, parts, pictures, limit_triangles, limit_kb, empties=()):
    """pictures: name to WebP bytes. Prints a line per mesh and stops when a limit is passed."""
    encoder = Encoder()
    gltf = {'asset': {'version': '2.0', 'generator': 'CRT Portfolio background_model_kit'}, 'scene': 0,
            'extensionsUsed': ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'],
            'extensionsRequired': ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
            'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'images': [], 'textures': [],
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]}
    if pictures:
        gltf['extensionsRequired'].insert(1, 'EXT_texture_webp')
    blob, spare = bytearray(), 0

    def store(data):
        while len(blob) % 4:
            blob.append(0)
        blob.extend(data)
        return len(blob) - len(data)

    def view(data, count, stride, mode):
        nonlocal spare
        spare += -spare % 4
        result = {'buffer': 1, 'byteOffset': spare, 'byteLength': count * stride, 'extensions': {'EXT_meshopt_compression': {
            'buffer': 0, 'byteOffset': store(data), 'byteLength': len(data), 'byteStride': stride, 'count': count, 'mode': mode}}}
        if mode == 'ATTRIBUTES':
            result.update(byteStride=stride, target=34962)
        else:
            result.update(target=34963)
        spare += count * stride
        gltf['bufferViews'].append(result)
        return len(gltf['bufferViews']) - 1

    def accessor(**fields):
        gltf['accessors'].append(fields)
        return len(gltf['accessors']) - 1

    used = {}

    def texture(name, **extra):
        if name not in used:
            offset = store(pictures[name])
            gltf['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(pictures[name])})
            gltf['images'].append({'name': name, 'mimeType': 'image/webp', 'bufferView': len(gltf['bufferViews']) - 1})
            gltf['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(gltf['images']) - 1}}})
            used[name] = len(gltf['textures']) - 1
        info = {'index': used[name]}
        repeat = extra.pop('repeat', None)
        if repeat:
            info['extensions'] = {'KHR_texture_transform': {'scale': [repeat, repeat]}}
            if 'KHR_texture_transform' not in gltf['extensionsUsed']:
                gltf['extensionsUsed'].append('KHR_texture_transform')
        return {**info, **extra}

    materials, total = {}, 0
    for part in parts:
        m = part.material
        if m['name'] not in materials:
            pbr = {'baseColorFactor': [*(round(c, 4) for c in m['color']), 1], 'roughnessFactor': m['roughness'], 'metallicFactor': m['metallic']}
            out = {'name': m['name'], 'pbrMetallicRoughness': pbr}
            if m['map']:
                pbr['baseColorTexture'] = texture(m['map'])
            if m['orm']:
                pbr['metallicRoughnessTexture'] = texture(m['orm'], repeat=m['normal_tile'])
            if m['normal']:
                out['normalTexture'] = texture(m['normal'], scale=m['normal_scale'], repeat=m['normal_tile'])
            if m['emissive']:
                out['emissiveFactor'] = list(m['emissive'])
                if m['emissive_map']:
                    out['emissiveTexture'] = texture(m['emissive_map'])
                if m['strength'] != 1:
                    out['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': m['strength']}}
                    if 'KHR_materials_emissive_strength' not in gltf['extensionsUsed']:
                        gltf['extensionsUsed'].append('KHR_materials_emissive_strength')
            if m['cutout']:
                out.update(alphaMode='MASK', alphaCutoff=.5)
            if m['double']:
                out['doubleSided'] = True
            gltf['materials'].append(out)
            materials[m['name']] = len(gltf['materials']) - 1

        place, normal, uv, color = corner_data(part)
        middle = (place.max(0) + place.min(0)) / 2
        scale = max((place.max(0) - place.min(0)).max() / 2 / 32767, .0006)  # Finer than any eye here, and it packs better.
        p = np.zeros((len(place), 4), np.int16)
        p[:, :3] = np.round((place - middle) / scale)
        n = np.zeros((len(place), 4), np.int8)
        n[:, :3] = np.round(normal * 127)
        c = np.full((len(place), 4), 255, np.uint8)
        c[:, :3] = np.round(np.clip(color, 0, 1) * 255)
        # glTF's v runs down the picture. A 1/2048 grid is half a pixel at most, and packs better.
        t = np.round(np.column_stack([uv[:, 0], 1 - uv[:, 1]]) * 2048).astype(np.float32) / 2048
        textured = any(m[k] for k in ('map', 'normal', 'orm', 'emissive_map'))
        tinted = part.ao is not None
        rows = np.hstack([p.view(np.uint8).reshape(len(p), 8), n.view(np.uint8).reshape(len(n), 4)]
                         + ([c] if tinted else []) + ([t.view(np.uint8).reshape(len(t), 8)] if textured else []))
        _, first, index = np.unique(rows, axis=0, return_index=True, return_inverse=True)
        index = index.ravel()
        # Number vertices in the order the triangles use them.
        order, seen = np.full(len(first), -1), 0
        for i in index:
            if order[i] < 0:
                order[i], seen = seen, seen + 1
        keep = np.empty(len(first), int)
        keep[order] = first
        index = order[index].reshape(-1, 3)
        index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])].ravel()
        count, short = len(keep), len(keep) < 65536
        # One interleaved view per mesh: the same bytes, less JSON.
        rows = rows[keep]
        pack = view(encoder.vertices(rows), count, rows.shape[1], 'ATTRIBUTES')
        attributes = {'POSITION': accessor(bufferView=pack, componentType=5122, count=count, type='VEC3',
                                           min=p[keep][:, :3].min(0).tolist(), max=p[keep][:, :3].max(0).tolist()),
                      'NORMAL': accessor(bufferView=pack, byteOffset=8, componentType=5120, normalized=True, count=count, type='VEC3')}
        offset = 12
        if tinted:
            attributes['COLOR_0'] = accessor(bufferView=pack, byteOffset=offset, componentType=5121, normalized=True, count=count, type='VEC4')
            offset += 4
        if textured:
            attributes['TEXCOORD_0'] = accessor(bufferView=pack, byteOffset=offset, componentType=5126, count=count, type='VEC2')
        indices = accessor(bufferView=view(encoder.indices(index, count), len(index), 2 if short else 4, 'TRIANGLES'),
                           componentType=5123 if short else 5125, count=len(index), type='SCALAR')
        gltf['meshes'].append({'name': part.name, 'primitives': [{'attributes': attributes, 'indices': indices, 'material': materials[m['name']], 'mode': 4}]})
        gltf['nodes'].append({'name': part.name, 'mesh': len(gltf['meshes']) - 1, 'translation': [round(float(x), 6) for x in middle], 'scale': [round(float(scale), 9)] * 3})
        total += len(index) // 3
        print(f'MESH {part.name:12} {len(index) // 3:6} triangles {count:6} vertices')
    for name, place in empties:
        gltf['nodes'].append({'name': name, 'translation': list(place)})
    gltf['scenes'] = [{'nodes': list(range(len(gltf['nodes'])))}]
    while len(blob) % 4:
        blob.append(0)
    gltf['buffers'] = [{'byteLength': len(blob)}, {'byteLength': spare, 'extensions': {'EXT_meshopt_compression': {'fallback': True}}}]
    gltf = {k: v for k, v in gltf.items() if v != []}
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text
                     + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
    kb = path.stat().st_size / 1024
    maps = {k: round(len(v) / 1024, 1) for k, v in pictures.items()}
    print(f'BUILT {path.name}: {total} triangles, {kb:.1f} KB, {len(parts)} meshes, maps {maps}')
    assert set(used) == set(pictures), f'unused pictures: {set(pictures) - set(used)}'
    assert total <= limit_triangles and kb <= limit_kb, 'over budget'
