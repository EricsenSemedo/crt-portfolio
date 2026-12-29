"""Build the main TV (the middle, Projects set): an original late-1990s curved-tube living room CRT.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python \
  scripts/build-tv-main.py -- --output public/models/tv-main/tv-main.glb

Shape checks (never the live page): add --render DIR --shots front,quarter,side,back,rake
Black outlines for the silhouette check: --shots sil-front,sil-quarter,sil-side

Real-life metres, Y up, front +Z, foot at the origin, like Television_01. Sizes were measured from
the sets listed in docs/room-references/tv-main.md. Textures are procedural; no downloads.
"""
import argparse
import math
from pathlib import Path
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path)
parser.add_argument('--render', type=Path)
parser.add_argument('--shots', default='front')
parser.add_argument('--samples', type=int, default=48)
parser.add_argument('--width', type=int, default=1600)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

MAX_TRIANGLES = 14000
# Glass: a 27 inch 4:3 tube, spherical, radius 1.65 x the diagonal.
GLASS_W, GLASS_H, GLASS_Y = .548, .411, .366
RADIUS = 1.65 * math.hypot(GLASS_W, GLASS_H)
# Cabinet. ZF is the bezel's front plane; the depth is centred on the origin.
HALF_W, BOTTOM, TOP = .345, .014, .630
ZF = .275
APEX = ZF + .004  # The tube's crown sits just behind the bowed bezel front.
SIDE, CORNER = 8, 7  # Loop segments per straight side and per corner.

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def periodic_noise(size, low, high, seed):
    # Band-limited noise that tiles, from a filtered random spectrum. low/high are cycles per tile.
    spectrum = np.fft.fft2(np.random.default_rng(seed).standard_normal((size, size)))
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size))
    noise = np.fft.ifft2(spectrum * np.exp(-(f / high) ** 2) * (1 - np.exp(-(f / low) ** 2))).real
    return noise / noise.std()


