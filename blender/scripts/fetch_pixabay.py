"""
从 Pixabay 下载视频素材到 art_ref/素材/视频/（原件不进 git，清单见 art_ref/素材/README.md）
用法: PIXABAY_KEY=<key> python3 blender/scripts/fetch_pixabay.py [medium|small]
Key 只从环境变量读，不写进仓库
Pixabay Content License：可商用、免署名；不得原样单独转售
@author xiaming
"""
import json, os, sys, urllib.request

VIDEOS = {
    42157: '墨迹洇开_白底',
    42151: '墨花绽开_黑底',
    17613: '墨线爬开',
    19427: '笔刷转场',
    69066: '烟雾_黑底',
    9552: '烟带_横向',
    335197: '烟柱_竖版循环',
    3227: '浮尘_黑底',
}
KEY = os.environ['PIXABAY_KEY']
Q = sys.argv[1] if len(sys.argv) > 1 else 'medium'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'art_ref', '素材', '视频')
os.makedirs(OUT, exist_ok=True)


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'after-closing'}), timeout=120).read()


for vid, name in VIDEOS.items():
    h = json.loads(get(f'https://pixabay.com/api/videos/?key={KEY}&id={vid}'))['hits'][0]
    v = h['videos'].get(Q) or h['videos']['small']
    path = os.path.join(OUT, f'{vid}_{name}.mp4')
    if not os.path.exists(path):
        open(path, 'wb').write(get(v['url']))
    print(vid, name, f"{v['width']}x{v['height']}", f"{h['duration']}s", os.path.getsize(path) // 1024, 'KB', h['pageURL'])
