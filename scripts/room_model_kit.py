"""Shared parts for the detailed room models (build-tv-profile, build-tv-contact, build-console-table).

Models are in the scene's own units and axes: Y up, +Z to the viewer, 3.417 units to the metre, foot
at the origin. Shapes come from the approved blockouts. `export` packs the GLB itself: Blender's own
Meshopt encoder with rounded normals, colours and UVs, at about half the size of its exporter's.
"""
import argparse
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bmesh
import bpy
from mathutils import Matrix, Vector
import numpy as np

WOOD_TILE = 2.6  # The veneer scans cover 1 m (3.4 units); a little tighter reads better from the sofa.
MATERIALS, PARTS, TEXTURED, TINTS = {}, {}, set(), {}
rng = np.random.default_rng(11)


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--textures', type=Path, help='folder with the 1K veneer maps from Poly Haven')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    return parser.parse_args(sys.argv[sys.argv.index('--') + 1:])


# ---------------------------------------------------------------- maps
def periodic_noise(size, low, high, seed, stretch=1):
    # Noise that tiles; low and high are cycles per tile, stretch draws it out along x.
    spectrum = np.fft.fft2(np.random.default_rng(seed).standard_normal((size, size)))
    fx, fy = np.meshgrid(np.fft.fftfreq(size) * size * stretch, np.fft.fftfreq(size) * size)
    f = np.hypot(fx, fy)
    noise = np.fft.ifft2(spectrum * np.exp(-(f / high) ** 2) * (1 - np.exp(-(f / low) ** 2))).real
    return noise / noise.std()


def save_image(name, rgb, colorspace='Non-Color'):
    height, width = rgb.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.colorspace_settings.name = colorspace
    pixels = np.ones((height, width, 4), np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(Path(tempfile.mkdtemp()) / f'{name}.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    return image


def rough_image(name, rough):
    return save_image(name, np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)]))