def save_image(name, rgb, colorspace):
    size = rgb.shape[0]
    image = bpy.data.images.new(name, size, size, alpha=False)
    image.colorspace_settings.name = colorspace
    pixels = np.ones((size, size, 4), np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(Path(tempfile.mkdtemp()) / f'{name}.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    return image


def plastic_maps():
    # Moulded ABS: a fine leathery grain, plus handling marks and hairline scuffs in the roughness.
    size = 512
    height = periodic_noise(size, 40, 90, 1)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .06
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .06
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    smudge = np.clip(periodic_noise(size, 1, 5, 2) * .5, -1, 1)
    rough = .54 + .03 * smudge + .025 * np.clip(height, -1.5, 1.5)
    rng = np.random.default_rng(4)
    for _ in range(26):
        x, y, angle, length = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(-.5, .5), rng.integers(20, 110)
        t = np.arange(length)
        rough[(y + t * math.sin(angle)).astype(int) % size, (x + t * math.cos(angle)).astype(int) % size] -= .1
    orm = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
    return save_image('plastic-normal', n * .5 + .5, 'Non-Color'), save_image('plastic-rough', orm, 'Non-Color')


NORMAL_MAP, ROUGH_MAP = plastic_maps()


def material(name, color, roughness, plastic=False, metallic=0.0, emission=0.0, alpha=1.0, vertex_color=False):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    nodes, links = result.node_tree.nodes, result.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    result.use_backface_culling = True
    if emission:
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = emission
    if alpha < 1:
        shader.inputs['Alpha'].default_value = alpha
        result.surface_render_method = 'BLENDED'
    if vertex_color:
        mix, attribute = nodes.new('ShaderNodeMix'), nodes.new('ShaderNodeVertexColor')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        attribute.layer_name = 'Color'
        mix.inputs['Factor'].default_value = 1
        links.new(attribute.outputs['Color'], mix.inputs['A'])
        mix.inputs['B'].default_value = (*color, 1)
        links.new(mix.outputs['Result'], shader.inputs['Base Color'])
    if plastic:
        rough, split = nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeSeparateColor')
        rough.image = ROUGH_MAP
        links.new(rough.outputs['Color'], split.inputs['Color'])
        links.new(split.outputs['Green'], shader.inputs['Roughness'])
        grain, normal = nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeNormalMap')
        grain.image = NORMAL_MAP
        normal.inputs['Strength'].default_value = .5
        links.new(grain.outputs['Color'], normal.inputs['Color'])
        links.new(normal.outputs['Normal'], shader.inputs['Normal'])
    return result


MATERIALS = {
    'Cabinet': material('Cabinet plastic', (.027, .0275, .031), .6, plastic=True, vertex_color=True),
    'Bezel': material('Bezel plastic', (.034, .0345, .039), .5, plastic=True, vertex_color=True),
    'Back': material('Back cover plastic', (.022, .0225, .025), .65, plastic=True, vertex_color=True),
    'Lip': material('Tube gasket', (.006, .006, .007), .75),
    'Grille': material('Speaker grille', (.012, .012, .0135), .5),
    'Vents': material('Vent and speaker shadow', (.003, .003, .003), .95),
    'Buttons': material('Button plastic', (.070, .071, .078), .38),
    'Sockets': material('Sockets', (1, 1, 1), .35, vertex_color=True),
    'StandbyLight': material('Standby light', (1, .03, .015), .3, emission=2.5),
    'ScreenGlass': material('Screen glass', (.012, .014, .015), .22),
    'ScreenReflection': material('Screen reflection', (.02, .02, .022), .05, alpha=.16),
}
parts = {name: [] for name in MATERIALS}


# ---------------------------------------------------------------- mesh helpers
def blender(x, y, z):
    return (x, -z, y)  # Y-up, +Z to the viewer, into Blender's Z-up.


def make(kind, vertices, faces, recalc=True):
    mesh = bpy.data.meshes.new(kind)
    mesh.from_pydata([blender(*v) for v in vertices], [], faces)
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
    obj = bpy.data.objects.new(kind, mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(MATERIALS[kind])
    parts[kind].append(obj)
    return obj


def outline(x0, x1, y0, y1, radii, side=SIDE, corner=CORNER):
    # Rounded rectangle, anticlockwise from the bottom right corner; radii are BR, TR, TL, BL.
    if not isinstance(radii, tuple):
        radii = (radii,) * 4
    corners = [(x1, y0, -1, 1, -90), (x1, y1, -1, -1, 0), (x0, y1, 1, -1, 90), (x0, y0, 1, 1, 180)]
    arcs = []
    for (cx, cy, sx, sy, start), r in zip(corners, radii):
        arcs.append([(cx + sx * r + r * math.cos(math.radians(start + 90 * i / corner)),
                      cy + sy * r + r * math.sin(math.radians(start + 90 * i / corner))) for i in range(corner + 1)])
    points = []
    for i, arc in enumerate(arcs):
        points += arc
        a, b = arc[-1], arcs[(i + 1) % 4][0]
        points += [(a[0] + (b[0] - a[0]) * j / side, a[1] + (b[1] - a[1]) * j / side) for j in range(1, side)]
    return points


def glass_outline(grow=0.0):
    # The tube's edges bow outwards, so the corners pull in by a few millimetres.
    hw, hh = GLASS_W / 2 + grow, GLASS_H / 2 + grow
    return [(x * (1 - .019 * (y / hh) ** 2), GLASS_Y + y * (1 - .022 * (x / hw) ** 2))
            for x, y in outline(-hw, hw, -hh, hh, .021 + grow * .6)]


def glass_z(x, y):
    return APEX - RADIUS + math.sqrt(RADIUS ** 2 - x * x - (y - GLASS_Y) ** 2)


def smooth(t):
    t = min(max(t, 0), 1)
    return t * t * (3 - 2 * t)


def face_z(x, y):
    # The bezel front bows across its width and swells forward in the chin.
    return ZF + .010 * (1 - (x / HALF_W) ** 2) + .011 * smooth((.124 - y) / .016)


def loft(kind, loops, caps=True, closed=False):
    count = len(loops[0])
    vertices = [v for loop in loops for v in loop]
    faces = []
    for i in range(len(loops) if closed else len(loops) - 1):
        a, b = i * count, (i + 1) % len(loops) * count
        faces += [(a + j, a + (j + 1) % count, b + (j + 1) % count, b + j) for j in range(count)]
    if caps and not closed:
        faces += [tuple(range(count)), tuple(range(len(vertices) - count, len(vertices)))]
    return make(kind, vertices, faces)


def flat(points, z):
    return [(x, y, z) for x, y in points]


def box(kind, x0, x1, y0, y1, z0, z1, r=.002, corner=2, bevel=0.0):
    # Extruded rounded rectangle; the front (z1) edge gets a small round.
    grow = lambda d: outline(x0 + d, x1 - d, y0 + d, y1 - d, max(r - d, .0003), 1, corner)
    loops = [flat(grow(0), z0)]
    if bevel:
        loops += [flat(grow(0), z1 - bevel), flat(grow(bevel * .3), z1 - bevel * .3)]
    return loft(kind, loops + [flat(grow(bevel), z1)])


def lathe(kind, x, y, profile, segments=12):
    # profile: (radius, z) pairs from the back outwards, capped at both ends.
    return loft(kind, [[(x + r * math.cos(math.tau * i / segments), y + r * math.sin(math.tau * i / segments), z)
                        for i in range(segments)] for r, z in profile])


def cut(target, cutters):
    # Boolean difference. Cut walls keep the cutter's dark material and are split off afterwards.
    for cutter in cutters:
        for bucket in parts.values():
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


# ---------------------------------------------------------------- the tube
def tube_shell(kind, grow, lift, rings):
    edge = glass_outline(grow)
    vertices, count = [(0, GLASS_Y, APEX + lift)], len(edge)
    for ring in range(1, rings + 1):
        t = ring / rings
        for x, y in edge:
            px, py = x * t, GLASS_Y + (y - GLASS_Y) * t
            vertices.append((px, py, glass_z(px, py) + lift))
    faces = [(0, 1 + j, 1 + (j + 1) % count) for j in range(count)]
    for ring in range(rings - 1):
        a, b = 1 + ring * count, 1 + (ring + 1) * count
        faces += [(a + j, b + j, b + (j + 1) % count, a + (j + 1) % count) for j in range(count)]
    obj = make(kind, vertices, faces, recalc=False)
    mesh = obj.data
    # Straight-on projection over the glass's own bounds: 0 to 1 both ways, no skew.
    uv = mesh.uv_layers.new(name='UVMap')
    w, h = GLASS_W + 2 * grow, GLASS_H + 2 * grow
    for loop in mesh.loops:
        x, y, _ = vertices[loop.vertex_index]
        uv.data[loop.index].uv = (x / w + .5, (y - GLASS_Y) / h + .5)
    mesh.shade_smooth()
    centre = Vector(blender(0, GLASS_Y, APEX - RADIUS))
    mesh.normals_split_custom_set_from_vertices([(v.co - centre).normalized() for v in mesh.vertices])


tube_shell('ScreenGlass', 0, 0, 8)
tube_shell('ScreenReflection', .0015, .0015, 6)
# Dark gasket: a soft roll from the bezel down to, and under, the edge of the glass.
loft('Lip', [[(x, y, glass_z(x, y) + dz) for x, y in glass_outline(grow)] for grow, dz in
             [(.0105, -.004), (.0095, .0035), (.0075, .0052), (.0050, .0046), (.0022, .0008), (-.004, -.0025)]], caps=False)

# ---------------------------------------------------------------- bezel
def bezel_outline(inset):
    r = lambda base: max(base - inset, .004)
    return outline(-HALF_W + inset, HALF_W - inset, BOTTOM + inset, TOP - inset, (r(.028), r(.036), r(.036), r(.028)))


loops = [flat(bezel_outline(.0025), ZF - .078), flat(bezel_outline(0), ZF - .0755)]
ROUND = .024  # Thick, soft front edge.
for step in range(5):
    a = math.radians(90 * step / 4)
    loops.append([(x, y, face_z(x, y) - ROUND * (1 - math.sin(a))) for x, y in bezel_outline(ROUND * .85 * (1 - math.cos(a)))])
outer, mouth = bezel_outline(ROUND * .85), glass_outline(.028)
for t in [.73, .89, 1]:
    loop = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(outer, mouth)]
    loops.append([(x, y, face_z(x, y)) for x, y in loop])
for grow, drop in [(.0258, .0006), (.0240, .0026), (.0230, .0056)]:
    loops.append([(x, y, face_z(x, y) - drop) for x, y in glass_outline(grow)])
loops.append([(x, y, glass_z(x, y) + .0030) for x, y in glass_outline(.0088)])
loops.append([(x, y, glass_z(x, y) - .012) for x, y in glass_outline(.0088)])
loops.append(flat(glass_outline(.0088), ZF - .078))
bezel = loft('Bezel', loops, closed=True)

# Chin: a speaker either side, and one shallow bay with the front sockets, the light and the buttons.
SPEAKERS = [(-.318, -.128), (.128, .318)]
SPEAKER_Y = (.041, .099)
BAY = (-.108, .108, .047, .093)
bay_floor = face_z(BAY[1], .075) - .010
pocket_loop = lambda x0, x1, y0, y1, r, inset: outline(x0 + inset, x1 - inset, y0 + inset, y1 - inset, r - inset, 4, 4)
cutters = []
for x0, x1 in SPEAKERS:
    cutters.append(loft('Vents', [flat(pocket_loop(x0, x1, *SPEAKER_Y, .012, 0), z) for z in (ZF - .012, ZF + .05)]))
cut(bezel, cutters)
bay_cutter = loft('Bezel', [flat(pocket_loop(*BAY, .010, 0), z) for z in (bay_floor, ZF + .05)])
cut(bezel, [bay_cutter])
for rect, r in [((*SPEAKERS[0], *SPEAKER_Y), .012), ((*SPEAKERS[1], *SPEAKER_Y), .012), (BAY, .010)]:
    # A fine raised rim rolls each opening's edge over.
    loft('Bezel', [[(x, y, face_z(x, y) + dz) for x, y in pocket_loop(*rect, r, inset)] for inset, dz in
                   [(-.0030, -.0010), (-.0022, .0009), (-.0006, .0013), (.0010, .0003), (.0012, -.0060)]], caps=False)
for x0, x1 in SPEAKERS:
    # Horizontal louvres that follow the bow of the chin.
    rows, r = 8, .012
    pitch = (SPEAKER_Y[1] - SPEAKER_Y[0]) / rows
    for row in range(rows):
        y = SPEAKER_Y[0] + pitch * (row + .5)
        near = max(r - min(y - SPEAKER_Y[0], SPEAKER_Y[1] - y), 0)
        inset = r - math.sqrt(r * r - near * near) - .0008
        steps, loops = 4, []
        for i in range(steps + 1):
            x = x0 + inset + (x1 - x0 - 2 * inset) * i / steps
            z = face_z(x, y) - .0012
            half = pitch * .33
            loops.append([(x, y - half, z - .009), (x, y - half, z - .0012), (x, y - half * .55, z), (x, y + half * .55, z),
                          (x, y + half, z - .0012), (x, y + half, z - .009)])
        loft('Grille', loops)


def paint(obj, color):
    layer = obj.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for item in layer.data:
        item.color = (*color, 1)
    return obj


def rca(x, y, z, color, front=True):
    # Coloured collar, bare metal sleeve, dark bore. The rear ones face the wall, so they are plainer.
    collar = [(.0066, z - .002), (.0066, z + .0022), (.0060, z + .0028), (.0040, z + .0028)]
    paint(lathe('Sockets', x, y, collar if front else [collar[0], collar[2]], 16 if front else 8), color)
    paint(lathe('Sockets', x, y, [(.0042, z + .002), (.0042, z + .0062), (.0032, z + .0062), (.0030, z + .0030)], 12 if front else 8), (.42, .42, .42))
    paint(lathe('Sockets', x, y, [(.0029, z + .0032), (.0029, z + .0036)], 6), (.004, .004, .004))


YELLOW, WHITE, RED, BLACK = (.62, .40, .02), (.60, .59, .55), (.50, .02, .02), (.015, .015, .016)
for x, color in [(-.090, YELLOW), (-.070, WHITE), (-.050, RED)]:
    rca(x, .070, bay_floor, color)
paint(lathe('Sockets', -.029, .070, [(.0046, bay_floor - .002), (.0046, bay_floor + .002), (.0040, bay_floor + .0026), (.0022, bay_floor + .0026),
                                    (.0020, bay_floor + .0004)], 12), BLACK)
# Four rocker halves, a menu key and a larger power key, all rising from the bay floor.
for x, half in [(-.004, .0055), (.0145, .0075), (.0305, .0075), (.049, .0075), (.065, .0075)]:
    box('Buttons', x - half, x + half, .0645, .0755, bay_floor - .002, bay_floor + .0062, .0026, 2, .0016)
box('Buttons', .0855, .1005, .0625, .0775, bay_floor - .002, bay_floor + .0066, .0070, 4, .0018)
lathe('StandbyLight', .0780, .0700, [(.0019, bay_floor - .001), (.0019, bay_floor + .0008), (.0014, bay_floor + .0017), (.0005, bay_floor + .0021)], 10)

# ---------------------------------------------------------------- cabinet and back
def shell_loop(half, y0, y1, r, z):
    return flat(outline(-half, half, y0, y1, r), z)


cabinet = loft('Cabinet', [
    shell_loop(.3335, .026, .6180, .036, ZF - .070), shell_loop(.3335, .026, .6180, .036, ZF - .0805),
    shell_loop(.3385, .0205, .6235, .038, ZF - .0810), shell_loop(.3400, .0190, .6250, .039, ZF - .0830),
    shell_loop(.3385, .0190, .6235, .040, ZF - .150), shell_loop(.3340, .0195, .6190, .042, ZF - .2060),
    shell_loop(.3320, .0210, .6170, .042, ZF - .2090), shell_loop(.3270, .0260, .6120, .040, ZF - .2095)])
# Plinth: the set rests on this, tucked in under the front so the bezel reads as floating.
plinth = lambda grow, y: [(x, y, z) for x, z in [(-.265 - grow, ZF - .030 + grow), (-.262 - grow, ZF - .10), (-.185 - grow, ZF - .430 - grow),
                          (.185 + grow, ZF - .430 - grow), (.262 + grow, ZF - .10), (.265 + grow, ZF - .030 + grow)]]
loft('Cabinet', [plinth(-.003, 0), plinth(0, .003), plinth(0, .034)])

taper = [(.3260, .0270, .6110, .040, -.2050), (.3260, .0270, .6110, .040, -.2125), (.3300, .0230, .6150, .042, -.2130),
         (.3290, .0220, .6140, .043, -.2165), (.3180, .0230, .6030, .048, -.2420), (.2980, .0240, .5780, .052, -.2720),
         (.2400, .0280, .4990, .050, -.3920), (.2260, .0290, .4790, .044, -.4160), (.2180, .0300, .4680, .038, -.4420),
         (.2110, .0310, .4590, .034, -.5380), (.2085, .0335, .4565, .032, -.5430), (.2040, .0380, .4520, .028, -.5450)]
back = loft('Back', [shell_loop(half, y0, y1, r, ZF + z) for half, y0, y1, r, z in taper])
REAR = ZF - .545


def slot(center, size, rotation):
    # A louvre cutter with rounded-off ends is not worth its triangles at this size: plain box.
    obj = box('Vents', -size[0] / 2, size[0] / 2, -size[1] / 2, size[1] / 2, -size[2] / 2, size[2] / 2, .0004, 1)
    obj.data.transform(Matrix.Translation(blender(*center)) @ rotation)
    return obj


cutters = []
side_angle = math.atan2(.298 - .240, .120)
for sign in (-1, 1):
    for row in range(14):
        cutters.append(slot((sign * .269, .110 + row * .020, ZF - .332), (.016, .0080, .100),
                            Matrix.Rotation(sign * side_angle, 4, 'Z')))
top_angle = math.atan2(.578 - .499, .120)
for column in range(16):
    cutters.append(slot((-.1725 + column * .023, .5385, ZF - .332), (.0090, .016, .090), Matrix.Rotation(-top_angle, 4, 'X')))
cut(back, cutters)
av = loft('Back', [flat(pocket_loop(-.180, .040, .066, .172, .010, 0), z) for z in (REAR - .05, REAR + .012)])
cut(back, [av])
# Housing over the tube's neck, a rating plate, screws and the power lead's strain relief.
loft('Back', [flat(outline(-.085 + i, .085 - i, .215 + i, .405 - i, .030 - i, 3, 4), z) for i, z in
              [(-.006, REAR + .004), (0, REAR - .001), (.003, REAR - .018), (.0055, REAR - .0215), (.010, REAR - .023)]])
loft('Buttons', [flat(outline(.098 + i, .188 - i, .090 + i, .150 - i, .003, 1, 2), z) for i, z in [(0, REAR + .003), (0, REAR - .0008), (.0005, REAR - .0011)]])
for x, y in [(-.186, .052), (.186, .052), (-.186, .425), (.186, .425), (0, .430)]:
    paint(lathe('Sockets', x, y, [(.0050, REAR + .003), (.0050, REAR - .0012), (.0038, REAR - .0022), (.0016, REAR - .0022), (.0012, REAR - .0008)], 8), (.12, .12, .125))
lathe('Lip', .062, .060, [(.0085, REAR + .003), (.0080, REAR - .004), (.0055, REAR - .006), (.0048, REAR - .026), (.0034, REAR - .0275)], 12)
socket_z = REAR + .012


def rear_facing(build):
    # Build at z = 0 facing the viewer, then turn to face the wall.
    before = {name: len(bucket) for name, bucket in parts.items()}
    build()
    turn = Matrix.Translation(blender(0, 0, socket_z)) @ Matrix.Rotation(math.pi, 4, 'Z')
    for name, bucket in parts.items():
        for obj in bucket[before[name]:]:
            obj.data.transform(turn)


def rear_sockets():
    for column in range(3):
        for row, color in enumerate([YELLOW, WHITE, RED]):
            rca(-.018 + column * .030, .144 - row * .025, 0, color, front=False)
    for y in (.142, .114):  # Aerial and cable screw terminals.
        paint(lathe('Sockets', .146, y, [(.0075, -.002), (.0075, .002), (.0048, .002), (.0048, .010), (.0040, .010), (.0010, .010)], 8), (.45, .40, .28))
    paint(lathe('Sockets', .118, .142, [(.0075, -.002), (.0075, .002), (.0062, .002), (.0058, .0006)], 14), BLACK)


rear_facing(rear_sockets)


# ---------------------------------------------------------------- finish
def box_uv(mesh, tile=.11):
    uv = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
    for polygon in mesh.polygons:
        axis = max(range(3), key=lambda a: abs(polygon.normal[a]))
        a, b = [(1, 2), (0, 2), (0, 1)][axis]
        for index in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[index].vertex_index].co
            uv.data[index].uv = [round(c / tile * 1024) / 1024 for c in (co[a], co[b])]


def wear(mesh):
    # Convex edges are rubbed a little paler, tops hold a little dust, undersides fall off.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    rng = np.random.default_rng(7)
    layer = mesh.color_attributes.get('Color') or mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for vertex in bm.verts:
        angles = [edge.calc_face_angle_signed(0) for edge in vertex.link_edges if len(edge.link_faces) == 2]
        edge = min(max(max(angles, default=0), 0) / 1.0, 1)
        dust = max(vertex.normal.z, 0) ** 2
        under = max(-vertex.normal.z, 0)
        value = .74 + .16 * edge * rng.uniform(.5, 1) + .10 * dust - .18 * under
        layer.data[vertex.index].color = (value, value * (1 - .01 * dust), value * (1 - .03 * dust), 1)
    bm.free()


def finish(kind, bucket):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in bucket:
        obj.select_set(True)
    obj = bpy.context.view_layer.objects.active = bucket[0]
    if len(bucket) > 1:
        bpy.ops.object.join()
    obj.name = obj.data.name = kind
    if kind.startswith('Screen'):
        return obj
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for vertex in bm.verts:  # A 1/16 mm grid: invisible, and the floats compress far better.
        vertex.co = [round(c * 16384) / 16384 for c in vertex.co]
    bm.to_mesh(obj.data)
    bm.free()
    if kind in ('Cabinet', 'Bezel', 'Back'):
        wear(obj.data)
        box_uv(obj.data)
    else:
        while obj.data.uv_layers:
            obj.data.uv_layers.remove(obj.data.uv_layers[0])
    # Shadow surfaces need no crisp edges, and tiny sockets read rounder with fewer; both save vertices.
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians({'Vents': 180, 'Sockets': 62}.get(kind, 38)))
    modifier = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    modifier.keep_sharp, modifier.weight = True, 80
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def split_dark(target):
    # Faces cut by a dark cutter move to the Vents mesh, so every mesh keeps one material.
    dark = target.data.materials.find(MATERIALS['Vents'].name)
    if dark < 0:
        return
    vents = target.copy()
    vents.data = target.data.copy()
    scene.collection.objects.link(vents)
    for obj, keep_dark in [(target, False), (vents, True)]:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index == dark) != keep_dark], context='FACES')
        for face in bm.faces:
            face.material_index = 0
        bm.to_mesh(obj.data)
        bm.free()
    material_kept = target.data.materials[0]
    target.data.materials.clear()
    target.data.materials.append(material_kept)
    vents.data.materials.clear()
    vents.data.materials.append(MATERIALS['Vents'])
    parts['Vents'].append(vents)


