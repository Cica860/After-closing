/** 不依赖 Creator 的交互预览；复用 Prologue.ts，非微信小游戏构建。@author xiaming */
import { build } from 'esbuild';
import { mkdir, cp, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const output = path.resolve(process.argv[2] || path.join(root, 'game/build/p1-p4-preview'));
await mkdir(output, { recursive: true });
await build({ entryPoints: [path.join(here, 'main.ts')], outfile: path.join(output, 'app.js'), bundle: true, format: 'esm', target: 'es2020', alias: { cc: path.join(here, 'cc-preview.ts') } });
const revision = createHash('sha256').update(await readFile(path.join(output, 'app.js'))).digest('hex').slice(0, 12);
await mkdir(path.join(output, 'assets'), { recursive: true });
await cp(path.join(root, 'game/assets/resources/models/sc1_lobby.glb'), path.join(output, 'assets/sc1_lobby.glb'));
await cp(path.join(root, 'game/assets/resources/ui/tongbao'), path.join(output, 'assets/tongbao'), { recursive: true, filter: source => !source.endsWith('.meta') });
await cp(path.join(root, 'game/assets/resources/textures'), path.join(output, 'assets/textures'), { recursive: true, filter: source => !source.endsWith('.meta') });
await cp(path.join(here, 'licenses'), path.join(output, 'licenses'), { recursive: true });
await writeFile(path.join(output, 'index.html'), `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>闭馆之后 · P1–P4 试玩</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#080e0c;color:#ddd8c3;font-family:system-ui}canvas#scene{display:block;width:100%;height:100%}#loading{position:fixed;inset:0;display:grid;place-content:center;text-align:center;background:#101b16;letter-spacing:3px}#loading p{font-size:12px;color:#a4b49c}</style></head><body><canvas id="scene"></canvas><div id="loading"><h2>闭馆之后</h2><p id="load-status">正在准备展厅……</p></div><script type="module" src="./app.js?v=${revision}"></script></body></html>`);
console.log('H5 preview:', output);
