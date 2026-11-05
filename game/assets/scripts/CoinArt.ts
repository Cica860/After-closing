/** 程序化铜钱材质：缓存正背面与可擦锈层，不依赖外部图片。@author xiaming */
import { COIN_GLYPHS } from './CoinGlyphs';

const hash = (x: number, y: number, seed = 0) => {
    let n = Math.imul(x + seed * 13, 374761393) ^ Math.imul(y - seed * 7, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, seed: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
};
const radius = (angle: number) => 173.5 + Math.sin(angle * 7 + .3) * .65 + Math.sin(angle * 19) * .45 + Math.cos(angle * 31) * .25;

function texture(rust: boolean, seed: number) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 400;
    const g = canvas.getContext('2d')!, image = g.createImageData(400, 400);
    for (let y = 24; y < 377; y++) for (let x = 24; x < 377; x++) {
        const dx = x - 200, dy = y - 200, r = Math.hypot(dx, dy), edge = radius(Math.atan2(dy, dx));
        if (r > edge || (Math.abs(dx) < 26 && Math.abs(dy) < 26)) continue;
        const clouds = noise(x / 35, y / 35, seed) * .58 + noise(x / 11, y / 11, seed + 1) * .3 + noise(x / 4, y / 4, seed + 2) * .12;
        const grain = (hash(x, y, seed) - .5) * (rust ? 19 : 13);
        const p = Math.max(0, Math.min(1, (clouds - .36) * 2.4));
        const light = 1.12 - (dx + dy) / 1000;
        const metal = rust ? [89, 85, 59] : [137, 119, 78], patina = rust ? [47, 76, 62] : [46, 75, 57];
        const i = (y * 400 + x) * 4;
        for (let c = 0; c < 3; c++) image.data[i + c] = (metal[c] * (1 - p) + patina[c] * p) * light + grain;
        image.data[i + 3] = Math.round(Math.min(1, edge - r) * 255);
    }
    g.putImageData(image, 0, 0);
    return canvas;
}

function drawWord(g: CanvasRenderingContext2D, word: typeof COIN_GLYPHS[number], x: number, y: number, w: number, h: number, color: string) {
    const [x0, y0, x1, y1] = word.bounds;
    g.save(); g.translate(x - w / 2, y - h / 2); g.scale(w / (x1 - x0), h / (y1 - y0)); g.translate(-x0, -y0);
    g.beginPath();
    for (const command of word.commands) {
        const c = command as (string | number)[], a = c.slice(1) as number[];
        if (c[0] === 'M') g.moveTo(a[0], a[1]);
        else if (c[0] === 'L') g.lineTo(a[0], a[1]);
        else if (c[0] === 'Q') g.quadraticCurveTo(a[0], a[1], a[2], a[3]);
        else if (c[0] === 'C') g.bezierCurveTo(a[0], a[1], a[2], a[3], a[4], a[5]);
        else g.closePath();
    }
    g.fillStyle = color; g.fill(); g.restore();
}

function finishFace(canvas: HTMLCanvasElement, front: boolean) {
    const g = canvas.getContext('2d')!;
    // 窄而磨损的外廓，去掉原先过亮的规整金圈。
    g.strokeStyle = '#363e2c'; g.lineWidth = 9; g.beginPath(); g.arc(200, 200, 164, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#b19a60aa'; g.lineWidth = 2.2; g.beginPath(); g.arc(199.3, 199.1, 169, -.94 * Math.PI, .6 * Math.PI); g.stroke();
    g.strokeStyle = '#7a815a88'; g.lineWidth = 3; g.beginPath(); g.arc(200, 200, 160, 0, Math.PI * 2); g.stroke();
    if (front) {
        // 钱文释读上下左右；使用真实 Phags-pa 编码的字体轮廓重排，非实物拓片。
        const boxes = [[200, 99, 43, 80], [200, 303, 44, 87], [99, 200, 49, 100], [301, 200, 49, 91]];
        boxes.forEach(([x, y, w, h], i) => {
            drawWord(g, COIN_GLYPHS[i], x - .6, y - .9, w, h, '#b5a473');
            drawWord(g, COIN_GLYPHS[i], x + .5, y + .8, w, h, '#303f2c');
            drawWord(g, COIN_GLYPHS[i], x, y, w, h, '#73774d');
        });
    }
    g.strokeStyle = '#38412c'; g.lineWidth = 7; g.strokeRect(168, 168, 64, 64);
    g.strokeStyle = '#a99562bb'; g.lineWidth = 2; g.strokeRect(167.5, 167.5, 64, 64);
    // 点蚀、锈斑与细划痕在字面上也有延续，避免字体像贴纸。
    for (let i = 0; i < 1700; i++) {
        const x = 28 + hash(i, 0, 77) * 344, y = 28 + hash(i, 1, 77) * 344;
        if (Math.hypot(x - 200, y - 200) > 170 || (Math.abs(x - 200) < 33 && Math.abs(y - 200) < 33)) continue;
        g.fillStyle = i % 3 ? '#243e302e' : '#d2bb7b25';
        g.beginPath(); g.ellipse(x, y, .3 + hash(i, 3) * 1.1, .3 + hash(i, 4) * .7, hash(i, 5) * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 34; i++) {
        const x = 65 + hash(i, 0, 88) * 270, y = 65 + hash(i, 1, 88) * 270;
        if (Math.hypot(x - 200, y - 200) > 150 || (Math.abs(x - 200) < 40 && Math.abs(y - 200) < 40)) continue;
        g.strokeStyle = '#d3c28b29'; g.lineWidth = .45; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 + hash(i, 2, 88) * 13, y - 2); g.stroke();
    }
    g.clearRect(174, 174, 52, 52);
}

export function makeCoinArtwork() {
    const front = texture(false, 31), back = texture(false, 71), rust = texture(true, 16);
    finishFace(front, true); finishFace(back, false);
    const g = rust.getContext('2d')!;
    g.strokeStyle = '#67664b'; g.lineWidth = 3; g.beginPath(); g.arc(200, 200, 169, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#4a573d'; g.lineWidth = 5; g.strokeRect(169, 169, 62, 62);
    return { front, back, rust };
}
