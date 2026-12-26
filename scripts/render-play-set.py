"""Shape checks of the finished GLBs, read back from disk: consoles, controllers, ball and hoop.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python \
  scripts/render-play-set.py -- --out review/batch --shots console-black-front,ball
"""
import argparse
import ctypes
import math
import os
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
if os.name == 'nt':
    ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)
parser = argparse.ArgumentParser()
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--shots', required=True)
parser.add_argument('--samples', type=int, default=40)
parser.add_argument('--width', type=int, default=1400)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

SHOTS = {  # file, what to keep, eye, target, lens
    'console-black-front': ('console-black', 'Console', (0, .16, .72), (0, .028, 0), 72),
    'console-black-quarter': ('console-black', 'Console', (-.34, .26, .46), (0, .02, 0), 62),
    'console-black-right': ('console-black', 'Console', (.30, .22, .40), (.03, .03, .01), 72),
    'console-black-ports': ('console-black', 'Console', (.05, .06, .30), (.02, .025, .09), 50),
    'console-black-back': ('console-black', 'Console', (.26, .17, -.52), (0, .025, 0), 66),
    'console-black-controller': ('console-black', 'Controller', (-.13, .24, .33), (.045, .008, .02), 62),
    'console-black-controller-close': ('console-black', 'Controller', (.04, .13, .17), (0, .025, .005), 60),
    'console-black-controller-back': ('console-black', 'Controller', (-.12, .09, -.24), (0, .02, 0), 66),
    'console-black-both': ('console-black', '', (-.36, .36, .74), (-.10, 0, .02), 56),
    'console-white-front': ('console-white', 'Console', (0, .16, .74), (0, .038, 0), 72),
    'console-white-quarter': ('console-white', 'Console', (-.36, .25, .48), (0, .03, 0), 60),
    'console-white-right': ('console-white', 'Console', (.38, .20, .42), (.03, .035, .01), 66),
    'console-white-ports': ('console-white', 'Console', (.12, .08, .34), (.07, .035, .11), 55),
    'console-white-back': ('console-white', 'Console', (.28, .20, -.54), (0, .035, 0), 62),
    'console-white-controller': ('console-white', 'Controller', (-.12, .20, .27), (0, .015, .005), 66),
    'console-white-controller-close': ('console-white', 'Controller', (.04, .14, .17), (0, .028, .002), 60),
    'console-white-controller-back': ('console-white', 'Controller', (-.13, .09, -.24), (0, .02, 0), 66),
    'console-white-both': ('console-white', '', (-.38, .36, .76), (.02, 0, .06), 58),
    'ball': ('basketball', '', (2.2, 1.8, 5.4), (0, 0, 0), 70),
    'ball-valve': ('basketball', '', (3.4, 3.0, 3.2), (0, 0, 0), 70),
    'ball-close': ('basketball', '', (1.2, 1.1, 2.4), (.2, .25, .7), 75),
    'hoop-front': ('hoop', '', (0, .45, 4.6), (0, .22, -.4), 74),
    'hoop-quarter': ('hoop', '', (2.4, 1.0, 2.6), (0, .22, -.5), 66),
    'hoop-under': ('hoop', '', (-1.2, -1.0, 1.7), (0, .02, -.4), 62),
    'hoop-side': ('hoop', '', (3.2, .55, -.45), (0, .22, -.62), 62),
    'hoop-close': ('hoop', '', (.75, .50, .75), (.04, -.02, -.50), 62),
}


def y_up(p):
    return Vector((p[0], -p[2], p[1]))


def aim(obj, eye, target):
    obj.location = y_up(eye)
    obj.rotation_euler = (y_up(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def plain(name, value):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (value, value * .985, value * .96, 1)
    shader.inputs['Roughness'].default_value = .8
    return mat


for name in args.shots.split(','):
    file, keep, eye, target, lens = SHOTS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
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
    bpy.ops.import_scene.gltf(filepath=str(ROOT / f'public/models/{file}/{file}.glb'))
    for obj in list(bpy.data.objects):
        top = obj
        while top.parent:
            top = top.parent
        if obj is top and file.startswith('console'):
            obj.scale = [1 / (.82 / .24)] * 3  # Back to metres for these cameras.
            obj.location = obj.location / (.82 / .24)
        if keep and top.name != keep:
            bpy.data.objects.remove(obj)
        elif keep and obj is top:
            obj.location = (0, 0, 0)
    for mat in bpy.data.materials:  # Hide faces seen from behind, as the site does.
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        output = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
        mix, side, clear = nodes.new('ShaderNodeMixShader'), nodes.new('ShaderNodeNewGeometry'), nodes.new('ShaderNodeBsdfTransparent')
        front = output.inputs['Surface'].links[0].from_socket
        seen, only = nodes.new('ShaderNodeLightPath'), nodes.new('ShaderNodeMath')
        only.operation = 'MULTIPLY'
        links.new(side.outputs['Backfacing'], only.inputs[0])
        links.new(seen.outputs['Is Camera Ray'], only.inputs[1])
        links.new(only.outputs[0], mix.inputs[0])
        links.new(front, mix.inputs[1])
        links.new(clear.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], output.inputs['Surface'])
    size = {'basketball': 8, 'hoop': 5.0}.get(file, 1)  # Light the room-unit pieces the same way.
    white = file == 'console-white'
    world = scene.world = bpy.data.worlds.new('Neutral')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .66, .74, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .55 if white else .42
    turn = -1 if eye[2] < 0 else 1
    power = (1.05 if white else 1.0) * size ** 2
    for position, energy, spread, tint in [((-.55, .75, .55 * turn), 7.5, .45, (1, .93, .84)), ((.75, .40, .40 * turn), 2.6, .5, (.86, .92, 1)), ((.1, .7, -.65 * turn), 6.5, .5, (1, 1, 1))]:
        light = bpy.data.objects.new('Area', bpy.data.lights.new('Area', 'AREA'))
        light.data.energy, light.data.size, light.data.color = energy * power, spread * size, tint
        aim(light, tuple(c * size for c in position), (0, 0, 0))
        scene.collection.objects.link(light)
    if file == 'hoop':
        bpy.ops.mesh.primitive_plane_add(size=40, rotation=(math.pi / 2, 0, math.radians(28)), location=y_up((0, 0, -1.189)))  # The wall, at the site's angle.
    else:
        bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, -1 if file == 'basketball' else 0))
    bpy.context.object.data.materials.append(plain('Stage', .20 if white else .42))
    camera = scene.camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(camera)
    camera.data.lens, camera.data.clip_start = lens, .01
    aim(camera, eye, target)
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = args.width, args.width * 2 // 3
    scene.render.image_settings.file_format, scene.render.image_settings.quality = 'JPEG', 88
    scene.render.use_stamp = True
    for flag in ('date', 'time', 'render_time', 'frame', 'scene', 'camera', 'filename'):
        setattr(scene.render, f'use_stamp_{flag}', False)
    scene.render.use_stamp_note, scene.render.stamp_note_text = True, 'Blender render of the GLB, not the site'
    scene.render.stamp_font_size = 16
    scene.render.filepath = str((args.out / f'{name}.jpg').resolve())
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)
