# -*- coding: utf-8 -*-
"""
审模型用：导入 GLB，从 正/侧/背/45°俯/正俯 五个机位渲染，拼成一张对照图
用法: blender -b --python review_glb.py -- 模型.glb 输出.png
@author xiaming
"""
import sys
import math
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# 包围盒，用来对准相机
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center, size = (lo + hi) / 2, max(hi - lo)
print(f"[review] 尺寸 xyz = {tuple(round(v, 3) for v in (hi - lo))}，面数 = {sum(len(o.data.polygons) for o in meshes)}")

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items} else "BLENDER_EEVEE"
scene.render.resolution_x = scene.render.resolution_y = 600
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
nt = scene.world.node_tree
nt.nodes.clear()
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[0].default_value = (0.35, 0.35, 0.38, 1)
bg.inputs[1].default_value = 1.0
nt.links.new(bg.outputs[0], nt.nodes.new("ShaderNodeOutputWorld").inputs[0])

sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
scene.collection.objects.link(sun)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
cam.data.ortho_scale = size * 1.25
scene.collection.objects.link(cam)
scene.camera = cam

# glTF 导入后 Z 向上，-Y 为正面
views = {"front": (0, -1, 0), "side": (1, 0, 0), "back": (0, 1, 0), "45top": (0.7, -0.7, 0.7), "top": (0, -0.001, 1)}
files = []
for name, d in views.items():
    cam.location = center + Vector(d).normalized() * size * 3
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{out}.{name}.png"
    bpy.ops.render.render(write_still=True)
    files.append(scene.render.filepath)

# 拼图
imgs = [bpy.data.images.load(f) for f in files]
W = 600
sheet = bpy.data.images.new("sheet", W * len(imgs), W)
px = [0.0] * (W * len(imgs) * W * 4)
for i, im in enumerate(imgs):
    p = list(im.pixels)
    for y in range(W):
        row = p[y * W * 4:(y + 1) * W * 4]
        s = (y * W * len(imgs) + i * W) * 4
        px[s:s + W * 4] = row
sheet.pixels = px
sheet.filepath_raw = out
sheet.file_format = "PNG"
sheet.save()
print("[review] 输出", out)
