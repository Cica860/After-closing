# -*- coding: utf-8 -*-
"""
SC1 大堂：写实材质 + Cycles 烘焙光照
在 build_sc1.py 导出的 sc1_lobby.glb 基础上：
  1. 按材质名换成 Poly Haven PBR 贴图（盒状投影，按米平铺，不依赖原 UV）
  2. 补回 glTF 没导出的面光源
  3. 每个静态物体新建 bake UV，Cycles 烘焙 漫反射(直接+间接+颜色) 到贴图
  4. 材质换成烘焙图，导出 GLB（Cocos 里用无光照材质显示，见 Boot.ts）
堇鼎、玻璃、镜片、自发光不参与烘焙
用法:
  blender -b --python sc1_bake.py -- 入.glb 输出目录 [--samples 64] [--texel 64] [--exposure 1.0] [--preview-only]
  --texel  每米多少像素（烘焙图尺寸按物体面积算，128~2048 之间）
@author xiaming
"""
import sys
import math
import argparse
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("glb")
ap.add_argument("out")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--texel", type=float, default=64)
ap.add_argument("--exposure", type=float, default=1.0)
ap.add_argument("--preview-only", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
OUT = Path(args.out)
(OUT / "bake").mkdir(parents=True, exist_ok=True)
TEX = Path(__file__).resolve().parent.parent / "textures"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=args.glb)

# ---------- 渲染设置：Cycles + Metal ----------
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
except Exception as e:  # 没有 GPU 就用 CPU
    print("[bake] GPU 不可用", e)
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"  # 烘焙图要线性→sRGB 的直接映射，别套 AgX
scene.view_settings.exposure = 0.0

w = bpy.data.worlds.new("夜")
scene.world = w
w.use_nodes = True
w.node_tree.nodes.clear()
bg = w.node_tree.nodes.new("ShaderNodeBackground")
bg.inputs[0].default_value = (0.008, 0.009, 0.011, 1)
w.node_tree.links.new(bg.outputs[0], w.node_tree.nodes.new("ShaderNodeOutputWorld").inputs[0])

# ---------- 1. PBR 材质 ----------


