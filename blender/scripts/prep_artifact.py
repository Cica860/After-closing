# -*- coding: utf-8 -*-
"""
文物修整：Tripo GLB → 游戏可用 GLB
- 合并网格、修正朝向（正面朝 -Y，Blender 前视图看到的就是正面）
- 按真实高度缩放（米），可选把口沿拉圆
- 原点放到底部中心，落在地面 z=0
- Decimate 到三角面预算内
用法:
  blender -b --python prep_artifact.py -- 输入.glb 输出.glb --height 0.33 --rot-z -90 --tris 20000 [--round-xy]
@author xiaming
"""
import sys
import math
import argparse
import bpy
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("src")
ap.add_argument("dst")
ap.add_argument("--height", type=float, required=True, help="真实高度（米）")
ap.add_argument("--rot-z", type=float, default=0.0, help="绕 Z 轴旋转角度，用来把正面转到 -Y")
ap.add_argument("--tris", type=int, default=20000, help="三角面预算")
ap.add_argument("--round-xy", action="store_true", help="把 X、Y 方向尺寸拉成一致（圆口器物）")
ap.add_argument("--name", default=None, help="导出后的物体名")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=args.src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# 合并成一个物体，并把父级变换烘进网格
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
for o in list(bpy.context.scene.objects):
    if o.type == "EMPTY":
        bpy.data.objects.remove(o)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# 朝向（glTF 导入的物体默认是四元数模式，先切到欧拉角，否则 rotation_euler 不生效）
obj.rotation_mode = "XYZ"
obj.rotation_euler = (0, 0, math.radians(args.rot_z))
bpy.ops.object.transform_apply(rotation=True)


def bbox(o):
    pts = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


lo, hi = bbox(obj)
dim = hi - lo
s = args.height / dim.z
sx = sy = s
if args.round_xy:
    # 以较大的一边为准，把另一边拉齐
    m = max(dim.x, dim.y)
    sx, sy = s * m / dim.x, s * m / dim.y
obj.scale = (sx, sy, s)
bpy.ops.object.transform_apply(scale=True)

# 原点：底部中心，落地
lo, hi = bbox(obj)
offset = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
obj.data.transform(__import__("mathutils").Matrix.Translation(-offset))
obj.location = (0, 0, 0)

# 减面
tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
if tris > args.tris:
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = args.tris / tris
    bpy.ops.object.modifier_apply(modifier=mod.name)
tris2 = sum(len(p.vertices) - 2 for p in obj.data.polygons)

if args.name:
    obj.name = obj.data.name = args.name
lo, hi = bbox(obj)
print(f"[prep] {obj.name} 三角面 {tris} → {tris2}，尺寸(m) {tuple(round(v, 3) for v in (hi - lo))}")

bpy.ops.export_scene.gltf(filepath=args.dst, export_format="GLB", export_yup=True, use_selection=False)
print("[prep] 输出", args.dst)
