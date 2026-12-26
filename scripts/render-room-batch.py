"""Review pictures of the garage, street and poster in the site's own light. Never the live page.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/render-room-batch.py -- \
  <output folder> <shot> [...] [--scale 1] [--samples 48] [--props <folder of the other pieces>] [--street-light 2]

It repeats createPortfolioScene.ts: the cameras, the lamp, sun, spot and screen lights with three.js's own
falloff, the dim sky light without corner shadows, and three.js's ACES curve. Missing: soft reflections of the sky.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('folder', type=Path)
parser.add_argument('shots', nargs='+')
parser.add_argument('--scale', type=float, default=1)
parser.add_argument('--samples', type=int, default=48)
parser.add_argument('--props', type=Path)
parser.add_argument('--street-light', type=float, default=2, help="the street materials' envMapIntensity")
parser.add_argument('--bright', type=float, default=1, help='extra exposure, for looking at shapes only')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
MODELS = ROOT / 'public/models'
args.folder.mkdir(parents=True, exist_ok=True)

SHOTS = {  # eye, target, vertical field of view, size
    'room': ((0, 1.3, 8.7), (0, .65, -1.5), 42, (1440, 900)),
    'room-look-left': 'yaw -.2', 'room-look-right': 'yaw .2',
    'room-phone': ((0, 1.3, 9.3), (0, .65, -1.5), 60, (780, 1688)),
    'room-phone-look-left': 'phone -.38', 'room-phone-look-right': 'phone .4',
    'out-of-the-door': ((0, 1.5, -1.9), (0, 1.75, -25), 52, (1440, 900)),
    'poster': ((2.85, 1.95, .75), (4.8, 1.79, -.33), 43, (1100, 1100)),
    'poster-curl': ((3.7, 1.0, .55), (4.75, 1.25, -.2), 40, (1100, 900)),
    'bench': ((1.9, 1.5, .9), (4.5, 1.1, -2.1), 48, (1200, 900)),
    'door': ((2.2, .9, 3.2), (3.6, 3.75, -1.2), 55, (1200, 900)),
    'floor': ((-1.8, 1.6, 7.8), (-.2, -1.16, 2.6), 55, (1200, 900)),
    'garage': ((-3.9, 2.6, 9.6), (.9, .9, -2.5), 62, (1200, 900)),
    'left-wall': ((3.4, 1.9, 5.2), (-4.0, .95, .75), 44, (1440, 900)),
    'house-left': ((-9.5, 1.5, -15), (-10.2, 2.0, -28), 45, (1200, 800)),
    'house-middle': ((2.5, 1.8, -15), (2.3, 3.2, -29), 48, (1200, 800)),
    'house-right': ((11.5, 1.6, -14), (12.2, 2.8, -28), 48, (1200, 800)),
    'kerb': ((-1.5, .35, -6.5), (-5.6, -1.0, -11.5), 50, (1200, 800)),
}


def camera_of(shot):
    entry = SHOTS[shot]
    if not isinstance(entry, str):
        return entry
    kind, yaw = entry.split()
    phone, yaw = kind == 'phone', float(yaw)
    eye, target, fov, size = SHOTS['room-phone' if phone else 'room']
    eye = Vector(eye) + Vector((yaw / (.44 if phone else .2) * .16, 0, 0))
    target = Vector(target)
    target.x += math.tan(yaw) * (eye - target).length
    return eye, target, fov, size


def b(p):
    return Vector((p[0], -p[2], p[1]))


def linear(value):
    value = np.asarray(value, dtype=float)
    return np.where(value <= .04045, value / 12.92, ((value + .055) / 1.055) ** 2.4)


def hexed(color):
    return np.array([linear(int(color[i:i + 2], 16) / 255) for i in (1, 3, 5)], dtype=float)


for item in list(bpy.data.objects):
    bpy.data.objects.remove(item)
scene = bpy.context.scene


# ---------------------------------------------------------------- sky
def picture(path, colorspace):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = colorspace
    w, h = image.size
    out = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(out)
    return out.reshape(h, w, 4)[::-1, :, :3]


hdr = picture(ROOT / 'public/environments/sunset-256.hdr', 'Non-Color')
SUN = Vector((-13.204, .435 + 1.16, -34.724 - 3)).normalized()
row, column = np.unravel_index(hdr.sum(2).argmax(), hdr.shape[:2])
# three.js: u = atan2(z, x) / 2 pi + 1/2. The site turned the panorama so its sun sits where the sun lamp is.
TURN = (column + .5) / hdr.shape[1] - .5 - math.atan2(SUN.z, SUN.x) / math.tau


def look_up(image, way):
    h, w = image.shape[:2]
    u = np.arctan2(way[..., 2], way[..., 0]) / math.tau + .5 + TURN
    v = .5 - np.arcsin(np.clip(way[..., 1], -1, 1)) / math.pi
    x, y = (u % 1) * w - .5, np.clip(v * h - .5, 0, h - 1.001)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    pick = lambda j, i: image[np.clip(j, 0, h - 1), i % w]
    return (pick(y0, x0) * (1 - fx) + pick(y0, x0 + 1) * fx) * (1 - fy) + (pick(y0 + 1, x0) * (1 - fx) + pick(y0 + 1, x0 + 1) * fx) * fy


def sky_light():
    """The panorama's irradiance over pi, as nine spherical harmonics: what a matt wall facing n receives."""
    h, w = 64, 128
    v, u = np.mgrid[0:h, 0:w]
    a, t = (u + .5) / w * math.tau, (v + .5) / h * math.pi
    way = np.dstack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)])
    weight = (np.sin(t) * (math.tau / w) * (math.pi / h))[..., None]
    light = look_up(hdr, way) * weight
    x, y, z = way[..., 0], way[..., 1], way[..., 2]
    basis = [(.282095, 1, lambda x, y, z: x * 0 + 1), (.488603, 2 / 3, lambda x, y, z: x), (.488603, 2 / 3, lambda x, y, z: y),
             (.488603, 2 / 3, lambda x, y, z: z), (1.092548, .25, lambda x, y, z: x * y), (1.092548, .25, lambda x, y, z: y * z),
             (1.092548, .25, lambda x, y, z: x * z), (.315392, .25, lambda x, y, z: 3 * y * y - 1), (.546274, .25, lambda x, y, z: x * x - z * z)]
    return [(light * (k * f(x, y, z))[..., None]).sum((0, 1)) * k * a_ for k, a_, f in basis]