def pbr(name, tex, scale=1.0, tint=(1, 1, 1), rough_mul=1.0, metal=0.0, sat=1.0):
    """盒状投影的 PBR 材质；scale = 每米重复几次，sat = 饱和度倍率"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs[0], out.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def img(fn, colorspace):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(str(TEX / tex / fn), check_existing=True)
        n.image.colorspace_settings.name = colorspace
        n.projection = "BOX"
        n.projection_blend = 0.25
        nt.links.new(mp.outputs[0], n.inputs["Vector"])
        return n

    diff = img("diff.jpg", "sRGB")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    # Mix 节点同名接口有好几个（浮点/向量/颜色），按 identifier 取颜色那组
    ins = {s.identifier: s for s in mix.inputs}
    hs = nt.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = sat
    nt.links.new(diff.outputs["Color"], hs.inputs["Color"])
    nt.links.new(hs.outputs["Color"], ins["A_Color"])
    ins["B_Color"].default_value = (*tint, 1)
    nt.links.new({s.identifier: s for s in mix.outputs}["Result_Color"], b.inputs["Base Color"])
    rough = img("rough.jpg", "Non-Color")
    rm = nt.nodes.new("ShaderNodeMath")
    rm.operation = "MULTIPLY"
    rm.inputs[1].default_value = rough_mul
    nt.links.new(rough.outputs["Color"], rm.inputs[0])
    nt.links.new(rm.outputs[0], b.inputs["Roughness"])
    nor = img("nor.jpg", "Non-Color")
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
    b.inputs["Metallic"].default_value = metal
    return m


NEW = {
    "地_深色石材": pbr("地_石材", "granite_tile_03", 0.5, (0.45, 0.45, 0.47), 0.6),
    "墙_暗橄榄灰": pbr("墙_灰泥", "clay_plaster", 0.4, (0.42, 0.38, 0.3)),
    "木_暗": pbr("木", "dark_wood", 1.0, (0.8, 0.7, 0.6)),
    "柜座_深": pbr("柜座_木", "dark_wood", 1.0, (0.25, 0.22, 0.2)),
    "绒布_深紫黑": pbr("绒布", "velour_velvet", 2.0, (0.2, 0.16, 0.2), sat=0.3),
    "金属框_深灰": pbr("金属框", "metal_plate", 2.0, (0.35, 0.35, 0.36), 0.8, 0.9),
}
for o in scene.objects:
    if o.type != "MESH":
        continue
    for slot in o.material_slots:
        if slot.material and slot.material.name.split(".")[0] in NEW:
            slot.material = NEW[slot.material.name.split(".")[0]]

# ---------- 2. 补光（glTF 不导出面光，点光/聚光的强度也重设一遍） ----------


def area(name, loc, rot, size, energy, color, size_y=None):
    L = bpy.data.lights.new(name, "AREA")
    L.size = size
    if size_y:
        L.shape = "RECTANGLE"
        L.size_y = size_y
    L.energy = energy
    L.color = color
    o = bpy.data.objects.new(name, L)
    o.location = loc
    o.rotation_euler = rot
    scene.collection.objects.link(o)


# 坐标是 Blender 的 Z 向上（glTF 导入后已转回）
area("夜间余光_面", (0, 0, 4.4), (0, 0, 0), 8, 60, (0.75, 0.8, 0.9), 8)
area("桌面反光_面", (-0.8, -1.4, 2.2), (math.radians(20), 0, 0), 1.5, 50, (1.0, 0.8, 0.55))
area("柜内补光_面", (1.7, 0.5, 1.6), (math.radians(60), 0, 0), 0.5, 2.0, (1.0, 0.85, 0.65))
for o in scene.objects:
    if o.type == "LIGHT":
        n = o.name.split(".")[0]
        if n.startswith("应急光_"):
            o.data.energy = 30
            o.data.color = (0.15, 1.0, 0.35)
            o.data.shadow_soft_size = 0.1
        elif n == "柜内射灯":
            o.data.energy = 90
            o.data.color = (1.0, 0.78, 0.5)
for o in scene.objects:
    if o.type == "LIGHT":
        o.data.energy *= args.exposure

# ---------- 预览渲染（主机位、特写） ----------


def render(cam_name, fn):
    cam = bpy.data.objects.get(cam_name)
    if not cam:
        print("[bake] 没有机位", cam_name)
        return
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 600, 800
    scene.render.filepath = str(OUT / fn)
    scene.view_settings.view_transform = "AgX"
    bpy.ops.render.render(write_still=True)
    scene.view_settings.view_transform = "Standard"
    print("[bake] 预览", fn)


render("cam_main", "preview_main.png")
render("cam_close", "preview_close.png")
if args.preview_only:
    sys.exit(0)

# ---------- 3. 烘焙 ----------
# 房间的墙、地、天花：删掉背对房间的面，烘焙图全留给看得见的一面
ROOM = {"地面": (0, 0, 1), "天花": (0, 0, -1), "远墙": (0, -1, 0), "后墙": (0, 1, 0), "左墙": (1, 0, 0), "右墙": (-1, 0, 0)}
for name, inward in ROOM.items():
    o = bpy.data.objects.get(name)
    if not o:
        continue
    bm = bmesh.new()
    bm.from_mesh(o.data)
    rot = o.matrix_world.to_3x3()
    kill = [f for f in bm.faces if (rot @ f.normal).normalized().dot(Vector(inward)) < 0.9]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(o.data)
    bm.free()

SKIP = ("堇鼎", "玻璃", "柜玻璃", "门扇", "镜片", "应急灯", "门外夜色", "柜顶灯箱", "远柜灯")


def static_meshes():
    for o in scene.objects:
        if o.type != "MESH" or any(o.name.startswith(s) for s in SKIP):
            continue
        mats = [s.material.name for s in o.material_slots if s.material]
        if any(k in m for m in mats for k in ("玻璃", "镜片", "tripo")):
            continue
        yield o


def surface_area(o):
    s = sum(p.area for p in o.data.polygons)
    sc = o.matrix_world.to_scale()
    return s * abs(sc.x * sc.y * sc.z) ** (2 / 3)


scene.render.bake.margin = 8
scene.cycles.bake_type = "DIFFUSE"
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = True
baked = {}
objs = list(static_meshes())
print(f"[bake] 要烘焙 {len(objs)} 个物体")
for i, o in enumerate(objs):
    # bake UV
    uv = o.data.uv_layers.get("bake") or o.data.uv_layers.new(name="bake")
    o.data.uv_layers.active = uv
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    # 尺寸：按面积，2 的幂
    side = math.sqrt(max(surface_area(o), 0.01)) * args.texel
    res = int(2 ** round(math.log2(min(max(side, 128), 2048))))
    img = bpy.data.images.new(f"bake_{o.name}", res, res, float_buffer=True)
    # 每个材质槽都放一个选中的 Image 节点指向同一张图
    for slot in o.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        nt = m.node_tree
        n = nt.nodes.get("__bake__") or nt.nodes.new("ShaderNodeTexImage")
        n.name = "__bake__"
        n.image = img
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, uv_layer="bake", use_clear=True, margin=8)
    img.filepath_raw = str(OUT / "bake" / f"{i:02d}.png")
    img.file_format = "PNG"
    img.save()
    baked[o.name] = (img, res)
    print(f"[bake] {i + 1}/{len(objs)} {o.name} {res}px")

# ---------- 4. 换成烘焙图并导出 ----------
for o in objs:
    img, _ = baked[o.name]
    png = bpy.data.images.load(img.filepath_raw)
    m = bpy.data.materials.new(f"baked_{o.name}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = png
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "bake"
    nt.links.new(uvn.outputs[0], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 1.0
    o.data.materials.clear()
    o.data.materials.append(m)
    # 只留 bake UV，导出时就是 TEXCOORD_0
    for l in [l for l in o.data.uv_layers if l.name != "bake"]:
        o.data.uv_layers.remove(l)

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "sc1_baked.blend"))
bpy.ops.export_scene.gltf(filepath=str(OUT / "sc1_baked.glb"), export_format="GLB", export_yup=True,
                          export_lights=True, export_cameras=True, export_image_format="JPEG", export_jpeg_quality=90)
print("[bake] 完成", OUT / "sc1_baked.glb")