def normal_image(name, height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    return save_image(name, n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5)


def plastic_maps(size=256, base=.5):
    # Moulded grain, with faint handling marks and hairline scuffs in the roughness.
    height = periodic_noise(size, size * .12, size * .24, 1)
    rough = base + .035 * np.clip(periodic_noise(size, 1, 5, 2) * .5, -1, 1) + .025 * np.clip(height, -1.5, 1.5)
    marks = np.random.default_rng(4)
    for _ in range(14):
        x, y, angle, length = marks.uniform(0, size), marks.uniform(0, size), marks.uniform(-.5, .5), marks.integers(12, 60)
        t = np.arange(length)
        rough[(y + t * math.sin(angle)).astype(int) % size, (x + t * math.cos(angle)).astype(int) % size] -= .09
    return dict(normal=normal_image('plastic-normal', height, .06), rough=rough_image('plastic-rough', rough), bump=.5)


def metal_maps(base=.34, size=128):
    # Fine brushing along x with dull, handled patches.
    brush = periodic_noise(size, 3, 60, 5, stretch=22)
    return dict(rough=rough_image('metal-rough', base + .05 * brush + .06 * np.clip(periodic_noise(size, 1, 4, 6), -1, 2)))


def read_image(path, size):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = 'Non-Color'  # Raw file values; the new image says what they mean.
    image.scale(size, size)
    pixels = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(size, size, 4)[..., :3]


def wood_maps(folder, name, size=512, detail=256, contrast=2.0, rough=(.46, 2.2), bump=.6):
    # A veneer scan (grain along x) with its figure deepened, as if oiled.
    color = read_image(folder / f'{name}_diff_1k.jpg', size)
    mean = color.mean((0, 1))
    grain = read_image(folder / f'{name}_rough_1k.jpg', detail)[..., 1]
    normal = read_image(folder / f'{name}_nor_gl_1k.jpg', detail)
    normal[..., :2] = .5 + (normal[..., :2] - normal[..., :2].mean((0, 1))) * 7  # The scan's pores are very shallow.
    return dict(color=save_image('wood-color', mean + (color - mean) * contrast, 'sRGB'),
                normal=save_image('wood-normal', normal),
                rough=rough_image('wood-rough', rough[0] + (grain - grain.mean()) * rough[1]), bump=bump)


# ---------------------------------------------------------------- materials
def material(kind, color, roughness=.5, name=None, metallic=0.0, emission=0.0, alpha=1.0, maps=None, share=None, plain=False):
    """One material for the mesh called `kind`; `share` reuses another mesh's; `plain` carries no painted wear."""
    PARTS[kind] = []
    if share:
        MATERIALS[kind] = MATERIALS[share]
        if share in TEXTURED:
            TEXTURED.add(kind)
        return
    result = bpy.data.materials.new(name or kind)
    result.use_nodes = True
    nodes, links = result.node_tree.nodes, result.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    result.use_backface_culling = True
    if emission:
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = emission
    if alpha < 1:
        shader.inputs['Alpha'].default_value = alpha
        result.surface_render_method = 'BLENDED'
    maps = maps or {}
    if maps:
        TEXTURED.add(kind)

    def texture(image):
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        return node.outputs['Color']

    if kind.startswith('Screen') or emission or plain:
        shader.inputs['Base Color'].default_value = (*color, 1)
    else:  # Tint times the painted wear, times the map if there is one.
        def multiply(a, b=None):
            mix = nodes.new('ShaderNodeMix')
            mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1
            links.new(a, mix.inputs['A'])
            if b:
                links.new(b, mix.inputs['B'])
            else:
                mix.inputs['B'].default_value = (*color, 1)
            return mix.outputs['Result']

        paint_node = nodes.new('ShaderNodeVertexColor')
        paint_node.layer_name = 'Color'
        base = multiply(paint_node.outputs['Color'])
        if 'color' in maps:
            TINTS[result.name] = [*color, 1]
            base = multiply(texture(maps['color']), base)
        links.new(base, shader.inputs['Base Color'])
    if 'rough' in maps:
        split = nodes.new('ShaderNodeSeparateColor')
        links.new(texture(maps['rough']), split.inputs['Color'])
        links.new(split.outputs['Green'], shader.inputs['Roughness'])
        if metallic:
            shader.inputs['Metallic'].default_value = metallic
    if 'normal' in maps:
        normal = nodes.new('ShaderNodeNormalMap')
        normal.inputs['Strength'].default_value = maps['bump']
        links.new(texture(maps['normal']), normal.inputs['Color'])
        links.new(normal.outputs['Normal'], shader.inputs['Normal'])
    MATERIALS[kind] = result


# ---------------------------------------------------------------- shapes
def to_blender(p):
    return (p[0], -p[2], p[1])


def to_scene(p):
    return (p[0], p[2], -p[1])


def make(kind, vertices, faces, recalc=True):
    mesh = bpy.data.meshes.new(kind)
    mesh.from_pydata([to_blender(v) for v in vertices], [], faces)
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
    obj = bpy.data.objects.new(kind, mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(MATERIALS[kind])
    PARTS[kind].append(obj)
    return obj


def rect(w, h, r, cx=0, cy=0, side=4, corner=8):
    """Rounded rectangle, anticlockwise from the bottom right corner."""
    arcs = [[(cx + sx * (w / 2 - r) + r * math.cos(math.radians(start + 90 * i / corner)),
              cy + sy * (h / 2 - r) + r * math.sin(math.radians(start + 90 * i / corner))) for i in range(corner + 1)]
            for sx, sy, start in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180))]
    points = []
    for i, arc in enumerate(arcs):
        a, b = arc[-1], arcs[(i + 1) % 4][0]
        points += arc + [(a[0] + (b[0] - a[0]) * j / side, a[1] + (b[1] - a[1]) * j / side) for j in range(1, side)]
    return points


def at(points, z):
    """Lifts a flat outline to z, a number or a function of x and y."""
    return [(x, y, z(x, y) if callable(z) else z) for x, y in points]


def loft(kind, loops, caps=True, closed=False):
    n = len(loops[0])
    vertices = [v for loop in loops for v in loop]
    faces = []
    for i in range(len(loops) if closed else len(loops) - 1):
        a, b = i * n, (i + 1) % len(loops) * n
        faces += [(a + j, a + (j + 1) % n, b + (j + 1) % n, b + j) for j in range(n)]
    if caps and not closed:
        faces += [tuple(range(len(vertices) - n, len(vertices)))] + ([tuple(range(n))] if caps is True else [])
    return make(kind, vertices, faces)


