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


# ---------- 1.5 陈设：独立展柜 + 扫描文物 + 天花灯带 ----------
SCANS = Path(__file__).resolve().parent.parent.parent / "art_ref" / "scans"


def cube(name, size, loc, material):
    """size 全尺寸，loc 底面中心"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0], loc[1], loc[2] + size[2] / 2))
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    return o


def emit_mat(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = strength
    nt.links.new(b.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return m


def scan(name, files, rot_x, height, loc, rot_z, unit=1.0, faces=20000):
    """导入扫描文物：合并、立正、缩放到指定高度、底部落在 loc、减面"""
    before = set(bpy.data.objects)
    for f in files:
        bpy.ops.import_scene.gltf(filepath=str(SCANS / f))
    objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.rotation_mode = "XYZ"
    o.rotation_euler = (math.radians(rot_x), 0, 0)
    o.scale = (unit, unit, unit)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    pts = [Vector(c) for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    k = height / (mx.z - mn.z)
    cen = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    o.data.transform(__import__("mathutils").Matrix.Scale(k, 4) @ __import__("mathutils").Matrix.Translation(-cen))
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(rot_z))
    dec = o.modifiers.new("dec", "DECIMATE")
    dec.ratio = min(1.0, faces / max(len(o.data.polygons), 1))
    bpy.ops.object.modifier_apply(modifier="dec")
    for m in o.data.materials:
        m.name = f"{name}_材质"
    return o


GLASS = bpy.data.materials.get("玻璃")
PLINTH = bpy.data.materials.get("展台_浅石")
LIGHTBOX = bpy.data.materials.get("柜顶灯箱")


def showcase(tag, x, y, art):
    """独立展柜：木底座 0.9 m + 浅石台面 + 玻璃罩 1.0 m + 顶盖灯箱 + 柜内射灯；art 是摆在台面上的物体"""
    cube(f"展柜{tag}_座", (0.8, 0.8, 0.9), (x, y, 0), NEW["柜座_深"])
    cube(f"展柜{tag}_台", (0.66, 0.66, 0.06), (x, y, 0.9), PLINTH)
    gh = 1.0
    for i, (dx, dy, sx, sy) in enumerate([(0, -0.4, 0.8, 0.01), (0, 0.4, 0.8, 0.01), (-0.4, 0, 0.01, 0.8), (0.4, 0, 0.01, 0.8)]):
        cube(f"柜玻璃_{tag}{i}", (sx, sy, gh), (x + dx, y + dy, 0.9), GLASS)
    cube(f"展柜{tag}_顶", (0.84, 0.84, 0.16), (x, y, 0.9 + gh), NEW["柜座_深"])
    cube(f"柜顶灯箱_{tag}", (0.66, 0.66, 0.01), (x, y, 0.9 + gh - 0.01), LIGHTBOX)
    L = bpy.data.lights.new(f"柜内射灯_{tag}", "SPOT")
    L.color = (1.0, 0.8, 0.55)
    L.energy = 45
    L.spot_size = math.radians(50)
    L.spot_blend = 0.5
    lo = bpy.data.objects.new(f"柜内射灯_{tag}", L)
    lo.location = (x, y, 0.9 + gh - 0.04)
    scene.collection.objects.link(lo)
    art(x, y, 0.96)



# 鉴定长桌：删掉白模里的方块道具，换成 Poly Haven 模型（CC0，blender/scripts/fetch_models.py 下载）
MODELS = Path(__file__).resolve().parent.parent / "models"
for o in list(scene.objects):
    if o.name.split(".")[0].startswith(("号码牌_", "放大镜", "登记单_")):
        bpy.data.objects.remove(o)
TX, TY, TR, TOP = -1.3, -2.2, math.radians(-8), 0.78   # 长桌中心、朝向、桌面高（同 build_sc1.py）


def table_xy(lx, ly):
    """桌面局部坐标（x 沿桌长，y 朝远墙为正）→ 世界坐标"""
    c, s_ = math.cos(TR), math.sin(TR)
    return (TX + lx * c - ly * s_, TY + lx * s_ + ly * c)


def prop(name, model, lx, ly, z=TOP, rot_z=0.0, rot_x=0.0, scale=1.0, tint=None, on_table=True):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(next((MODELS / model).glob("*.gltf"))))
    objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = f"道具_{name}"
    o.rotation_mode = "XYZ"
    o.rotation_euler = (math.radians(rot_x), 0, 0)
    o.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    zmin = min((o.matrix_world @ Vector(c)).z for c in o.bound_box)
    x, y = table_xy(lx, ly) if on_table else (lx, ly)
    o.location = (x, y, z - zmin)
    o.rotation_euler = (0, 0, (TR if on_table else 0) + math.radians(rot_z))
    if tint:
        for m in o.data.materials:
            b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if b and not b.inputs["Base Color"].is_linked:
                b.inputs["Base Color"].default_value = (*tint, 1)
            elif b:
                hs = m.node_tree.nodes.new("ShaderNodeHueSaturation")
                hs.inputs["Saturation"].default_value = 0.0
                hs.inputs["Value"].default_value = 0.25
                src = b.inputs["Base Color"].links[0].from_socket
                m.node_tree.links.new(src, hs.inputs["Color"])
                m.node_tree.links.new(hs.outputs["Color"], b.inputs["Base Color"])
    return o


# 送来鉴定的东西（桌面左段）；中间 lx≈0.25 是铜钱（Cocos 里加的），留空
prop("青花瓶", "antique_ceramic_vase_01", -0.12, 0.28, rot_z=20)  # 主机位只拍到桌子右 2/3，好看的往里放
prop("铜瓶", "brass_vase_01", -0.62, 0.3, scale=0.7)
prop("木盘", "carved_wooden_plate", -0.35, 0.05, rot_z=15)
prop("茶具", "tea_set_01", -0.6, -0.2, rot_z=-10, scale=0.4)
# 专家的工具（铜钱旁边）
prop("放大镜", "magnifying_glass_01", 0.5, 0.05, rot_x=90, rot_z=35)
prop("眼镜", "round_spectacles", 0.08, 0.22, rot_x=0, rot_z=-25)
prop("台灯", "desk_lamp_arm_01", 1.15, 0.38, rot_z=-140, scale=0.85, tint=(0.04, 0.04, 0.04))
# 登记（桌面右段）
prop("夹板", "clipboard", 0.95, -0.12, rot_z=12)
prop("便签", "office_notepads", 0.6, -0.3, rot_z=-6, scale=0.32)
prop("文具", "stationery_supplies", 0.8, 0.3, rot_z=-20, scale=0.9)
# 桌后两张凳子
prop("凳子_0", "chinese_stool", -0.6, 0.85, z=0, rot_z=180)
prop("凳子_1", "chinese_stool", 0.55, 0.85, z=0, rot_z=176)

# 主机位视野窄（水平约 ±29°），两座柜子要落在画面里、又不能挡玻璃门（门 x -4.4~-2.0, y 6）
# 远墙左段：方彝（毫米单位、已竖直、盖已扣好）
showcase("方彝", -0.9, 4.3, lambda x, y, z: scan("文物_方彝", ["fangyi_body.glb", "fangyi_lid.glb"], 0, 0.42, (x, y, z), 20, unit=0.001))
# 左侧中部：觥（米单位、躺倒，绕 X 转 90° 立起）
showcase("觥", -3.0, 1.7, lambda x, y, z: scan("文物_觥", ["gong_body.glb", "gong_lid.glb"], 90, 0.3, (x, y, z), -30))

# 天花灯带：沿 Y 方向三条，弱暖光，照亮天花和墙顶（自发光物体不烘焙，Cycles 里也当光源）
STRIP = emit_mat("灯带", (1.0, 0.8, 0.55), 0.25)
for i, x in enumerate((-3.0, 0.5, 4.0)):
    cube(f"灯带_{i}", (0.05, 7.0, 0.03), (x, 0.5, 4.42), STRIP)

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

SKIP = ("堇鼎", "玻璃", "柜玻璃", "门扇", "镜片", "应急灯", "门外夜色", "柜顶灯箱", "远柜灯", "文物_", "灯带")


def static_meshes():
    for o in scene.objects:
        if o.type != "MESH" or any(o.name.startswith(s) for s in SKIP):
            continue
        mats = [s.material.name for s in o.material_slots if s.material]
        if any(k in m for m in mats for k in ("玻璃", "镜片", "tripo", "文物_", "灯带")):
            continue
        yield o


def surface_area(o):
    s = sum(p.area for p in o.data.polygons)
    sc = o.matrix_world.to_scale()
    return s * abs(sc.x * sc.y * sc.z) ** (2 / 3)


# 漫反射烘焙里金属没有颜色（金属的颜色全在高光里）：道具的金属度临时归零，铜瓶、放大镜才不会烘成黑的
for o in scene.objects:
    if o.type == "MESH" and o.name.startswith("道具_"):
        for m in o.data.materials:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    for l in list(n.inputs["Metallic"].links):
                        m.node_tree.links.remove(l)
                    n.inputs["Metallic"].default_value = 0.0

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
    lo = 512 if o.name.startswith("道具_") else 128   # 道具小但要看清纹样
    res = int(2 ** round(math.log2(min(max(side, lo), 2048))))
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
