"""
从 Poly Haven（CC0）下载 glTF 模型到 blender/models/<名字>/（不进 git）
用法: python3 blender/scripts/fetch_models.py [分辨率，默认 1k]
@author xiaming
"""
import json, os, sys, urllib.request

MODELS = ['magnifying_glass_01', 'round_spectacles', 'desk_lamp_arm_01', 'clipboard', 'office_notepads',
          'stationery_supplies', 'antique_ceramic_vase_01', 'brass_vase_01', 'carved_wooden_plate', 'tea_set_01',
          'chinese_stool', 'vintage_suitcase', 'WetFloorSign_01']
RES = sys.argv[1] if len(sys.argv) > 1 else '1k'
ROOT = os.path.join(os.path.dirname(__file__), '..', 'models')


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'after-closing-fetch'}), timeout=120).read()


for m in MODELS:
    files = json.loads(get(f'https://api.polyhaven.com/files/{m}'))
    g = files['gltf'][RES]['gltf']
    out = os.path.join(ROOT, m)
    os.makedirs(out, exist_ok=True)
    main = os.path.join(out, os.path.basename(g['url']))
    if not os.path.exists(main):
        open(main, 'wb').write(get(g['url']))
    for rel, info in g.get('include', {}).items():
        p = os.path.join(out, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if not os.path.exists(p):
            open(p, 'wb').write(get(info['url']))
    print(m, 'ok', len(g.get('include', {})), '个附件')