def lathe(kind, origin, axis, profile, segments=12, flutes=0.0, caps='end'):
    """Turned shape: (radius, distance along the axis) pairs, open where it is seated. Flutes pull every other point in."""
    origin, axis = Vector(origin), Vector(axis).normalized()
    side = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
    up = axis.cross(side)
    return loft(kind, [[tuple(origin + axis * t + (side * math.cos(math.tau * i / segments) + up * math.sin(math.tau * i / segments))
                              * r * (1 - flutes * (i % 2))) for i in range(segments)] for r, t in profile], caps)


def sweep(kind, points, half, segments=8, caps=True):
    """A bent bar; half gives its (width, height) radii at each point."""
    points = [Vector(p) for p in points]
    loops, ref = [], Vector((0, 0, 1))
    for i, p in enumerate(points):
        axis = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        across = (ref - axis * ref.dot(axis)).normalized()
        up = axis.cross(across)
        w, h = half[i] if isinstance(half, list) else half
        loops.append([tuple(p + across * math.cos(math.tau * k / segments) * w + up * math.sin(math.tau * k / segments) * h)
                      for k in range(segments)])
    return loft(kind, loops, caps)


def box(kind, size, centre, bevel=0.0, segments=1, turn=None):
    x, y, z = (s / 2 for s in size)
    corners = [Vector((sx * x, sy * y, sz * z)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    corners = [tuple((turn @ c if turn else c) + Vector(centre)) for c in corners]
    obj = make(kind, corners, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    if bevel:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, profile=.5, affect='EDGES')
        bm.to_mesh(obj.data)
        bm.free()
    return obj


def cut(target, cutters):
    """Boolean difference; the cut walls keep the cutter's material and are split off by `finish`."""
    for cutter in cutters:
        for bucket in PARTS.values():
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
    modifier.object, modifier.operation, modifier.solver, modifier.material_mode = cutter, 'DIFFERENCE', 'EXACT', 'TRANSFER'
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter)


def empty(name, position):
    obj = bpy.data.objects.new(name, None)
    obj.location = to_blender(position)
    bpy.context.scene.collection.objects.link(obj)


class Tube:
    """A convex 4:3 picture tube: a patch of a sphere with bowed edges, like the main TV's."""

    def __init__(self, cx, cy, w, h, corner, apex, ratio=1.7):
        self.cx, self.cy, self.w, self.h, self.corner, self.apex = cx, cy, w, h, corner, apex
        self.radius = ratio * math.hypot(w, h)

    def outline(self, grow=0.0):
        hw, hh = self.w / 2 + grow, self.h / 2 + grow
        return [(self.cx + x * (1 - .019 * (y / hh) ** 2), self.cy + y * (1 - .022 * (x / hw) ** 2))
                for x, y in rect(2 * hw, 2 * hh, self.corner + grow * .7)]

    def z(self, x, y):
        return self.apex - self.radius + math.sqrt(self.radius ** 2 - (x - self.cx) ** 2 - (y - self.cy) ** 2)

    def above(self, lift):
        return lambda x, y: self.z(x, y) + lift

    def build(self):
        for kind, grow, lift, rings in (('ScreenGlass', 0, 0, 7), ('ScreenReflection', .005, .005, 3)):
            edge = self.outline(grow)
            vertices, n = [(self.cx, self.cy, self.apex + lift)], len(edge)
            for ring in range(1, rings + 1):
                for x, y in edge:
                    x, y = self.cx + (x - self.cx) * ring / rings, self.cy + (y - self.cy) * ring / rings
                    vertices.append((x, y, self.z(x, y) + lift))
            faces = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]
            for ring in range(rings - 1):
                a, b = 1 + ring * n, 1 + (ring + 1) * n
                faces += [(a + j, b + j, b + (j + 1) % n, a + (j + 1) % n) for j in range(n)]
            mesh = make(kind, vertices, faces, recalc=False).data
            uv = mesh.uv_layers.new(name='UVMap')
            for loop in mesh.loops:
                x, y, _ = vertices[loop.vertex_index]
                uv.data[loop.index].uv = ((x - self.cx) / (self.w + 2 * grow) + .5, (y - self.cy) / (self.h + 2 * grow) + .5)
            mesh.shade_smooth()
            middle = Vector(to_blender((self.cx, self.cy, self.apex - self.radius)))
            mesh.normals_split_custom_set_from_vertices([(v.co - middle).normalized() for v in mesh.vertices])
        # Soft dark gasket, from the mask down to and under the edge of the glass.
        loft('Lip', [at(self.outline(grow), self.above(lift)) for grow, lift in
                     ((.032, -.006), (.026, .015), (.014, .015), (.006, .002), (-.012, -.008))], caps=False)
        empty('ScreenCenter', (self.cx, self.cy, self.apex))


