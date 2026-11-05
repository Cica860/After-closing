"""从 OFL Noto Sans Phags Pa 导出竖排钱文轮廓（非实物拓片）。@author xiaming
用法：PYTHONPATH=<依赖目录> python3 export_coin_glyphs.py <NotoSansPhagsPa-Regular.ttf>
依赖 fonttools、uharfbuzz；普通 H5 构建无需运行此脚本。
"""
import sys, json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
import uharfbuzz as hb

font_path = Path(sys.argv[1])
tt = TTFont(font_path)
glyphs = tt.getGlyphSet()
font = hb.Font(hb.Face(font_path.read_bytes()))
font.scale = (tt['head'].unitsPerEm, tt['head'].unitsPerEm)
output = []

for word in ['\ua848\ua857', '\ua85d\ua867\ua866\ua84b', '\ua849\ua85f\ua843', '\ua84e\ua853']:
    # Noto 的 Phags-pa 采用横排侧转字形：先横排连写，再将整词顺时针转为竖排。
    buf = hb.Buffer(); buf.add_str(word); buf.guess_segment_properties(); buf.direction = 'ltr'
    hb.shape(font, buf)
    commands = []
    cursor_x = cursor_y = 0
    class Pen(BasePen):
        def point(self, p): return [round(p[1] + oy, 2), round(p[0] + ox, 2)]
        def _moveTo(self, p): commands.append(['M', *self.point(p)])
        def _lineTo(self, p): commands.append(['L', *self.point(p)])
        def _curveToOne(self, a, b, c): commands.append(['C', *self.point(a), *self.point(b), *self.point(c)])
        def _qCurveToOne(self, a, b): commands.append(['Q', *self.point(a), *self.point(b)])
        def _closePath(self): commands.append(['Z'])
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        ox, oy = cursor_x + pos.x_offset, cursor_y + pos.y_offset
        glyphs[tt.getGlyphName(info.codepoint)].draw(Pen(glyphs))
        cursor_x += pos.x_advance; cursor_y += pos.y_advance
    xs = [c[i] for c in commands for i in range(1, len(c), 2)]
    ys = [c[i] for c in commands for i in range(2, len(c), 2)]
    output.append({'text': word, 'bounds': [min(xs), min(ys), max(xs), max(ys)], 'commands': commands})

target = Path(__file__).resolve().parents[2] / 'game/assets/scripts/CoinGlyphs.ts'
target.write_text('/** Noto Sans Phags Pa 轮廓重排；OFL-1.1，见 tools/h5-preview/licenses。不是实物摹本。@author xiaming */\nexport const COIN_GLYPHS = ' + json.dumps(output, ensure_ascii=True, separators=(',', ':')) + ';\n')
print('Exported', len(output), 'words to', target)