SH = sky_light()
AMBIENT = .14 * hexed('#7d6a58') / math.pi


# ---------------------------------------------------------------- materials
def light_by_sky(mat, share):
    """Add the light that has no shadow in three.js (ambient and sky) as glow: albedo x light(normal)."""
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not shader:
        return
    base, glow = shader.inputs['Base Color'], shader.inputs['Emission Color']
    bump = shader.inputs['Normal']

    def math_node(kind, operation, *values):
        node = nodes.new(kind)
        node.operation = operation
        for slot, value in zip(node.inputs, values):
            if isinstance(value, bpy.types.NodeSocket):
                links.new(value, slot)
            else:
                slot.default_value = value
        return node.outputs[0]

    if bump.is_linked:
        normal = bump.links[0].from_socket
    else:
        normal = nodes.new('ShaderNodeNewGeometry').outputs['Normal']
    split = nodes.new('ShaderNodeSeparateXYZ')
    links.new(normal, split.inputs[0])
    x, up, y = split.outputs[0], split.outputs[1], split.outputs[2]
    z = math_node('ShaderNodeMath', 'MULTIPLY', up, -1.0)
    m = lambda p, q: math_node('ShaderNodeMath', 'MULTIPLY', p, q)
    terms = [x, y, z, m(x, y), m(y, z), m(x, z), math_node('ShaderNodeMath', 'MULTIPLY_ADD', m(y, y), 3.0, -1.0),
             math_node('ShaderNodeMath', 'SUBTRACT', m(x, x), m(z, z))]
    metal = shader.inputs['Metallic'].default_value * .35  # A metal shows the sky as a reflection: roughly this much.
    total = tuple(SH[0] * .12 * share + AMBIENT)
    for term, light in zip(terms, SH[1:]):
        scaled = nodes.new('ShaderNodeVectorMath')
        scaled.operation = 'SCALE'
        scaled.inputs[0].default_value = tuple(light * .12 * share)
        links.new(term, scaled.inputs['Scale'])
        total = math_node('ShaderNodeVectorMath', 'ADD', scaled.outputs[0], total)
    total = math_node('ShaderNodeVectorMath', 'MAXIMUM', total, (0, 0, 0))
    albedo = base.links[0].from_socket if base.is_linked else tuple(base.default_value)[:3]
    lit = math_node('ShaderNodeVectorMath', 'MULTIPLY', albedo, total)
    strength = shader.inputs['Emission Strength'].default_value
    own = glow.links[0].from_socket if glow.is_linked else tuple(glow.default_value)[:3]
    if strength:
        scaled = nodes.new('ShaderNodeVectorMath')
        scaled.operation = 'SCALE'
        scaled.inputs['Scale'].default_value = strength
        if isinstance(own, bpy.types.NodeSocket):
            links.new(own, scaled.inputs[0])
        else:
            scaled.inputs[0].default_value = own
        lit = math_node('ShaderNodeVectorMath', 'ADD', lit, scaled.outputs[0])
    links.new(lit, glow)
    shader.inputs['Emission Strength'].default_value = 1
    if mat.use_backface_culling and not mat.get('culled'):  # As three.js draws a one-sided material.
        mat['culled'] = True
        end = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
        clear, mix, side = nodes.new('ShaderNodeBsdfTransparent'), nodes.new('ShaderNodeMixShader'), nodes.new('ShaderNodeNewGeometry')
        links.new(side.outputs['Backfacing'], mix.inputs[0])
        links.new(end.inputs['Surface'].links[0].from_socket, mix.inputs[1])
        links.new(clear.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], end.inputs['Surface'])
    shader.inputs['Metallic'].default_value *= 1 if metal < .1 else .6


