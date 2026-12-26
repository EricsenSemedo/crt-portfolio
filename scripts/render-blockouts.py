"""Grey shape checks of the room blockouts: single pieces and the site's real cameras.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/render-blockouts.py -- <output folder> <shot> [<shot> ...]

Shots: a piece name (tv-profile ... street), or room-desktop, room-phone (add -look-left or
-look-right), hoop-wall, out-of-the-door, outline-tvs, outline-tvs-side, outline-consoles. Cameras repeat getSceneLayout() in responsiveScene.ts
and the look-around in createPortfolioScene.ts. PLACE is the proposed position of every piece.
"""
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_blockout_kit import *

args = sys.argv[sys.argv.index('--') + 1:]
folder, shots = Path(args[0]), args[1:]
folder.mkdir(parents=True, exist_ok=True)
TOP, FLOOR = .11, -1.14
HOOP_WALL, HOOP_Y, HOOP_Z = -4.8, 2.0, .6
# file: (position, turn about Y in radians); televisions also have a phone x and scale.
PLACE = {
    'garage/garage': ((0, 0, 0), 0),
    'street/street': ((0, 0, 0), 0),
    'console-table/console-table': ((0, FLOOR, -.3), 0),
    'game-consoles/console-ridged': ((0, TOP, .5), 0),
    'game-consoles/controller-wired': ((-1.54, TOP, .52), .0),
    'game-consoles/console-waisted': ((.29, FLOOR + .48, .29), 0),
    'game-consoles/controller-wireless': ((1.12, TOP, .62), -.35),
    'hoop/hoop': ((HOOP_WALL, HOOP_Y, HOOP_Z), math.pi / 2),
    'wanted-poster/wanted-poster': ((4.8, 1.78, -.35), -math.pi / 2),
}
# room/tv-main's model is in metres; 2.85 is that branch's own suggestion for this table.
# TV_MAIN points at a copy while the two branches are apart.
MAIN, MAIN_SCALE = Path(os.environ.get('TV_MAIN', ROOT / 'public/models/tv-main/tv-main.glb')), 2.85
MAIN_FILE = os.path.relpath(MAIN.with_suffix(''), OUT)
TVS = {'tv-profile/tv-profile': (-2.06, -1.68, -.46, .11), 'tv-contact/tv-contact': (2.1, 1.68, -.48, -.11)}
PIECES = {  # shot: files with offsets, three quarter angle in degrees, camera height angle
    'tv-profile': (['tv-profile/tv-profile'], 32, 14), 'tv-contact': (['tv-contact/tv-contact'], 32, 14),
    'console-table': (['console-table/console-table'], 28, 16),
    'console-ridged': (['game-consoles/console-ridged'], 32, 30), 'console-waisted': (['game-consoles/console-waisted'], 32, 24),
    'controller-wired': (['game-consoles/controller-wired'], 25, 48), 'controller-wireless': (['game-consoles/controller-wireless'], 25, 48),
    'basketball': (['basketball/basketball'], 32, 18), 'hoop': (['hoop/hoop'], 40, 14),
    'wanted-poster': (['wanted-poster/wanted-poster'], 38, 6), 'garage': (['garage/garage'], 0, 0), 'street': (['street/street'], 0, 0),
}
scene = bpy.context.scene


def load(file, position=(0, 0, 0), turn=0, scale=1):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str((OUT / f'{file}.glb').resolve()))
    root = bpy.data.objects.new(file, None)
    bpy.context.collection.objects.link(root)
    for obj in set(bpy.data.objects) - before - {root}:
        if not obj.parent:
            obj.parent = root
        if obj.name.startswith('ScreenReflection'):
            obj.hide_render = True
        if obj.type == 'EMPTY':
            obj.hide_render = True
    root.location, root.rotation_euler.z, root.scale = b(position), turn, (scale,) * 3
    return root


def start(sky):
    reset()
    for light in list(bpy.data.lights):
        bpy.data.lights.remove(light)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 32
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = .45
    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs['Color'].default_value = (sky, sky, sky, 1)
    background.inputs['Strength'].default_value = 1


