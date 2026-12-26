"""Neutral shape checks of the packed room models, from the shipped GLBs. Not the live site.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/render-room-models.py -- \
  --model public/models/tv-profile/tv-profile.glb --shots front,quarter,side,back --out DIR
Use --model set for the three televisions on the table.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--model', required=True)
parser.add_argument('--shots', default='front,quarter,side,back')
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--width', type=int, default=1600)
parser.add_argument('--samples', type=int, default=32)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
MODELS = Path(__file__).resolve().parents[1] / 'public/models'


def blender(p):
    return Vector((p[0], -p[2], p[1]))


def bring(path, position=(0, 0, 0), turn=0, scale=1):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    holder = bpy.data.objects.new('Holder', None)
    scene.collection.objects.link(holder)
    for obj in set(bpy.data.objects) - before - {holder}:
        if obj.parent is None:
            obj.parent = holder
        if obj.name.startswith('ScreenReflection'):
            obj.hide_render = True  # The site hides it too and draws its own reflection.
        if obj.type == 'MESH' and obj.data.color_attributes:
            show_paint(obj)
    holder.location, holder.rotation_euler, holder.scale = blender(position), (0, 0, turn), (scale,) * 3


def show_paint(obj):
    # The glTF importer leaves vertex colours out of the material; three.js multiplies them in.
    tree = obj.data.materials[0].node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    if any(n.type in ('VERTEX_COLOR', 'ATTRIBUTE') for n in tree.nodes):
        return
    mix, colors = tree.nodes.new('ShaderNodeMix'), tree.nodes.new('ShaderNodeVertexColor')
    colors.layer_name = obj.data.color_attributes[0].name
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    socket = shader.inputs['Base Color']
    if socket.links:
        tree.links.new(socket.links[0].from_socket, mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = socket.default_value
    tree.links.new(colors.outputs['Color'], mix.inputs['B'])
    tree.links.new(mix.outputs['Result'], socket)


if args.model == 'set':
    bring(MODELS / 'console-table/console-table.glb')
    bring(MODELS / 'tv-profile/tv-profile.glb', (-2.09, 1.25, -.16), .11)
    bring(MODELS / 'tv-main/tv-main.glb', (.15, 1.25, -.42), 0, 2.85)
    bring(MODELS / 'tv-contact/tv-contact.glb', (2.09, 1.25, -.06), -.11)
else:
    bring(Path(args.model).resolve())
bpy.context.view_layer.update()
corners = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
low, high = Vector(map(min, *corners)), Vector(map(max, *corners))
middle, size = (low + high) / 2, high - low
reach = max(size.x, size.z * 1.33, size.y)

scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_denoising = args.samples, True
scene.render.threads_mode, scene.render.threads = 'FIXED', 8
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
scene.world = bpy.data.worlds.new('Neutral')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .75, .75, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .4
bpy.ops.mesh.primitive_plane_add(size=200)
ground = bpy.data.materials.new('Ground')
ground.use_nodes = True
ground.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.42, .42, .42, 1)
ground.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
bpy.context.object.data.materials.append(ground)

camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 85


def aim(obj, eye, target):
    obj.location = eye
    obj.rotation_euler = (target - eye).to_track_quat('-Z', 'Y').to_euler()


# Direction to the camera (scene axes), distance in model sizes, and where to look in the model's box.
SHOTS = {
    'front': ((0, .06, 1), 2.75, (0, 0, 0)), 'quarter': ((.62, .30, 1), 3.35, (0, 0, 0)), 'side': ((1, .06, .02), 3.2, (0, 0, 0)),
    'back': ((-.55, .32, -1), 3.35, (0, 0, 0)), 'controls': ((.10, .04, 1), 1.15, (.32, -.02, .4)),
    'chin': ((.12, .14, 1), 1.1, (.05, -.30, .4)), 'left': ((-.35, .28, 1), 1.0, (-.28, -.05, .4)), 'right': ((.35, .28, 1), 1.0, (.28, -.05, .4)),
    'top': ((-.25, .75, 1), 1.6, (0, 0, 0)), 'room': ((0, .10, 1), 2.35, (0, 0, 0)),
}
lights = []
for name in args.shots.split(','):
    way, distance, look = SHOTS[name]
    target = middle + Vector((look[0] * size.x, -look[2] * size.y, look[1] * size.z))
    aim(camera, target + blender(way).normalized() * reach * distance, target)
    for light in lights:
        bpy.data.objects.remove(light)
    lights = []
    turn = -1 if name == 'back' else 1
    for position, power, width in (((-1.7, 1.9, 2.0 * turn), 62, 1.3), ((2.2, 1.0, 1.3 * turn), 26, 1.1), ((.3, 2.3, -1.5 * turn), 42, 1.1)):
        light = bpy.data.objects.new('Area', bpy.data.lights.new('Area', 'AREA'))
        light.data.energy, light.data.size = power * reach ** 2 * .85, width * reach
        aim(light, middle + blender(position) * reach, middle)
        scene.collection.objects.link(light)
        lights.append(light)
    scene.render.filepath = str(args.out.resolve() / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)