def tint_by_vertex(obj):
    layers = obj.data.color_attributes
    for mat in obj.data.materials:
        if not layers or not mat or mat.get('tinted') or any(n.type in ('VERTEX_COLOR', 'ATTRIBUTE') for n in mat.node_tree.nodes):
            continue
        mat['tinted'] = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        base = shader.inputs['Base Color']
        mix, tint = nodes.new('ShaderNodeVectorMath'), nodes.new('ShaderNodeVertexColor')
        mix.operation, tint.layer_name = 'MULTIPLY', layers[0].name
        links.new(tint.outputs[0], mix.inputs[0])
        if base.is_linked:
            links.new(base.links[0].from_socket, mix.inputs[1])
        else:
            mix.inputs[1].default_value = tuple(base.default_value)[:3]
        links.new(mix.outputs[0], base)


def load(path, position=(0, 0, 0), turn=0, scale=1, share=1, tint=None, hide=()):
    before, old = set(bpy.data.objects), set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=str(path))
    root = bpy.data.objects.new(Path(path).stem, None)
    scene.collection.objects.link(root)
    made = set(bpy.data.objects) - before - {root}
    for obj in made:
        if not obj.parent:
            obj.parent = root
        if obj.type != 'MESH' or obj.name.split('.')[0] in hide:
            obj.hide_render = True
        else:
            tint_by_vertex(obj)
    for mat in set(bpy.data.materials) - old:
        shader = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat.node_tree else None
        if tint is not None and shader and not shader.inputs['Base Color'].is_linked:
            value = shader.inputs['Base Color'].default_value[0]
            shader.inputs['Base Color'].default_value = (*(c * value * 1.4 for c in tint), 1)
        light_by_sky(mat, share)
    root.location, root.rotation_euler.z, root.scale = b(position), turn, (scale,) * 3
    return {o.name.split('.')[0]: o for o in made}


