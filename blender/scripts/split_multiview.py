# -*- coding: utf-8 -*-
"""
把一行排列的多视图（纯白背景）切成单张视角图，给 Tripo 多视图生成用
- 去掉右下角生图水印（涂白）
- 每张切图补成正方形白底，器物居中
用法: python split_multiview.py 多视图.jpg 输出目录 名字前缀 [--mirror-left-as-right]
@author xiaming
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np

VIEWS = ["front", "left", "back", "right"]


def split(src: str, out_dir: str, prefix: str, mirror: bool = False) -> None:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    a = np.asarray(im).copy()
    # 右下角水印区域涂白（豆包水印约占宽 12%、高 6%）
    a[int(h * 0.92):, int(w * 0.86):] = 255
    ink = (a.min(axis=2) < 225)  # 非白像素
    cols = ink.sum(axis=0) > 2
    # 找出连续的非白列段，即每个视角
    segs, start = [], None
    for x, c in enumerate(cols):
        if c and start is None:
            start = x
        elif not c and start is not None:
            if x - start > w * 0.05:
                segs.append((start, x))
            start = None
    if start is not None:
        segs.append((start, w))
    if len(segs) != 4:
        raise SystemExit(f"{src}: 切出 {len(segs)} 段，不是 4 段，请人工检查")
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    clean = Image.fromarray(a)
    crops = {}
    for name, (x0, x1) in zip(VIEWS, segs):
        rows = np.where(ink[:, x0:x1].sum(axis=1) > 2)[0]
        box = (x0, rows.min(), x1, rows.max() + 1)
        c = clean.crop(box)
        side = int(max(c.size) * 1.15)
        crops[name] = ImageOps.pad(c, (side, side), color=(255, 255, 255))
    if mirror:
        crops["right"] = ImageOps.mirror(crops["left"])
    for name, c in crops.items():
        p = out / f"{prefix}-{name}.png"
        c.save(p)
        print(p, c.size)


if __name__ == "__main__":
    split(sys.argv[1], sys.argv[2], sys.argv[3], "--mirror-left-as-right" in sys.argv)
