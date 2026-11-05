/** 使用真实像素遮罩验证 P1–P4；不依赖 Creator 或浏览器进程。@author xiaming */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { createCanvas } = require('@napi-rs/canvas');
let ts;
try { ts = require('typescript'); } catch (_) { ts = require('/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/Resources/resources/3d/engine/node_modules/typescript'); }
const source = fs.readFileSync(path.resolve(__dirname, '../../game/assets/scripts/Prologue.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const dom = new JSDOM('<canvas id="scene" width="640" height="640"></canvas>', { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
const canvases = new WeakMap();
const backing = c => { let b = canvases.get(c); if (!b || b.width !== c.width || b.height !== c.height) { b = createCanvas(c.width, c.height); canvases.set(c, b); } return b; };
w.HTMLCanvasElement.prototype.getContext = function () {
    const g = backing(this).getContext('2d');
    return new Proxy(g, { get(target, key) { if (key === 'drawImage') return (image, ...args) => target.drawImage(image instanceof w.HTMLCanvasElement ? backing(image) : image, ...args); const value = target[key]; return typeof value === 'function' ? value.bind(target) : value; }, set(target, key, value) { target[key] = value; return true; } });
};
w.HTMLCanvasElement.prototype.setPointerCapture = () => {};
w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 640 });
let clock = 0, nextId = 0;
const frames = new Map();
const context = { exports: {}, require: () => ({ game: { canvas: w.document.querySelector('#scene') }, sys: { localStorage: w.localStorage }, ImageAsset: class {}, resources: { load: (_, __, cb) => cb(null, { nativeUrl: 'portrait.png' }) }, Vec3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } } }), window: w, document: w.document, navigator: w.navigator, innerWidth: 640, innerHeight: 800, requestAnimationFrame: fn => { frames.set(++nextId, fn); return nextId; }, cancelAnimationFrame: id => frames.delete(id), console, AudioContext: undefined };
const cc = context.require(), moduleCache = new Map();
context.require = name => {
    if (name === 'cc') return cc;
    if (!moduleCache.has(name)) {
        const source = fs.readFileSync(path.resolve(__dirname, '../../game/assets/scripts', name + '.ts'), 'utf8');
        const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
        const child = { ...context, exports: {} }; vm.runInNewContext(compiled, child); moduleCache.set(name, child.exports);
    }
    return moduleCache.get(name);
};
vm.runInNewContext(js, context);
const cameras = [];
const play = new context.exports.Prologue({ worldToScreen(_, out) { out.x = 100; out.y = 350; } }, name => cameras.push(name));
const $ = id => w.document.getElementById(id);
const click = id => { assert.ok($(id), `missing ${id}`); $(id).click(); };
const frame = seconds => { for (let i = 0; i < seconds * 20; i++) { clock += 50; const f = [...frames.values()]; frames.clear(); f.forEach(fn => fn(clock)); } };
const dialogue = () => { let guard = 0; while ($('ac-dialog')) { assert.ok(guard++ < 100, 'dialogue stuck'); click('ac-dialog'); } };
const pointer = (kind, x, y, id = 1) => { const c = $('ac-coin'); c['onpointer' + kind]({ clientX: x, clientY: y, pointerId: id }); };

click('ac-start'); dialogue();
$('ac-name').value = '   '; click('ac-confirm'); assert.match($('ac-error').textContent, /请输入/);
$('ac-name').value = '一二三四五六七'; click('ac-confirm'); assert.match($('ac-error').textContent, /最多/);
$('ac-name').value = '<周>'; click('ac-confirm'); assert.match($('ac-error').textContent, /普通文字/);
$('ac-name').value = '小夏'; click('ac-confirm'); dialogue();
assert.ok($('ac-door')); frame(13); assert.match($('ac-hint').textContent, /玻璃门/);
click('ac-door'); assert.equal(cameras.at(-1), 'cam_door'); dialogue();
assert.match($('ac-goal').textContent, /擦去/);
pointer('down', 20, 20); pointer('move', 40, 20); pointer('up', 40, 20); frame(.1);
assert.match($('ac-coin-status').textContent, /擦净 0%/); // 擦背景不能累积
for (let y = 150; y <= 500 && $('ac-coin'); y += 35) {
    pointer('down', 130, y);
    for (let x = 130; x <= 510 && $('ac-coin'); x += 15) pointer('move', x, y);
    if ($('ac-coin')) pointer('up', 510, y);
}
assert.ok($('ac-dialog'), '85% cleaning should advance'); dialogue();
assert.match($('ac-goal').textContent, /翻到背面/);
pointer('down', 200, 320); pointer('move', 215, 320); pointer('up', 215, 320); assert.match($('ac-goal').textContent, /翻到背面/);
pointer('down', 200, 320); pointer('move', 365, 320); pointer('up', 365, 320); frame(.1);
assert.match($('ac-coin-status').textContent, /背面是光的/);
pointer('down', 365, 320); pointer('move', 185, 320); // 返回正面进入 zoom
assert.ok($('ac-plus'));
pointer('down', 280, 320, 1); pointer('down', 360, 320, 2);
pointer('move', 400, 320, 2); pointer('up', 280, 320, 1); pointer('up', 400, 320, 2);
frame(.1); assert.match($('ac-scale').textContent, /1.5/); // 双指缩放真实手势路径
click('ac-minus'); click('ac-minus');
click('ac-plus'); click('ac-plus'); click('ac-plus'); frame(1); assert.ok($('ac-coin')); // 1.75 不够
pointer('down', 320, 320); pointer('move', 520, 320); pointer('cancel', 520, 320);
click('ac-plus'); frame(1); assert.ok($('ac-coin'), 'off-center must not awaken');
click('ac-center'); frame(1); assert.ok($('ac-dialog')); dialogue();
assert.ok($('ac-a0')); click('ac-send'); assert.match($('ac-error').textContent, /写一句话/);
click('ac-a1'); dialogue(); assert.ok($('ac-replay'));
const saved = JSON.parse(w.localStorage.getItem('after-closing.prologue.p4.v1'));
assert.equal(saved.player_name, '小夏'); assert.equal(saved.coin_awake, true); assert.equal(saved.checkpoint, 'P4');
click('ac-replay'); click('ac-resume'); assert.match($('ac-summary').textContent, /小夏/);
// 所有预写选项和自由输入都可结束；注入只用于隔离测试回答子流程。
for (const choice of [0, 2, 'typed']) {
    play.answer();
    if (choice === 'typed') { $('ac-answer').value = '值一百块'; click('ac-send'); }
    else click('ac-a' + choice);
    dialogue(); assert.ok($('ac-replay'));
}
play.destroy(); assert.equal(w.document.querySelector('#ac-prologue'), null); assert.equal(frames.size, 0);
if (process.env.COIN_ART_OUTPUT) {
    const art = context.require('./CoinArt').makeCoinArtwork();
    fs.mkdirSync(process.env.COIN_ART_OUTPUT, { recursive: true });
    for (const name of ['front', 'back', 'rust']) fs.writeFileSync(path.join(process.env.COIN_ART_OUTPUT, name + '.png'), backing(art[name]).toBuffer('image/png'));
}
console.log('PASS: name validation, door hint/camera, real pixel cleaning threshold, background exclusion, front/back, zoom+centering, pointer cancel, all replies, P4 save/resume, cleanup.');