# ---------------------------------------------------------------- lights, with three.js's falloff
def lamp(kind, position, color, intensity, decay=2, reach=0, target=None, angle=None, blend=0):
    data = bpy.data.lights.new('Light', kind)
    data.color = tuple(color)
    obj = bpy.data.objects.new('Light', data)
    obj.location = b(position)
    if target is not None:
        obj.rotation_euler = (b(target) - b(position)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)
    if kind == 'SUN':
        data.energy, data.angle = intensity, .004
        return
    data.energy, data.shadow_soft_size, data.use_shadow = 4 * math.pi, .02, False
    if kind == 'SPOT':
        data.spot_size, data.spot_blend = angle * 2, blend
    data.use_nodes = True
    nodes, links = data.node_tree.nodes, data.node_tree.links
    emission = next(n for n in nodes if n.type == 'EMISSION')
    ray = nodes.new('ShaderNodeLightPath').outputs['Ray Length']

    def op(operation, p, q):
        node = nodes.new('ShaderNodeMath')
        node.operation = operation
        for slot, value in zip(node.inputs, (p, q)):
            links.new(value, slot) if isinstance(value, bpy.types.NodeSocket) else setattr(slot, 'default_value', value)
        return node.outputs[0]

    strength = op('MULTIPLY', op('POWER', ray, 2 - decay), intensity)
    if reach:
        window = op('MAXIMUM', op('SUBTRACT', 1, op('POWER', op('DIVIDE', ray, reach), 4)), 0)
        strength = op('MULTIPLY', strength, op('MULTIPLY', window, window))
    links.new(strength, emission.inputs['Strength'])


lamp('POINT', (-3.4, 1.6, 2.2), hexed('#ffb46b'), 5, 1.8, 9)
lamp('SUN', (-13.204, .435, -34.724), hexed('#ff9152'), .45, target=(0, -1.16, 3))
lamp('SPOT', (-3.6, 3.4, 1.2), hexed('#ffc081'), 11, 1.4, 9, (.3, .9, -.5), .62, .8)

# ---------------------------------------------------------------- the room
phone = all('phone' in s for s in args.shots)
if (MODELS / 'garage/garage.glb').exists():
    load(MODELS / 'garage/garage.glb')
if (MODELS / 'street/street.glb').exists():
    load(MODELS / 'street/street.glb', share=args.street_light)
if (MODELS / 'wanted-poster/wanted-poster.glb').exists():
    poster = load(MODELS / 'wanted-poster/wanted-poster.glb', (4.8, 1.78, -.35), -math.pi / 2)
    art = args.folder / 'poster-art.png'
    if art.exists() and 'Sheet' in poster:
        mat = poster['Sheet'].data.materials[0]
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = bpy.data.images.load(str(art.resolve()))
        for link in list(shader.inputs['Emission Color'].links):
            links.remove(link)
        links.new(texture.outputs[0], shader.inputs['Base Color'])
        shader.inputs['Emission Color'].default_value, shader.inputs['Emission Strength'].default_value = (0, 0, 0, 1), 0
        light_by_sky(mat, 1)
        glow = shader.inputs['Emission Color']
        add, dim = nodes.new('ShaderNodeVectorMath'), nodes.new('ShaderNodeVectorMath')
        dim.operation, dim.inputs['Scale'].default_value = 'SCALE', .16
        links.new(texture.outputs[0], dim.inputs[0])
        links.new(glow.links[0].from_socket, add.inputs[0])
        links.new(dim.outputs[0], add.inputs[1])
        links.new(add.outputs[0], glow)
if args.props:
    # Stand-ins for the pieces that other threads are building: the main TV and table are real, the rest are grey blockouts.
    grey = args.props
    load(MODELS / 'media-console/media-console.glb', (0, -1.14, -.3))
    size = .8 if phone else 1
    depth = lambda z: -.3 + (z + .3) * size
    sets = [load(grey / 'tv-profile/tv-profile.glb', (-1.68 if phone else -2.06, .11, depth(-.46)), .11, size, tint=hexed('#8a5a34'), hide=('ScreenReflection',)),
            load(MODELS / 'tv-main/tv-main.glb', (0, .11, depth(-.72)), 0, size * 2.85, hide=('ScreenReflection',)),
            load(grey / 'tv-contact/tv-contact.glb', (1.68 if phone else 2.1, .11, depth(-.48)), -.11, size, tint=hexed('#b8453a'), hide=('ScreenReflection',))]
    for parts in sets:
        glass = parts['ScreenGlass']
        mat = bpy.data.materials.new('Screen')
        mat.use_nodes = True
        shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = (0, 0, 0, 1)
        shader.inputs['Emission Color'].default_value, shader.inputs['Emission Strength'].default_value = (.012, .05, .42, 1), 1
        glass.data.materials.clear()
        glass.data.materials.append(mat)
        bpy.context.view_layer.update()
        centre = parts['ScreenCenter'].matrix_world.translation
        lamp('SPOT', (centre.x, centre.z, -centre.y + .12), hexed('#4a74ff'), 5, 2, 3.4, (centre.x, centre.z - .5, -centre.y + 1.12), 1.25, .25)
    hoop = grey / 'hoop/hoop.glb'
    if hoop.exists():
        load(hoop, (-4.8, 2.0, .6), math.pi / 2, tint=hexed('#d8ccb4'))

