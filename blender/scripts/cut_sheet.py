"""
把白底角色表情表切成单张透明 PNG
用法: python3 blender/scripts/cut_sheet.py 表情表.png 输出目录 前缀 [--round]（--round：圆形角色，圆外透明）
做法：按非白列切分角色；从四角 + 每个角色的"洞"（中心附近的纯白区域）泛洪填充成透明，再羽化边缘
@author xiaming
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

src, out, prefix = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
out.mkdir(parents=True, exist_ok=True)
im = Image.open(src).convert('RGB')
W, H = im.size
px = im.load()


def white(p, t=235):
    return p[0] > t and p[1] > t and p[2] > t


# 每列是否有非白像素 → 连续区间就是一个角色
cols = [any(not white(px[x, y]) for y in range(0, H, 2)) for x in range(W)]
spans, s = [], None
for x, c in enumerate(cols + [False]):
    if c and s is None:
        s = x
    elif not c and s is not None:
        if x - s > 40:
            spans.append((s, x))
        s = None
print('角色数', len(spans))
for i, (x0, x1) in enumerate(spans):
    sub = im.crop((x0, 0, x1, H))
    w, h = sub.size
    rows = [y for y in range(h) if any(not white(sub.getpixel((x, y))) for x in range(0, w, 2))]
    y0, y1 = rows[0], rows[-1] + 1
    pad = 12
    sub = sub.crop((max(0, -pad), max(0, y0 - pad), w, min(h, y1 + pad)))
    w, h = sub.size
    # 泛洪：四角 + 中心向下扫找到的白洞
    mask = Image.new('L', (w, h), 0)
    marker = sub.copy()
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    # 方孔：中心列 45%~85% 高度里最亮的点
    cx = w // 2
    ys = range(int(h * 0.45), int(h * 0.85))
    yb = max(ys, key=lambda y: sum(sub.getpixel((cx, y))))
    if sum(sub.getpixel((cx, yb))) > 3 * 200:
        seeds.append((cx, yb))
    for sd in seeds:
        ImageDraw.floodfill(marker, sd, (255, 0, 255), thresh=95)  # 容差大一点：吃掉方孔里的灰阶和地面投影
    mp = marker.load()
    mk = mask.load()
    for y in range(h):
        for x in range(w):
            mk[x, y] = 0 if mp[x, y] == (255, 0, 255) else 255
    if '--round' in sys.argv:
        # 圆形角色：圆外一律透明（去掉地面投影）；直径取宽度
        r = (w - 2) / 2
        circ = Image.new('L', (w, h), 0)
        top = next(y for y in range(h) if any(mk[x, y] for x in range(w)))
        ImageDraw.Draw(circ).ellipse((1, top, w - 1, top + 2 * r), fill=255)
        mask = Image.composite(mask, circ, circ)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    rgba = sub.convert('RGBA')
    rgba.putalpha(mask)
    # 去白边：半透明像素原来混着白底，按透明度把颜色往边缘色（取 --edge，默认古铜）拉
    edge = (96, 72, 40)
    rp = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = rp[x, y]
            if 0 < a < 250 or (a >= 250 and min(r, g, b) > 225):
                t = a / 255
                rp[x, y] = (int(r * t + edge[0] * (1 - t)), int(g * t + edge[1] * (1 - t)), int(b * t + edge[2] * (1 - t)), a)
    rgba.save(out / f'{prefix}_{i}.png')
    print(out / f'{prefix}_{i}.png', rgba.size)
