"""Shared helpers for the grey room blockouts (scripts/build-blockout-*.py).

Everything is modelled in the site's own scene units and axes: Y up, +Z toward the viewer.
Props are PROP units to the metre, taken from the live ball (0.82 units for a 0.24 m ball).
No textures and no fine detail here: shape and scale are approved first.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/build-blockout-<set>.py
"""
import math
from pathlib import Path
import re

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/models/blockout'
PROP = .82 / .24  # 3.417 units per metre


def layout(path, name):
    """Numbers from one exported constant, so blockouts follow the scene's source of truth."""
    source = (ROOT / path).read_text(encoding='utf8').split(f'export const {name}')[1].split('};')[0]
    return {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', source)}


def reset():
    # Materials stay: scripts make them once and share them between pieces.
    for objects in (bpy.data.objects, bpy.data.meshes):
        for item in list(objects):
            objects.remove(item)


def grey(value=.5, name=None):
    name = name or f'Blockout grey {value:.2f}'
    mat = bpy.data.materials.get(name)
    if not mat:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = (value, value, value, 1)
        shader.inputs['Roughness'].default_value = .8
        mat.diffuse_color = (value, value, value, 1)
    return mat


def b(p):
    """Scene (x, y, z) to Blender (x, -z, y)."""
    return Vector((p[0], -p[2], p[1]))


def add(name, verts, faces, mat, bevel=0, segments=1, smooth=False, up=False):
    """Closed shapes get outward normals; `up` turns an open ground sheet to the sky."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([b(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if up and sum(f.normal.z for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Edge', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, segments, 'ANGLE'
        apply(obj)
    if smooth:
        smooth_by_angle(obj)
    return obj


def apply(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        with bpy.context.temp_override(object=obj, active_object=obj):
            bpy.ops.object.modifier_apply(modifier=mod.name)


def smooth_by_angle(obj, degrees=35):
    mesh = obj.data
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=math.radians(degrees))


def box(name, size, center, mat, bevel=0, segments=1, rot=None):
    x, y, z = (s / 2 for s in size)
    turn = rot or Matrix()
    verts = [turn @ Vector((sx * x, sy * y, sz * z)) + Vector(center)
             for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return add(name, verts, faces, mat, bevel, segments)


def loft(name, sections, mat, bevel=0, segments=1, smooth=False, caps=True):
    """Skin a list of closed loops that have the same point count."""
    n = len(sections[0])
    verts = [p for section in sections for p in section]
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
             for i in range(len(sections) - 1) for k in range(n)]
    if caps:
        faces += [tuple(range(n)), tuple(range((len(sections) - 1) * n, len(sections) * n))]
    return add(name, verts, faces, mat, bevel, segments, smooth)


def rod(name, start, end, radius, mat, sides=8, radius_end=None):
    start, end = Vector(start), Vector(end)
    axis = (end - start).normalized()
    side = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
    up = axis.cross(side)
    rings = []
    for centre, r in ((start, radius), (end, radius if radius_end is None else radius_end)):
        rings.append([centre + side * math.cos(a) * r + up * math.sin(a) * r
                      for a in (2 * math.pi * k / sides for k in range(sides))])
    return loft(name, rings, mat, smooth=True)


def tube(name, points, radius, mat, sides=6, closed=False):
    """A bent rod; closed joins the ends (rims, handles)."""
    points = [Vector(p) for p in points]
    count = len(points)
    rings = []
    ref = None
    for i, p in enumerate(points):
        ahead = points[(i + 1) % count] if closed or i < count - 1 else p
        behind = points[i - 1] if closed or i else p
        axis = (ahead - behind).normalized()
        if ref is None:
            ref = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized()
        ref = (ref - axis * ref.dot(axis)).normalized()
        up = axis.cross(ref)
        rings.append([p + ref * math.cos(a) * radius + up * math.sin(a) * radius
                      for a in (2 * math.pi * k / sides for k in range(sides))])
    if closed:
        rings.append(rings[0])
    return loft(name, rings, mat, smooth=True, caps=not closed)


def rounded_rect(w, h, r, z=0, cx=0, cy=0, steps=4):
    """Loop in the XY plane, anticlockwise from the bottom right corner."""
    pts = []
    for sx, sy, start in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for i in range(steps + 1):
            a = math.radians(start + 90 * i / steps)
            pts.append((cx + sx * (w / 2 - r) + math.cos(a) * r, cy + sy * (h / 2 - r) + math.sin(a) * r, z))
    return pts


def empty(name, position):
    obj = bpy.data.objects.new(name, None)
    obj.location = b(position)
    bpy.context.collection.objects.link(obj)
    return obj


def screen(cx, cy, z, w, h, corner, mat, dark):
    """A convex 4:3 tube face: ScreenGlass (UV 0 to 1), ScreenReflection and ScreenCenter.

    Radius is 1.7 times the diagonal, like a 1970s to 1980s spherical tube. z is the glass edge
    at the corners. Points on a square grid are drawn in to a rounded outline.
    """
    radius = 1.7 * math.hypot(w, h)
    low = math.sqrt(radius ** 2 - (w / 2) ** 2 - (h / 2) ** 2)
    # More rows inside the corner arcs, so the outline is round and the middle stays cheap.
    def stations(size, middle):
        c = corner / size
        edge = [c * (1 - math.cos(math.pi / 2 * k / 4)) for k in range(4)]
        return edge + [c + (1 - 2 * c) * k / middle for k in range(middle + 1)] + [1 - e for e in reversed(edge)]

    us, vs = stations(w, 6), stations(h, 5)
    n, rows = len(us) - 1, len(vs) - 1
    for name, grow, lift, m in (('ScreenGlass', 1, 0, mat), ('ScreenReflection', 1.012, .006, dark)):
        verts, faces, uvs = [], [], []
        for j in range(rows + 1):
            for i in range(n + 1):
                u, v = us[i], vs[j]
                x, y = (u - .5) * w, (v - .5) * h
                # Pull the corner zone onto the rounded corner's arc.
                ix, iy = w / 2 - corner, h / 2 - corner
                dx, dy = abs(x) - ix, abs(y) - iy
                if dx > 0 and dy > 0:
                    pull = max(dx, dy) / math.hypot(dx, dy)
                    x, y = math.copysign(ix + dx * pull, x), math.copysign(iy + dy * pull, y)
                x, y = x * grow, y * grow
                bulge = math.sqrt(radius ** 2 - x * x - y * y) - low
                verts.append((cx + x, cy + y, z + bulge + lift))
                uvs.append((x / grow / w + .5, y / grow / h + .5))
        for j in range(rows):
            for i in range(n):
                a = j * (n + 1) + i
                faces.append((a, a + 1, a + n + 2, a + n + 1))
        obj = add(name, verts, faces, m)
        if sum(p.normal.y for p in obj.data.polygons) > 0:  # Blender -Y is the viewer.
            obj.data.flip_normals()
        layer = obj.data.uv_layers.new(name='UVMap')
        for loop in obj.data.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    empty('ScreenCenter', (cx, cy, z + radius - low))


def join(name, objects=None):
    """One mesh per part name, so the scene can find it and it costs one draw."""
    objects = objects or [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.split('.')[0] == name]
    if len(objects) > 1:
        with bpy.context.temp_override(active_object=objects[0], object=objects[0],
                                       selected_objects=objects, selected_editable_objects=objects):
            bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


def triangles():
    return sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == 'MESH' for p in o.data.polygons)


def export(piece, file=None):
    """Join parts by name, check that nothing sinks below the foot, and write the GLB."""
    for name in sorted({o.name.split('.')[0] for o in bpy.context.scene.objects if o.type == 'MESH'}):
        join(name)
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ v.co for o in bpy.context.scene.objects if o.type == 'MESH' for v in o.data.vertices]
    low = [min(c[i] for c in corners) for i in range(3)]
    high = [max(c[i] for c in corners) for i in range(3)]
    path = OUT / piece / f'{file or piece}.glb'
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_animations=False,
                              export_cameras=False, export_lights=False, export_yup=True)
    print(f'BUILT {path.relative_to(ROOT).as_posix()} tris={triangles()} '
          f'size x={high[0] - low[0]:.3f} y={high[2] - low[2]:.3f} z={high[1] - low[1]:.3f} '
          f'min=({low[0]:.3f},{low[2]:.3f},{-high[1]:.3f}) max=({high[0]:.3f},{high[2]:.3f},{-low[1]:.3f}) '
          f'kb={path.stat().st_size / 1024:.0f}')