# ---------------------------------------------------------------- shoot
scene.render.engine = 'CYCLES'
cycles = scene.cycles
cycles.samples, cycles.use_denoising, cycles.max_bounces, cycles.transparent_max_bounces = args.samples, args.samples > 30, 0, 24
cycles.sampling_pattern = 'BLUE_NOISE' if 'BLUE_NOISE' in cycles.bl_rna.properties['sampling_pattern'].enum_items else cycles.sampling_pattern
scene.render.threads_mode, scene.render.threads = 'FIXED', 6
preferences = bpy.context.preferences.addons['cycles'].preferences
preferences.compute_device_type = 'HIP'
preferences.get_devices()
for device in preferences.devices:
    device.use = device.type == 'HIP' and 'RX' in device.name
if any(device.use for device in preferences.devices):
    cycles.device = 'GPU'
scene.world = bpy.data.worlds.new('Black')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format, scene.render.image_settings.color_depth = 'OPEN_EXR', '16'
scene.render.image_settings.color_mode = 'RGBA'
sky = linear(picture(ROOT / 'public/environments/sunset-4k.webp', 'Non-Color')) * .32
data = bpy.data.cameras.new('Camera')
camera = bpy.data.objects.new('Camera', data)
scene.collection.objects.link(camera)
scene.camera = camera
data.clip_end, data.clip_start, data.sensor_fit, data.sensor_height = 200, .05, 'VERTICAL', 24

ACES_IN = np.array([[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]])
ACES_OUT = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])


def tone(color):
    v = color * .92 / .6 @ ACES_IN.T
    v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081)
    return np.clip(v @ ACES_OUT.T, 0, 1)


for shot in args.shots:
    eye, target, fov, (width, height) = camera_of(shot)
    width, height = round(width * args.scale), round(height * args.scale)
    camera.location = b(eye)
    camera.rotation_euler = (b(target) - b(eye)).to_track_quat('-Z', 'Y').to_euler()
    data.lens = 12 / math.tan(math.radians(fov) / 2)
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = width, height, 100
    raw = args.folder / f'{shot}.exr'
    scene.render.filepath = str(raw.resolve())
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(raw.resolve()))
    image.colorspace_settings.name = 'Non-Color'
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    raw.unlink()
    pixels = pixels.reshape(height, width, 4)[::-1]
    y, x = np.mgrid[0:height, 0:width]
    tan = math.tan(math.radians(fov) / 2)
    forward = (Vector(target) - Vector(eye)).normalized()
    side = forward.cross(Vector((0, 1, 0))).normalized()
    over = side.cross(forward)
    sx, sy = ((x + .5) / width * 2 - 1) * tan * width / height, (1 - (y + .5) / height * 2) * tan
    way = np.array(forward) + sx[..., None] * np.array(side) + sy[..., None] * np.array(over)
    way /= np.linalg.norm(way, axis=2, keepdims=True)
    alpha = np.clip(pixels[..., 3:], 0, 1)
    color = tone(np.maximum(pixels[..., :3], 0) * args.bright) + look_up(sky, way) * (1 - alpha)
    color = np.where(color <= .0031308, color * 12.92, 1.055 * np.maximum(color, 1e-6) ** (1 / 2.4) - .055)
    out = bpy.data.images.new(shot, width, height)
    out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(np.dstack([np.clip(color, 0, 1), np.ones((height, width))]).astype(np.float32)[::-1].ravel())
    out.filepath_raw, out.file_format = str((args.folder / f'{shot}.png').resolve()), 'PNG'
    out.save()
    print('SHOT', shot, 'turn', round(TURN * math.tau, 4))
