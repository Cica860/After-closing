"""
从 Poly Haven（全部 CC0）下载场景用的 PBR 贴图到 blender/textures/<名字>/
用法: python3 blender/scripts/fetch_textures.py [分辨率，默认 2k]
贴图不进 git，随时可以重新下
@author xiaming
"""
import json, os, sys, urllib.request

ASSETS = ['granite_tile_03', 'clay_plaster', 'dark_wood', 'velour_velvet', 'metal_plate']
MAPS = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough'}
RES = sys.argv[1] if len(sys.argv) > 1 else '2k'
ROOT = os.path.join(os.path.dirname(__file__), '..', 'textures')


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'after-closing-fetch'})
    return urllib.request.urlopen(req, timeout=60).read()


for a in ASSETS:
    files = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    out = os.path.join(ROOT, a)
    os.makedirs(out, exist_ok=True)
    for key, short in MAPS.items():
        if key not in files:
            print(a, '缺', key)
            continue
        info = files[key][RES]['jpg']
        path = os.path.join(out, f'{short}.jpg')
        if not os.path.exists(path):
            open(path, 'wb').write(get(info['url']))
        print(a, short, os.path.getsize(path) // 1024, 'KB')
