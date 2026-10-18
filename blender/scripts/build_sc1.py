# -*- coding: utf-8 -*-
"""
SC1 大堂（序章）程序化搭建
参照 art_ref/SC1_大堂/SC1-1.png（主视图）与 SC1-views.jpg（俯视）
坐标：米，Z 向上，镜头从长椅望向 +Y；远墙 y=+6，玻璃门在远墙左侧，展柜在右侧，长桌在近处
用法:
  blender -b --python build_sc1.py -- 堇鼎.glb 输出目录 [--samples 32]
产出：sc1.blend、sc1.glb、render_main.png、render_top.png
@author xiaming
"""
import sys
import math
import argparse
from pathlib import Path
import bpy
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("ding")
ap.add_argument("out")
ap.add_argument("--samples", type=int, default=32)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- 材质 ----------


def mat(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0, transmission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    b = nodes.get("Principled BSDF")
    if b is None:  # Blender 5 新建材质不再自带节点
        nodes.clear()
        b = nodes.new("ShaderNodeBsdfPrincipled")
        m.node_tree.links.new(b.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    return m


M = {
    "wall": mat("墙_暗橄榄灰", (0.16, 0.15, 0.11), 0.9),
    "floor": mat("地_深色石材", (0.05, 0.05, 0.052), 0.15),
    "ceil": mat("天花_黑", (0.02, 0.02, 0.02), 0.9),
    "glass": mat("玻璃", (0.8, 0.9, 0.9), 0.02, alpha=0.06),
    "frame": mat("金属框_深灰", (0.12, 0.12, 0.12), 0.3, 0.9),
    "plinth": mat("展台_浅石", (0.3, 0.27, 0.22), 0.6),
    "base": mat("柜座_深", (0.04, 0.04, 0.04), 0.5),
    "velvet": mat("绒布_深紫黑", (0.06, 0.045, 0.06), 1.0),
    "wood": mat("木_暗", (0.12, 0.07, 0.04), 0.5),
    "paper": mat("纸", (0.85, 0.83, 0.78), 0.8),
    "tag": mat("号码牌_米色", (0.75, 0.62, 0.42), 0.6),
    "brass": mat("黄铜", (0.75, 0.55, 0.25), 0.3, 1.0),
    "lens": mat("镜片", (0.6, 0.75, 0.7), 0.02, alpha=0.3),
    "exit": mat("应急灯_绿", (0.05, 0.6, 0.2), 0.4, emit=(0.1, 1.0, 0.3), emit_strength=8),
    "lightbox": mat("柜顶灯箱", (0.9, 0.8, 0.6), 0.5, emit=(1.0, 0.82, 0.55), emit_strength=0.08),
    "plaque": mat("说明牌_空白", (0.7, 0.68, 0.62), 0.7),
}

# ---------- 工具函数 ----------


def box(name, size, loc, material, rot_z=0.0, parent=None):
    """size 为全尺寸 (x, y, z)，loc 为底面中心"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0], loc[1], loc[2] + size[2] / 2))
    o = bpy.context.object
    o.name = name
    o.scale = size
    o.rotation_euler = (0, 0, math.radians(rot_z))
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    if parent:
        o.parent = parent
    return o


def cyl(name, r, h, loc, material, verts=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    return o


def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    o.location = loc
    scene.collection.objects.link(o)
    return o


# ---------- 房间 12 x 12 x 4.5 ----------
RX, RY, RH = 6.0, 6.0, 4.5
room = empty("SC1_大堂")
box("地面", (RX * 2, RY * 2, 0.02), (0, 0, -0.02), M["floor"], parent=room)
box("天花", (RX * 2, RY * 2, 0.05), (0, 0, RH), M["ceil"], parent=room)
box("远墙", (RX * 2, 0.2, RH), (0, RY, 0), M["wall"], parent=room)
box("左墙", (0.2, RY * 2, RH), (-RX, 0, 0), M["wall"], parent=room)
box("右墙", (0.2, RY * 2, RH), (RX, 0, 0), M["wall"], parent=room)
box("后墙", (RX * 2, 0.2, RH), (0, -RY, 0), M["wall"], parent=room)

# ---------- 玻璃大门（远墙左侧，双开） ----------
door = empty("玻璃大门")  # 子物体用世界坐标，父级放原点
door.parent = room
DW, DH = 2.6, 3.0
for i, x in enumerate((-3.2 - DW / 4, -3.2 + DW / 4)):
    box(f"门扇_{i}", (DW / 2 - 0.04, 0.03, DH), (x, RY - 0.2, 0), M["glass"], parent=door)
    box(f"门框_{i}", (DW / 2, 0.05, 0.06), (x, RY - 0.2, DH), M["frame"], parent=door)
    box(f"门把_{i}", (0.03, 0.06, 0.9), (-3.2 + (0.06 if i else -0.06), RY - 0.26, 0.7), M["frame"], parent=door)
box("门框_顶", (DW + 0.2, 0.08, 0.12), (-3.2, RY - 0.2, DH), M["frame"], parent=door)
for i, x in enumerate((-3.2 - DW / 2, -3.2, -3.2 + DW / 2)):
    box(f"门框_竖_{i}", (0.06, 0.08, DH), (x, RY - 0.2, 0), M["frame"], parent=door)
# 门外夜色：很淡的冷蓝自发光面，让玻璃门透出轮廓
night = mat("门外夜色", (0.0, 0.0, 0.0), 1.0, emit=(0.15, 0.25, 0.45), emit_strength=0.35)
box("门外夜色", (DW + 0.2, 0.02, DH), (-3.2, RY - 0.03, 0), night, parent=door)

# ---------- 应急灯（门右侧墙上 + 墙角） ----------
for i, (x, y, z, rz) in enumerate([(-1.2, RY - 0.11, 1.1, 0), (RX - 0.11, 3.5, 0.4, 90), (-RX + 0.11, 1.0, 0.4, 90)]):
    box(f"应急灯_{i}", (0.28, 0.03, 0.12), (x, y, z), M["exit"], rot_z=rz, parent=room)
    L = bpy.data.lights.new(f"应急光_{i}", "POINT")
    L.color = (0.15, 1.0, 0.35)
    L.energy = 25
    L.shadow_soft_size = 0.1
    lo = bpy.data.objects.new(f"应急光_{i}", L)
    lo.location = (x * 0.97, y * 0.97, z + 0.06)
    scene.collection.objects.link(lo)

# ---------- 堇鼎展柜（右侧） ----------
CX, CY = 1.7, 1.0
case = empty("堇鼎展柜", (0, 0, 0))
box("柜座", (1.1, 1.1, 0.95), (CX, CY, 0), M["base"], parent=case)
box("展台", (0.9, 0.9, 0.12), (CX, CY, 0.95), M["plinth"], parent=case)
GH = 1.35
for i, (dx, dy, sx, sy) in enumerate([(0, -0.55, 1.1, 0.01), (0, 0.55, 1.1, 0.01), (-0.55, 0, 0.01, 1.1), (0.55, 0, 0.01, 1.1)]):
    box(f"柜玻璃_{i}", (sx, sy, GH), (CX + dx, CY + dy, 0.95), M["glass"], parent=case)
box("柜顶", (1.14, 1.14, 0.22), (CX, CY, 0.95 + GH), M["base"], parent=case)
box("柜顶灯箱", (0.9, 0.9, 0.01), (CX, CY, 0.95 + GH - 0.01), M["lightbox"], parent=case)
# 柜内射灯（暖）
spot = bpy.data.lights.new("柜内射灯", "SPOT")
spot.color = (1.0, 0.78, 0.5)
spot.energy = 70
spot.spot_size = math.radians(45)
spot.spot_blend = 0.4
so = bpy.data.objects.new("柜内射灯", spot)
so.location = (CX, CY, 0.95 + GH - 0.05)
scene.collection.objects.link(so)

# 柜内正面弱补光，让鼎的纹饰能看清
ff = bpy.data.lights.new("柜内补光", "AREA")
ff.size = 0.5
ff.energy = 0.6
ff.color = (1.0, 0.85, 0.65)
ffo = bpy.data.objects.new("柜内补光", ff)
ffo.location = (CX, CY - 0.5, 1.6)
ffo.rotation_euler = (math.radians(60), 0, 0)
scene.collection.objects.link(ffo)

# 堇鼎
bpy.ops.import_scene.gltf(filepath=args.ding)
ding = [o for o in bpy.context.selected_objects if o.type == "MESH"][0]
ding.name = "堇鼎"
ding.rotation_mode = "XYZ"
ding.location = (CX, CY, 0.95 + 0.12)
ding.rotation_euler = (0, 0, math.radians(-20))  # 略侧，和参考图一样能看到两只耳
ding.parent = case
empty("cam_ding_closeup", (CX - 0.2, CY - 1.4, 1.45)).parent = case

# 说明牌（展柜前，斜立，空白）
plaque = empty("说明牌")
box("说明牌_立杆", (0.05, 0.05, 0.95), (CX - 0.15, CY - 0.95, 0), M["frame"], parent=plaque)
pb = box("说明牌_面板", (0.5, 0.02, 0.32), (CX - 0.15, CY - 0.95, 0.9), M["plaque"], parent=plaque)
# 绕面板自身中心后仰 35°（直接改顶点，避免旋转中心落在世界原点）
from mathutils import Matrix
cen = sum((v.co for v in pb.data.vertices), Vector()) / len(pb.data.vertices)
pb.data.transform(Matrix.Translation(cen) @ Matrix.Rotation(math.radians(-35), 4, "X") @ Matrix.Translation(-cen))
box("说明牌_卡槽", (0.42, 0.03, 0.03), (CX - 0.15, CY - 1.03, 0.98), M["frame"], parent=plaque)

# ---------- 鉴定长桌（近处，略斜） ----------
TX, TY, TR = -1.3, -2.2, -8
table = empty("鉴定长桌", (TX, TY, 0))
table.rotation_euler = (0, 0, math.radians(TR))
table.parent = room
box("桌面_绒布", (2.6, 1.0, 0.04), (0, 0, 0.74), M["velvet"], parent=table)
box("桌裙_前", (2.6, 0.02, 0.7), (0, -0.5, 0.06), M["velvet"], parent=table)
box("桌裙_左", (0.02, 1.0, 0.7), (-1.3, 0, 0.06), M["velvet"], parent=table)
box("桌裙_右", (0.02, 1.0, 0.7), (1.3, 0, 0.06), M["velvet"], parent=table)
# 号码牌：三角立牌
for i, (x, y, r) in enumerate([(-0.9, 0.2, 10), (-0.55, -0.1, -15), (-0.2, 0.25, 5), (0.15, -0.05, 20), (0.45, 0.3, -5), (-0.75, -0.3, 30), (0.0, 0.05, -25)]):
    t = box(f"号码牌_{i + 1:02d}", (0.08, 0.05, 0.06), (x, y, 0.78), M["tag"], rot_z=r, parent=table)
# 放大镜
mg = empty("放大镜", (0.35, -0.15, 0.785))
mg.parent = table
bpy.ops.mesh.primitive_torus_add(major_radius=0.055, minor_radius=0.007, location=(0, 0, 0))
ring = bpy.context.object
ring.name = "放大镜_圈"
ring.data.materials.append(M["brass"])
ring.parent = mg
lens = cyl("放大镜_镜片", 0.05, 0.004, (0, 0, 0), M["lens"])
lens.parent = mg
h = cyl("放大镜_柄", 0.009, 0.13, (0.12, -0.04, 0), M["wood"], rot=(0, math.radians(90), math.radians(-20)))
h.parent = mg
# 登记单
for i in range(6):
    box(f"登记单_{i}", (0.3, 0.21, 0.003), (0.85 + 0.004 * i, -0.1 - 0.003 * i, 0.78 + 0.003 * i), M["paper"], rot_z=8 + i, parent=table)

# ---------- 长椅（镜头所在，只放一段入画边缘） ----------
bench = empty("长椅")
bench.parent = room
box("长椅_座面", (1.8, 0.45, 0.06), (0.3, -4.3, 0.42), M["wood"], parent=bench)
for x in (-0.5, 1.1):
    box(f"长椅_腿_{x}", (0.06, 0.4, 0.42), (x, -4.3, 0), M["frame"], parent=bench)

# ---------- 远处展柜剪影（左墙） ----------
for i, y in enumerate((-1.0, 1.5)):
    box(f"远柜_{i}", (0.6, 1.8, 2.2), (-RX + 0.4, y, 0), M["base"], parent=room)
    box(f"远柜灯_{i}", (0.02, 1.6, 0.02), (-RX + 0.72, y, 2.1), M["lightbox"], parent=room)

# 夜间余光：很弱的天花面光，让墙、桌能看出轮廓
fill = bpy.data.lights.new("夜间余光", "AREA")
fill.shape = "RECTANGLE"
fill.size, fill.size_y = 8, 8
fill.energy = 35
fill.color = (0.75, 0.8, 0.9)
fo = bpy.data.objects.new("夜间余光", fill)
fo.location = (0, 0, RH - 0.1)
scene.collection.objects.link(fo)
# 桌面上方一点暖色反光（来自展柜方向）
bounce = bpy.data.lights.new("桌面反光", "AREA")
bounce.size = 1.5
bounce.energy = 40
bounce.color = (1.0, 0.8, 0.55)
bo = bpy.data.objects.new("桌面反光", bounce)
bo.location = (TX + 0.5, TY + 0.8, 2.2)
bo.rotation_euler = (math.radians(20), 0, 0)
scene.collection.objects.link(bo)

# ---------- 环境与相机 ----------
w = bpy.data.worlds.new("夜")
scene.world = w
w.use_nodes = True
nt = w.node_tree
nt.nodes.clear()
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[0].default_value = (0.008, 0.009, 0.011, 1)
bg.inputs[1].default_value = 1.0
nt.links.new(bg.outputs[0], nt.nodes.new("ShaderNodeOutputWorld").inputs[0])

engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
scene.eevee.taa_render_samples = args.samples
if hasattr(scene.eevee, "use_raytracing"):
    scene.eevee.use_raytracing = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - High Contrast" if "AgX - High Contrast" in [l.identifier for l in scene.view_settings.bl_rna.properties["look"].enum_items] else "None"
scene.view_settings.exposure = 0.9


def camera(name, loc, target, lens=24, ortho=None):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    if ortho:
        c.type = "ORTHO"
        c.ortho_scale = ortho
    o = bpy.data.objects.new(name, c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)
    return o


# 主机位：长椅上坐着往前看（竖屏 3:4）
cam_main = camera("cam_main", (-0.6, -4.8, 2.0), (0.0, 2.0, 0.55), lens=24)
cam_top = camera("cam_top", (0, 0, 20), (0, 0.001, 0), ortho=13)
# 特写：说明牌 + 堇鼎（序章 P8~P10 的机位）
cam_close = camera("cam_close", (CX - 0.5, CY - 2.4, 1.5), (CX, CY, 1.2), lens=35)

ceil = bpy.data.objects["天花"]
for cam, fn, (rx, ry) in [(cam_main, "render_main.png", (900, 1200)), (cam_top, "render_top.png", (1000, 1000)), (cam_close, "render_close.png", (900, 1200))]:
    scene.camera = cam
    ceil.hide_render = cam is cam_top
    scene.render.resolution_x, scene.render.resolution_y = rx, ry
    scene.render.filepath = str(OUT / fn)
    bpy.ops.render.render(write_still=True)
    print("[sc1] 渲染", scene.render.filepath)

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "sc1.blend"))
bpy.ops.export_scene.gltf(filepath=str(OUT / "sc1.glb"), export_format="GLB", export_yup=True, export_lights=True, export_cameras=True)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH")
print(f"[sc1] 三角面合计 {tris}（含堇鼎）；输出 {OUT}")