split_dark(bezel)
split_dark(back)
objects = {kind: finish(kind, bucket) for kind, bucket in parts.items()}


def empty(name, location):
    obj = bpy.data.objects.new(name, None)
    obj.location = blender(*location)
    obj.empty_display_size = .05
    scene.collection.objects.link(obj)
    return obj


anchors = [empty('ScreenCenter', (0, GLASS_Y, APEX)), empty('Foot', (0, 0, 0))]

for kind, obj in objects.items():
    obj.data.name = f'{kind} build'  # Frees names still held by joined leftovers.
for mesh in [m for m in bpy.data.meshes if not m.users]:
    bpy.data.meshes.remove(mesh)
for kind, obj in objects.items():
    obj.data.name = kind

total = 0
low, high = Vector((9, 9, 9)), Vector((-9, -9, -9))
for kind, obj in objects.items():
    triangles = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    total += triangles
    assert len(obj.data.materials) == 1, kind
    for v in obj.data.vertices:
        low, high = Vector(map(min, low, v.co)), Vector(map(max, high, v.co))
    print(f'{kind}: {triangles} triangles')
print(f'TOTAL {total} triangles; size W {high.x - low.x:.3f} H {high.z - low.z:.3f} D {high.y - low.y:.3f}; '
      f'front {-low.y:.4f} back {-high.y:.4f} foot {low.z:.4f}; glass radius {RADIUS:.3f}')