def lamp(position, target, energy, size):
    data = bpy.data.lights.new('Key', 'AREA')
    data.energy, data.size = energy, size
    obj = bpy.data.objects.new('Key', data)
    obj.location = b(position)
    obj.rotation_euler = (b(target) - b(position)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(obj)


def shoot(name, position, target, fov, width, height):
    data = bpy.data.cameras.new(name)
    data.sensor_fit, data.angle_y = 'VERTICAL', math.radians(fov)
    data.sensor_fit = 'VERTICAL'
    data.sensor_height = 24
    data.lens = 12 / math.tan(math.radians(fov) / 2)
    data.clip_end = 200
    camera = bpy.data.objects.new(name, data)
    camera.location = b(position)
    camera.rotation_euler = (b(target) - b(position)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(folder / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('SHOT', name)


def bounds():
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
    low = Vector(min(p[i] for p in pts) for i in range(3))
    high = Vector(max(p[i] for p in pts) for i in range(3))
    return low, high


def piece(name):
    files, turn, tilt = PIECES[name]
    start(.3)
    for file in files:
        load(file)
    if name in ('garage', 'street'):
        if name == 'garage':
            lamp((0, 4, 9), (0, 0, 0), 500, 5)
            shoot(name, (-3.9, 2.6, 9.6), (.9, .9, -2.5), 62, 1200, 900)
        else:
            lamp((-20, 25, 5), (0, 0, -25), 14000, 14)
            shoot(name, (-15, 10, -1), (1.5, .6, -27), 52, 1200, 900)
        return
    low, high = bounds()
    centre = (low + high) / 2
    reach = (high - low).length / 2
    centre = (centre.x, centre.z, -centre.y)
    base = low.z if name not in ('hoop', 'wanted-poster') else None
    if base is not None:
        box('Ground', (reach * 40, .02, reach * 40), (centre[0], base - .012, centre[2]), grey(.45))
    else:
        box('Ground', (reach * 40, reach * 40, .02), (centre[0], centre[1], -.012), grey(.45))
    a, t = math.radians(turn), math.radians(tilt)
    way = Vector((math.sin(a) * math.cos(t), math.sin(t), math.cos(a) * math.cos(t)))
    if name in ('tv-profile', 'console-table', 'console-waisted'):
        way.x *= -1
    # Step back until every corner of the piece sits inside the frame with a margin.
    side = way.cross(Vector((0, 1, 0))).normalized()
    over = side.cross(way)
    tan = math.tan(math.radians(14)) * .86
    far = 0
    for px in (low.x, high.x):
        for py in (low.z, high.z):
            for pz in (-high.y, -low.y):
                p = Vector((px, py, pz)) - Vector(centre)
                far = max(far, p.dot(way) + max(abs(p.dot(over)) / tan, abs(p.dot(side)) / (tan * 4 / 3)))
    lamp(Vector(centre) + Vector((-reach * 3, reach * 4, reach * 3)), centre, 28 * reach ** 2 * 4, reach * 2)
    shoot(name, Vector(centre) + way * far, centre, 28, 1200, 900)


def room(phone):
    start(.3)
    for file, (position, turn) in PLACE.items():
        load(file, position, turn)
    size = .8 if phone else 1
    for file, (x, phone_x, z, turn) in TVS.items():
        load(file, (phone_x if phone else x, TOP, -.3 + (z + .3) * size), turn, size)
    middle = (0, TOP, -.3 + (-.72 + .3) * size)
    if MAIN.exists():
        load(MAIN_FILE, middle, 0, size * MAIN_SCALE)
    else:  # Stand-in with the live middle set's size, until room/tv-main lands.
        w, h, d = 1.89 * size, 1.44 * size, 1.4 * size
        box('Stand-in', (w, h, d), (0, TOP + h / 2, middle[2] - .1 * size), grey(.16), .04)
        box('Stand-in', (1.3 * size, .975 * size, .05), (0, TOP + h * .55, middle[2] + .61 * size), grey(.08), .02)
    load('basketball/basketball', (-1.3, -.75, 2.0) if phone else (-2.3, -.75, 2.3), .5)
    lamp((-3.4, 3.9, 5.5), (0, 0, -1), 420, 1.6)
    lamp((3, 4.0, 4), (3, 0, -2), 90, 2)
    lamp((-16, 22, -6), (0, 0, -30), 9000, 12)


def site_camera(name, phone, yaw=0, pitch=0):
    camera = Vector((0, 1.3, 9.3 if phone else 8.7))
    limit = (.44, .12) if phone else (.2, .08)
    camera.x += yaw / limit[0] * .16
    camera.y += pitch / limit[1] * .08
    target = Vector((0, .65, -1.5))
    distance = (camera - target).length
    target.x += math.tan(yaw) * distance
    target.y += math.tan(pitch) * distance
    shoot(name, camera, target, 60 if phone else 42, *((780, 1688) if phone else (1440, 900)))


def silhouettes(name, files, turn=0):
    """Solid black outlines on white, side by side at one scale."""
    start(1)
    scene.view_settings.view_transform = 'Standard'
    x = 0
    for file in files:
        root = load(file, (0, 0, 0), turn, MAIN_SCALE if file == MAIN_FILE else 1)
        bpy.context.view_layer.update()
        xs = [(o.matrix_world @ Vector(c)).x for o in root.children_recursive if o.type == 'MESH' for c in o.bound_box]
        root.location.x = x - min(xs)
        x += max(xs) - min(xs) + .35
    ink = grey(0, 'Ink')
    shader = next(n for n in ink.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Specular IOR Level'].default_value = 0
    bpy.context.view_layer.material_override = ink
    low, high = bounds()
    middle = ((low.x + high.x) / 2, (low.z + high.z) / 2, 0)
    size = max((high.z - low.z) * 1.15, (high.x - low.x) * 1.08 * 700 / 1600)
    shoot(name, (middle[0], middle[1], size / 2 / math.tan(math.radians(2)) + high.x), middle, 4, 1600, 700)
    bpy.context.view_layer.material_override = None


SILHOUETTES = {
    'outline-tvs': (['tv-profile/tv-profile', MAIN_FILE, 'tv-contact/tv-contact'], 0),
    'outline-tvs-side': (['tv-profile/tv-profile', MAIN_FILE, 'tv-contact/tv-contact'], math.pi / 2),
    'outline-consoles': (['game-consoles/console-ridged', 'game-consoles/console-waisted'], 0),
}

for shot in shots:
    if shot in SILHOUETTES:
        silhouettes(shot, *SILHOUETTES[shot])
        continue
    if shot in PIECES:
        piece(shot)
        continue
    phone = 'phone' in shot
    room(phone)
    if shot.startswith('room-'):
        site_camera(shot, phone, (-.38 if phone else -.2) if 'left' in shot else (.4 if phone else .2) if 'right' in shot else 0)
    elif shot == 'hoop-wall':
        shoot(shot, (3.4, 1.9, 5.2), (-4.0, .95, .75), 44, 1440, 900)
    elif shot == 'out-of-the-door':
        shoot(shot, (0, 1.5, -1.9), (0, 1.75, -25), 52, 1440, 900)