# ---------------------------------------------------------------- paint and UVs
def paint(obj, color):
    """Colour per face corner: a colour, or a function of (point, vertex normal, face normal)."""
    layer = obj.data.color_attributes.get('Color') or obj.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for polygon in obj.data.polygons:
        for i in polygon.loop_indices:
            vertex = obj.data.vertices[obj.data.loops[i].vertex_index]
            value = color(to_scene(vertex.co), to_scene(vertex.normal), to_scene(polygon.normal)) if callable(color) else color
            layer.data[i].color = (*[min(max(c, 0), 1) for c in value], 1)
    return obj


def wear(obj):
    """Moulded parts: edges rubbed paler, a little dust on top, undersides fall off."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    values = []
    for vertex in bm.verts:
        turn = max((e.calc_face_angle_signed(0) for e in vertex.link_edges if len(e.link_faces) == 2), default=0)
        value = .76 + .18 * min(max(turn, 0), 1) * (.7 + .3 * math.sin(vertex.co.x * 9 + vertex.co.z * 7)) + .06 * max(vertex.normal.z, 0) ** 2 - .16 * max(-vertex.normal.z, 0)
        values.append(value)
    bm.free()
    layer = obj.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for loop in obj.data.loops:
        v = values[loop.vertex_index]
        layer.data[loop.index].color = (v, v, v, 1)


def box_uv(obj, tile, grain=None, offset=(0, 0), turn=None):
    """Flat UVs per face. With a grain axis (0 x, 1 y, 2 z), the wood's streaks (u) run along it."""
    layer = obj.data.uv_layers.get('UVMap') or obj.data.uv_layers.new(name='UVMap')
    back = turn.inverted() if turn else None
    for polygon in obj.data.polygons:
        normal = Vector(to_scene(polygon.normal))
        normal = back @ normal if back else normal
        axes = sorted(range(3), key=lambda a: abs(normal[a]))[:2]
        end = grain is not None and grain not in axes
        if grain in axes:
            axes = [grain] + [a for a in axes if a != grain]
        for i in polygon.loop_indices:
            p = Vector(to_scene(obj.data.vertices[obj.data.loops[i].vertex_index].co))
            p = back @ p if back else p
            layer.data[i].uv = (p[axes[0]] / tile * (.2 if end else 1) + offset[0], p[axes[1]] / tile + offset[1])
    return obj


def board(kind, size, centre, grain, bevel=.012, segments=2, tint=None, offset=None, turn=None, shape=None, rub=.5):
    """A piece of timber: its own grain direction and cut of the veneer, end grain, and rubbed edges."""
    obj = shape or box(kind, size, centre, bevel, segments, turn)
    tint = tint if tint is not None else rng.uniform(.86, 1.0)
    box_uv(obj, WOOD_TILE, grain, offset if offset is not None else rng.uniform(0, 1, 2), turn)
    back = turn.inverted() if turn else Matrix.Identity(3)
    seed = rng.uniform(0, 9)

    def color(p, _, face):
        n = [abs(c) for c in back @ Vector(face)]
        if max(n) < .985:  # The rounded edge: worn through to paler wood in places.
            patch = .5 + .5 * math.sin(p[0] * 5.1 + seed) * math.sin(p[1] * 6.3 + p[2] * 4.7 + seed * 2)
            value = tint * (.86 + rub * (.25 + .75 * patch ** 2))
            return value, value * .97, value * .92
        value = tint * (.62 if n[grain] > .9 else 1) * .82
        return value, value, value

    return paint(obj, color)


