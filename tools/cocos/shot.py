"""
本地起静态服务，用系统 Chrome 无头打开 H5 包，等 window.__acReady 后截图
用法: python3 tools/cocos/shot.py <web目录> <输出目录> "cam=main" "cam=close&spot=3" ...
每组 URL 参数出一张图，文件名由参数生成；控制台里的 warn/error/[Boot] 会打印出来
@author xiaming
"""
import sys, re, threading, http.server, functools
from playwright.sync_api import sync_playwright

web, out, queries = sys.argv[1], sys.argv[2], sys.argv[3:] or ['cam=main']


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(Quiet, directory=web))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--ignore-gpu-blocklist'])
    for q in queries:
        pg = b.new_page(viewport={'width': 600, 'height': 800})
        logs = []
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}'))
        pg.on('pageerror', lambda e: logs.append(f'pageerror: {e}'))
        pg.goto(f'http://127.0.0.1:8766/?{q}')
        try:
            pg.wait_for_function('window.__acReady === true', timeout=30000)
        except Exception:
            logs.append('超时：30 秒内没等到 __acReady')
        pg.wait_for_timeout(1500)
        name = re.sub(r'[^\w=.-]+', '_', q)
        pg.screenshot(path=f'{out}/shot_{name}.png')
        keep = [l for l in logs if ('error' in l or 'warn' in l or 'Boot' in l or '超时' in l) and 'favicon' not in l and '404' not in l]
        print(q, *keep, sep='\n  ')
    b.close()
srv.shutdown()