uvs = [tuple(item.uv) for item in objects['ScreenGlass'].data.uv_layers[0].data]
print('GLASS UV', [round(f(u[i] for u in uvs), 4) for i in (0, 1) for f in (min, max)])
assert total <= MAX_TRIANGLES and abs(low.z) < 1e-5

if args.output:
    args.output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [*objects.values(), *anchors]:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format='GLB', use_selection=True,
                              export_animations=False, export_cameras=False, export_lights=False,
                              export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_meshopt_compression_enable=True)
    print('EXPORTED', args.output, args.output.stat().st_size)

# ---------------------------------------------------------------- shape checks
if args.render:
    args.render.mkdir(parents=True, exist_ok=True)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = args.samples, True
    scene.render.threads_mode, scene.render.threads = 'FIXED', 10
    cycles = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('HIP', 'OPTIX', 'METAL'):
        try:
            cycles.compute_device_type = backend
        except TypeError:
            continue
        cycles.get_devices()
        if any(device.type == backend for device in cycles.devices):
            for device in cycles.devices:
                device.use = device.type == backend
            scene.cycles.device = 'GPU'
            break
    scene.render.resolution_x, scene.render.resolution_y = args.width, args.width * 3 // 4
    scene.view_settings.view_transform = 'AgX'
    scene.world = bpy.data.worlds.new('Neutral')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .75, .75, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .45

    def aim(obj, eye, target):
        obj.location = blender(*eye)
        obj.rotation_euler = (Vector(blender(*target)) - obj.location).to_track_quat('-Z', 'Y').to_euler()

    SHOTS = {  # eye, target, lens
        'front': ((0, .42, 2.8), (0, .315, 0), 88), 'quarter': ((1.45, .80, 1.95), (0, .29, 0), 72),
        'side': ((2.8, .42, 0), (0, .315, 0), 88), 'back': ((-1.15, .85, -2.1), (0, .30, 0), 74),
        'rake': ((.62, .47, .60), (.02, .36, .23), 60), 'chin': ((.12, .22, .85), (.05, .085, .27), 75),
        'sil-front': ((-.05, .50, 2.3), (0, .315, .2), 72), 'sil-quarter': ((-.95, .66, 1.95), (0, .30, 0), 66),
        'sil-side': ((9, .315, 0), (0, .315, 0), 300)}
    camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    lights = []
    for name in args.shots.split(','):
        eye, target, lens = SHOTS[name]
        camera.data.lens = lens
        aim(camera, eye, target)
        for light in lights:
            bpy.data.objects.remove(light)
        lights = []
        turn = -1 if name == 'back' else 1
        if not name.startswith('sil'):
            for position, energy, size in [((-1.6, 1.9, 1.9 * turn), 55, 1.2), ((2.0, 1.1, 1.2 * turn), 22, 1.0), ((.3, 2.2, -1.4 * turn), 40, 1.0)]:
                light = bpy.data.objects.new('Area', bpy.data.lights.new('Area', 'AREA'))
                light.data.energy, light.data.size = energy, size
                aim(light, position, (0, .3, 0))
                scene.collection.objects.link(light)
                lights.append(light)
            if 'Floor' not in bpy.data.objects:
                bpy.ops.mesh.primitive_plane_add(size=30)
                floor = bpy.context.object
                floor.name = 'Floor'
                floor.data.materials.append(material('Floor', (.42, .42, .42), .9))
        silhouette = name.startswith('sil')
        scene.render.film_transparent = silhouette
        if silhouette and 'Floor' in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects['Floor'])
        objects['ScreenReflection'].hide_render = silhouette
        if name == 'rake':
            # A 16 x 12 grid with a centre cross: squares on a 4:3 glass, so any skew shows.
            h, w = 768, 1024
            yy, xx = np.mgrid[0:h, 0:w]
            grid = np.full((h, w, 4), 1, np.float32)
            grid[..., :3] = np.dstack([.10 + .25 * xx / w, .16 + .25 * yy / h, np.full_like(xx, .42, dtype=float)])
            grid[((xx % 64) < 3) | ((yy % 64) < 3) | (xx > w - 4) | (yy > h - 4), :3] = .9
            grid[(abs(xx - w / 2) < 4) | (abs(yy - h / 2) < 4), :3] = (1, .45, .1)
            image = bpy.data.images.new('grid', w, h)
            image.pixels.foreach_set(grid.ravel())
            nodes, links = MATERIALS['ScreenGlass'].node_tree.nodes, MATERIALS['ScreenGlass'].node_tree.links
            texture = nodes.new('ShaderNodeTexImage')
            texture.image = image
            shader = nodes['Principled BSDF']
            links.new(texture.outputs['Color'], shader.inputs['Emission Color'])
            shader.inputs['Emission Strength'].default_value = .8
        scene.render.filepath = str(args.render.resolve() / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', name)