# ---------------------------------------------------------------- finish and export
def split_cuts(kind, obj):
    """Moves faces that kept a cutter's material to that material's own mesh."""
    for other, mat in MATERIALS.items():
        index = obj.data.materials.find(mat.name)
        if other not in PARTS or index <= 0:
            continue
        piece = obj.copy()
        piece.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(piece)
        for target, keep in ((obj, False), (piece, True)):
            bm = bmesh.new()
            bm.from_mesh(target.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index == index) != keep], context='FACES')
            for face in bm.faces:
                face.material_index = 0
            bm.to_mesh(target.data)
            bm.free()
        first = obj.data.materials[0]
        for target, keep in ((obj, first), (piece, mat)):
            target.data.materials.clear()
            target.data.materials.append(keep)
        PARTS[other].append(piece)


def finish(tiles=None, smooth=None):
    """Joins the parts by name into one mesh with one material each. Returns them by name."""
    tiles, smooth = tiles or {}, smooth or {}
    for kind in list(PARTS):
        for obj in list(PARTS[kind]):
            split_cuts(kind, obj)
    objects = {}
    for kind, bucket in PARTS.items():
        if not bucket:
            continue
        screen = kind.startswith('Screen')
        painted = MATERIALS[kind].node_tree.nodes.get('Color Attribute') is not None
        for obj in bucket:
            if not screen:
                if kind in TEXTURED and not obj.data.uv_layers:
                    box_uv(obj, tiles.get(kind, .3))
                if painted and not obj.data.color_attributes:
                    wear(obj)
        bpy.ops.object.select_all(action='DESELECT')
        for obj in bucket:
            obj.select_set(True)
        obj = bpy.context.view_layer.objects.active = bucket[0]
        if len(bucket) > 1:
            bpy.ops.object.join()
        objects[kind] = obj
        if screen:
            continue
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        if kind not in TEXTURED:
            while obj.data.uv_layers:
                obj.data.uv_layers.remove(obj.data.uv_layers[0])
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth.get(kind, 40)))
        modifier = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
        modifier.keep_sharp, modifier.weight = True, 80
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    for mesh in [m for m in bpy.data.meshes if not m.users]:
        bpy.data.meshes.remove(mesh)
    for kind, obj in objects.items():
        obj.name = obj.data.name = f'{kind} build'
    for kind, obj in objects.items():
        obj.name = obj.data.name = kind
    return objects


def export(path, max_triangles, max_kb, quality=70, uv_bits=13):
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = Path(tempfile.mkdtemp()) / 'raw.glb'
    total, low, high = 0, Vector((9, 9, 9)), Vector((-9, -9, -9))
    for obj in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        count = len(obj.data.polygons) if not obj.name.startswith('Screen') else sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total += count
        print(f'  {obj.name}: {count}')
        assert len(obj.data.materials) == 1, obj.name
        for v in obj.data.vertices:
            p = to_scene(v.co)
            low, high = Vector(map(min, low, p)), Vector(map(max, high, p))
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', export_animations=False, export_cameras=False,
                              export_lights=False, export_image_format='WEBP', export_image_quality=quality,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    images = pack(raw, path, uv_bits)
    raw.unlink()
    raw.parent.rmdir()
    kb = path.stat().st_size / 1024
    print(f'BUILT {path.name}: {total} triangles, {kb:.0f} KB, of which maps {images}; '
          f'min {[round(c, 3) for c in low]} max {[round(c, 3) for c in high]}')
    assert abs(low.y) < .002, 'must stand on its foot'
    assert total <= max_triangles, 'over the triangle budget'
    assert kb <= max_kb, 'over the download budget'


def coherent(triangles):
    """Orders triangles so neighbours follow each other, which the index codec stores in a byte or so."""
    edges = {}
    for t, (a, b, c) in enumerate(triangles):
        for e in ((a, b), (b, c), (c, a)):
            edges.setdefault((min(e), max(e)), []).append(t)
    done, order = np.zeros(len(triangles), bool), []
    for start in range(len(triangles)):
        stack = [start]
        while stack:
            t = stack.pop()
            if done[t]:
                continue
            done[t] = True
            order.append(t)
            a, b, c = triangles[t]
            stack += [n for e in ((a, b), (b, c), (c, a)) for n in edges[(min(e), max(e))] if not done[n]]
    return triangles[order]


def pack(source, target, uv_bits):
    """Meshopt with filters: rounded floats for positions and UVs, octahedral normals, 8-bit colours."""
    import ctypes
    from io_scene_gltf2.io.exp.meshopt import MeshoptEncoder
    settings = {'gltf_meshopt_extension': 'EXT_meshopt_compression'}
    MeshoptEncoder.load_library(settings)
    lib, name = settings['meshopt_encoder'], 'EXT_meshopt_compression'
    data = source.read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    gltf, binary = json.loads(data[20:20 + size]), data[28 + size:]
    for entry in gltf['materials']:  # The exporter drops the tint when there is a colour map as well.
        if entry['name'] in TINTS:
            entry['pbrMetallicRoughness']['baseColorFactor'] = TINTS[entry['name']]
    old_views, old_accessors = gltf['bufferViews'], gltf['accessors']
    views, accessors, blob, plain = [], [], bytearray(), 0
    types = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}

    def read(index):
        accessor = old_accessors[index]
        view = old_views[accessor['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[accessor['type']]
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        values = np.frombuffer(binary, types[accessor['componentType']], accessor['count'] * width, start).reshape(-1, width)
        return values / np.iinfo(values.dtype).max if accessor.get('normalized') else values

    # Meshes share one buffer view per kind of data: less JSON, and longer streams pack better.
    streams = {}

    def store(raw, stride, mode, filter_name, accessor, separate=None):
        key = (stride, mode, filter_name, separate)
        stream = streams.setdefault(key, dict(rows=[], count=0, users=[]))
        stream['users'].append((len(accessors), stream['count'] * stride))
        stream['rows'].append(raw)
        stream['count'] += len(raw)
        accessors.append(dict(count=len(raw), **accessor))
        return len(accessors) - 1

    def flush():
        nonlocal plain
        for (stride, mode, filter_name, _), stream in streams.items():
            raw, count = np.concatenate(stream['rows']), stream['count']
            encoded = triangles_of(raw) if mode == 'TRIANGLES' else vertices(raw, stride)
            while len(blob) % 4:
                blob.append(0)
            extension = dict(buffer=0, byteOffset=len(blob), byteLength=len(encoded), byteStride=stride, count=count, mode=mode)
            if filter_name:
                extension['filter'] = filter_name
            blob.extend(encoded)
            view = dict(buffer=1, byteOffset=plain, byteLength=count * stride, target=34963 if mode == 'TRIANGLES' else 34962,
                        extensions={name: extension})
            if mode != 'TRIANGLES':
                view['byteStride'] = stride
            plain += (count * stride + 3) // 4 * 4
            views.append(view)
            for accessor, offset in stream['users']:
                accessors[accessor].update(dict(bufferView=len(views) - 1), **(dict(byteOffset=offset) if offset else {}))

    def triangles_of(index):
        index = np.ascontiguousarray(index, np.uint32)
        bound = lib.encodeIndexBufferBound(len(index), int(index.max()) + 1)
        out = (ctypes.c_ubyte * bound)()
        return bytes(out[:lib.encodeIndexBuffer(out, bound, index.ctypes.data_as(ctypes.c_void_p), len(index))])

    def vertices(raw, stride):
        raw = np.ascontiguousarray(raw)
        bound = lib.encodeVertexBufferBound(len(raw), stride)
        out = (ctypes.c_ubyte * bound)()
        return bytes(out[:lib.encodeVertexBuffer(out, bound, raw.ctypes.data_as(ctypes.c_void_p), len(raw), stride)])

    def rounded(values, bits):
        values = np.ascontiguousarray(values, np.float32)
        out = np.empty((len(values), values.shape[1] * 4), np.uint8)
        lib.encodeFilterExp(out.ctypes.data_as(ctypes.c_void_p), len(values), out.shape[1], bits,
                            values.ctypes.data_as(ctypes.c_void_p), 2)
        return out

    for mesh in gltf['meshes']:
        screen = mesh['name'].startswith('Screen')
        for primitive in mesh['primitives']:
            # Corners that differ by less than the packing's own steps become one vertex.
            columns = [np.round(read(old).astype(np.float64)[:, :3] * steps) for key, old in primitive['attributes'].items()
                       for steps in [dict(POSITION=2048, NORMAL=200, TEXCOORD_0=2048, COLOR_0=42)[key]]]
            _, keep, same = np.unique(np.hstack(columns), axis=0, return_index=True, return_inverse=True)
            triangles = keep[same.ravel()[read(primitive['indices']).ravel()]].reshape(-1, 3)
            triangles = coherent(triangles)
            _, first, inverse = np.unique(triangles.ravel(), return_index=True, return_inverse=True)
            rank = np.empty(len(first), np.int64)
            rank[np.argsort(first)] = np.arange(len(first))
            order = triangles.ravel()[np.sort(first)]
            index = rank[inverse].astype(np.uint32)
            attributes = {}
            for key, old in primitive['attributes'].items():
                values, count = read(old)[order], len(order)
                apart = mesh['name'] if screen else None  # The glass keeps finer steps.
                if key == 'POSITION':
                    attributes[key] = store(rounded(values, 16 if screen else 12), 12, 'ATTRIBUTES', 'EXPONENTIAL', dict(
                        componentType=5126, type='VEC3', min=[round(float(c), 4) for c in values.min(0)], max=[round(float(c), 4) for c in values.max(0)]), apart)
                elif key == 'NORMAL':
                    unit = np.zeros((count, 4), np.float32)
                    unit[:, :3] = values
                    out = np.empty((count, 8), np.uint8)
                    lib.encodeFilterOct(out.ctypes.data_as(ctypes.c_void_p), count, 8, 13 if screen else 8, unit.ctypes.data_as(ctypes.c_void_p))
                    attributes[key] = store(out, 8, 'ATTRIBUTES', 'OCTAHEDRAL', dict(componentType=5122, normalized=True, type='VEC3'), apart)
                elif key == 'TEXCOORD_0':
                    attributes[key] = store(rounded(values, 15 if screen else uv_bits), 8, 'ATTRIBUTES', 'EXPONENTIAL', dict(componentType=5126, type='VEC2'), apart)
                elif key == 'COLOR_0':
                    color = np.full((count, 4), 255, np.uint8)
                    level = np.clip(values[:, :3], 0, 1) * 255
                    color[:, :3] = np.where(level > 64, np.minimum(np.round(level / 12) * 12, 255), np.round(level))
                    attributes[key] = store(color, 4, 'ATTRIBUTES', None, dict(componentType=5121, normalized=True, type='VEC4'))
            assert count < 65536
            primitive['indices'] = store(index, 2, 'TRIANGLES', None, dict(componentType=5123, type='SCALAR'))
            primitive['attributes'] = attributes
    flush()
    sizes = {}
    for image in gltf.get('images', []):
        view = old_views[image['bufferView']]
        while len(blob) % 4:
            blob.append(0)
        start = view.get('byteOffset', 0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=view['byteLength']))
        blob.extend(binary[start:start + view['byteLength']])
        image['bufferView'] = len(views) - 1
        sizes[image['name']] = f"{view['byteLength'] / 1024:.0f} KB"
    while len(blob) % 4:
        blob.append(0)
    gltf['bufferViews'], gltf['accessors'] = views, accessors
    gltf['buffers'] = [dict(byteLength=len(blob)), dict(byteLength=plain, extensions={name: dict(fallback=True)})]
    for key in ('extensionsUsed', 'extensionsRequired'):
        gltf[key] = sorted({*gltf.get(key, []), name, 'KHR_mesh_quantization'})
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    target.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text
                       + struct.pack('<II', len(blob), 0x004E4942) + blob)
    return sizes
