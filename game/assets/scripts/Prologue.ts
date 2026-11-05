/** H5 首轮可玩切片：P1–P4；预写对话，不调用 AI。@author xiaming */
import { Camera, game, ImageAsset, resources, sys, Vec3 } from 'cc';

type Stage = 'start' | 'dialogue' | 'name' | 'door' | 'clean' | 'flip' | 'zoom' | 'answer' | 'done';
type Line = { who: string; text: string; face?: number };
const SAVE_KEY = 'after-closing.prologue.p4.v1';

/** 页面 UI 仅服务 H5 原型；微信小游戏须迁移到 Cocos UI，不能直接复用 DOM。 */
export class Prologue {
    private root: HTMLElement;
    private stage: Stage = 'start';
    private player = '老周';
    private tick = 0;
    private idle = 0;
    private lines: Line[] = [];
    private next: () => void = () => {};
    private shown = 0;
    private textTime = 0;
    private hint = '';
    private coin: HTMLCanvasElement | null = null;
    private rust = document.createElement('canvas');
    private pointers = new Map<number, { x: number; y: number }>();
    private clean = 0;
    private quarter = 0;
    private yaw = 0;
    private sawBack = false;
    private scale = 1;
    private pan = { x: 0, y: 0 };
    private pinch = 0;
    private hold = 0;
    private audio: AudioContext | null = null;
    private faces: string[] = [];
    private face = 4;
    private view: 'hall' | 'coin' = 'hall';
    private destroyed = false;
    private raf = 0;
    private lastFrame = 0;
    private saveWarning = '';
    private visibility = () => { this.pointers.clear(); this.pinch = 0; this.lastFrame = 0; };

    constructor(private camera: Camera, private useCam: (name: string) => void) {
        document.getElementById('ac-prologue')?.remove();
        this.root = document.createElement('section');
        this.root.id = 'ac-prologue';
        this.root.setAttribute('aria-label', '闭馆之后序章试玩');
        this.root.innerHTML = `<style>${STYLE}</style><div class="ac-shade"></div><header><span>闭馆之后 <small>序章 · 鉴定日</small></span><span id="ac-step">P1—P4 试玩</span></header><div id="ac-goal" role="status"></div><div id="ac-content"></div><div id="ac-hint" role="status"></div><footer>H5 首轮试玩 · 钱币纹样为占位 · 对话使用预写台词</footer>`;
        document.body.appendChild(this.root);
        document.addEventListener('visibilitychange', this.visibility);
        window.addEventListener('blur', this.visibility);
        for (let i = 0; i < 5; i++) resources.load(`ui/tongbao/tongbao_${i}`, ImageAsset, (err, asset) => {
            if (!err && !this.destroyed) {
                this.faces[i] = asset.nativeUrl;
                const img = this.root.querySelector<HTMLImageElement>('.ac-spirit');
                if (img && this.face === i) img.src = asset.nativeUrl;
            }
        });
        this.startScreen();
        this.raf = requestAnimationFrame(t => this.frame(t));
    }

    destroy() {
        this.destroyed = true;
        cancelAnimationFrame(this.raf);
        document.removeEventListener('visibilitychange', this.visibility);
        window.removeEventListener('blur', this.visibility);
        this.audio?.close();
        this.root.remove();
    }

    private el<T extends HTMLElement = HTMLElement>(id: string): T { return this.root.querySelector('#' + id)!; }
    private button(id: string, fn: () => void) { this.el(id).onclick = fn; }
    private set(stage: Stage, step: string, goal = '') {
        this.stage = stage; this.idle = 0; this.hold = 0;
        this.root.dataset.stage = stage;
        this.root.classList.remove('ac-speaking');
        this.pointers.clear(); this.pinch = 0;
        this.el('ac-step').textContent = step;
        this.el('ac-goal').textContent = goal;
        this.el('ac-hint').textContent = '';
        this.el('ac-content').innerHTML = '';
        this.coin = null;
    }

    private cameraView(name: string) {
        this.view = name === 'cam_coin' ? 'coin' : 'hall';
        this.root.dataset.view = this.view;
        this.useCam(name);
    }

    private startScreen() {
        this.cameraView('cam_main');
        this.set('start', '序章 · 鉴定日');
        let saved = false;
        try { const s = JSON.parse(sys.localStorage.getItem(SAVE_KEY) || 'null'); saved = s?.version === 1 && s?.coin_awake === true && typeof s.player_name === 'string'; } catch (_) { /* 损坏或禁用存储时仍可从头开始 */ }
        this.el('ac-content').innerHTML = `<article class="ac-card ac-intro"><p class="ac-kicker">首都博物馆 · 闭馆后</p><h1>它们需要<br>被叫对名字。</h1><p>一个卖仿品的摊主，一枚十块钱收来的铜钱。<br>你在空无一人的展厅醒来。</p><button id="ac-start">从长椅上醒来</button>${saved ? '<button class="ac-secondary" id="ac-resume">查看已完成的 P4 存档</button>' : ''}<small>建议戴耳机 · 电脑鼠标 / 手机触控</small></article>`;
        this.button('ac-start', () => { this.unlockAudio(); this.tone(110, .3); this.intro(); });
        if (saved) this.button('ac-resume', () => {
            try { const s = JSON.parse(sys.localStorage.getItem(SAVE_KEY)!); this.player = s.player_name; this.finish(false); } catch (_) { this.intro(); }
        });
    }

    private intro() {
        this.root.classList.add('ac-waking');
        this.say([{ who: '摊主 · 内心', text: '……几点了？人呢？' }, { who: '摊主 · 内心', text: '登记单？……登记人那栏还没填。' }], () => this.name(), 'P1 · 醒来');
    }

    private name() {
        this.set('name', 'P1 · 登记', '在登记单上留下你的名字');
        this.el('ac-content').innerHTML = `<article class="ac-card ac-register"><p class="ac-kicker">鉴定日 · 登记单</p><h2>登记人</h2><label for="ac-name">名字（最多 6 字）</label><input id="ac-name" autocomplete="off" value="老周" placeholder="请输入名字"><p class="ac-muted">送鉴物品：铜钱一枚</p><p id="ac-error" role="alert"></p><button id="ac-confirm">填好了</button></article>`;
        const input = this.el<HTMLInputElement>('ac-name');
        const confirm = () => {
            const value = input.value.trim();
            if (!value) { this.el('ac-error').textContent = '请输入名字，或使用“老周”。'; return; }
            if (Array.from(value).length > 6) { this.el('ac-error').textContent = '名字最多 6 字，请缩短后再确认。'; return; }
            // 首轮本地输入校验；正式敏感词服务尚未接入，不伪称完整过滤。
            if (/[<>\u0000-\u001f]/.test(value)) { this.el('ac-error').textContent = '请使用普通文字填写名字。'; return; }
            this.player = value;
            this.say([{ who: '登记单', text: `登记人：${value}。送鉴物品：铜钱一枚。` }, { who: '摊主 · 内心', text: '鉴个寂寞。十块钱收的。' }], () => this.door(), 'P1 · 登记完成');
        };
        this.button('ac-confirm', confirm);
        input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) confirm(); };
    }

    private door() {
        this.cameraView('cam_main');
        this.set('door', 'P2 · 出不去', '去门口看看');
        this.hint = '玻璃门在展厅左前方。点击门把手旁的光圈。';
        this.el('ac-content').innerHTML = '<button id="ac-door" aria-label="推开玻璃门"><span>◇</span>玻璃门</button>';
        this.button('ac-door', () => {
            if (this.stage !== 'door') return;
            this.cameraView('cam_door'); this.tone(80, .15);
            this.say([{ who: '玻璃门', text: '咔哒。门锁死了，推不动。' }, { who: '手机', text: '18:00 · 无服务' }, { who: '摊主 · 内心', text: '保安呢……不对，保安下班也得巡逻吧。' }, { who: '摊主 · 内心', text: '……兜里怎么这么烫？' }, { who: '铜钱', text: '钱面上的锈，在应急灯下泛着一层诡异的绿光。' }], () => this.beginCoin(), 'P2 · 门锁死了');
        });
    }

    private beginCoin() {
        this.cameraView('cam_coin');
        this.clean = 0; this.quarter = 0; this.yaw = 0; this.sawBack = false; this.scale = 1; this.pan = { x: 0, y: 0 };
        this.rust.width = this.rust.height = 400;
        const g = this.rust.getContext('2d')!;
        g.fillStyle = '#42534a'; g.beginPath(); g.arc(200, 200, 174, 0, Math.PI * 2); g.fill();
        let seed = 17;
        for (let i = 0; i < 2600; i++) {
            seed = (seed * 1664525 + 1013904223) >>> 0; const x = seed % 400;
            seed = (seed * 1664525 + 1013904223) >>> 0; const y = seed % 400;
            g.fillStyle = ['#7e8257', '#2a443c', '#67735a', '#886b43'][i % 4]; g.fillRect(x, y, 2 + i % 5, 2 + i % 6);
        }
        g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(200, 200, 174, 0, Math.PI * 2); g.fill();
        g.globalCompositeOperation = 'destination-out'; g.fillRect(174, 174, 52, 52); g.globalCompositeOperation = 'source-over';
        this.coinUI('clean');
    }

    private coinUI(stage: 'clean' | 'flip' | 'zoom') {
        const goal = stage === 'clean' ? '来回擦去钱面锈迹' : stage === 'flip' ? '左右拖动，把铜钱翻到背面，再翻回来' : '放大到 2 倍以上，把方孔移到中央';
        this.set(stage, 'P3 · ' + ({ clean: '擦钱币', flip: '翻过来', zoom: '看看方孔' }[stage]), goal);
        this.hint = stage === 'clean' ? '按住钱面来回擦拭，擦净 85% 即可。' : stage === 'flip' ? '左右拖动约半个画布宽度，可以看到光的背面。' : '手机：双指张开，再单指移动。电脑：滚轮放大，拖动移动。也可点 ＋ / −。';
        this.el('ac-content').innerHTML = `<div class="ac-inspect"><canvas id="ac-coin" width="640" height="640" aria-label="可擦拭翻转缩放的铜钱"></canvas><p id="ac-coin-status" role="status"></p>${stage === 'zoom' ? '<div class="ac-tools"><button id="ac-minus" aria-label="缩小">−</button><span id="ac-scale">1.0×</span><button id="ac-plus" aria-label="放大">＋</button><button id="ac-center">居中</button></div>' : ''}<button class="ac-secondary" id="ac-help">操作提示</button></div>`;
        this.coin = this.el<HTMLCanvasElement>('ac-coin');
        this.button('ac-help', () => { this.el('ac-hint').textContent = this.hint; });
        if (stage === 'zoom') {
            this.button('ac-plus', () => this.zoomBy(0.25)); this.button('ac-minus', () => this.zoomBy(-0.25));
            this.button('ac-center', () => { this.pan = { x: 0, y: 0 }; this.idle = 0; });
        }
        const canvas = this.coin;
        canvas.onpointerdown = e => {
            this.unlockAudio(); canvas.setPointerCapture(e.pointerId);
            const p = this.point(e); this.pointers.set(e.pointerId, p);
            if (this.stage === 'clean') this.erase(p, p);
            if (this.pointers.size === 2) this.pinch = this.distance();
        };
        canvas.onpointermove = e => {
            const prev = this.pointers.get(e.pointerId); if (!prev) return;
            const p = this.point(e); this.pointers.set(e.pointerId, p);
            if (this.stage === 'clean') this.erase(prev, p);
            else if (this.stage === 'flip') {
                this.yaw += (p.x - prev.x) / 180 * Math.PI;
                if (Math.abs(p.x - prev.x) > .1) this.idle = 0;
                if (Math.cos(this.yaw) < -.85) this.sawBack = true;
                if (this.sawBack && Math.cos(this.yaw) > .95) { this.yaw = 0; this.coinUI('zoom'); }
            } else if (this.stage === 'zoom') {
                if (this.pointers.size === 2) {
                    const distance = this.distance(); if (this.pinch > 0) this.zoomBy((distance / this.pinch - 1) * this.scale);
                    this.pinch = distance;
                } else { this.pan.x = Math.max(-220, Math.min(220, this.pan.x + p.x - prev.x)); this.pan.y = Math.max(-220, Math.min(220, this.pan.y + p.y - prev.y)); this.idle = 0; }
            }
        };
        const end = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.pinch = 0; };
        canvas.onpointerup = end; canvas.onpointercancel = end; canvas.onlostpointercapture = end;
        canvas.onwheel = e => { if (this.stage === 'zoom') { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? .15 : -.15); } };
        this.drawCoin();
    }

    private point(e: PointerEvent) { const r = this.coin!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 640, y: (e.clientY - r.top) / r.height * 640 }; }
    private distance() { const a = Array.from(this.pointers.values()); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
    private zoomBy(delta: number) { const old = this.scale; this.scale = Math.max(1, Math.min(3, this.scale + delta)); if (old !== this.scale) this.idle = 0; }

    private erase(a: { x: number; y: number }, b: { x: number; y: number }) {
        const g = this.rust.getContext('2d')!;
        g.globalCompositeOperation = 'destination-out'; g.lineWidth = 51; g.lineCap = 'round';
        g.beginPath(); g.moveTo((a.x - 120), (a.y - 120)); g.lineTo((b.x - 120) + .01, (b.y - 120) + .01); g.stroke();
        g.globalCompositeOperation = 'source-over';
        const data = g.getImageData(0, 0, 400, 400).data;
        let remaining = 0, total = 0;
        for (let y = 28; y < 372; y += 4) for (let x = 28; x < 372; x += 4) {
            if (Math.hypot(x - 200, y - 200) > 172 || (x >= 174 && x < 226 && y >= 174 && y < 226)) continue;
            total++; if (data[(y * 400 + x) * 4 + 3] > 64) remaining++;
        }
        const value = 1 - remaining / total;
        if (value > this.clean + .001) this.idle = 0;
        this.clean = value;
        const quarter = Math.floor(this.clean * 4);
        if (quarter > this.quarter) { this.quarter = quarter; navigator.vibrate?.(30); this.tone(270 + quarter * 80, .08); if (quarter >= 2) this.coin?.classList.add('ac-shiver'); }
        if (this.clean >= .85) this.say([{ who: '摊主 · 内心', text: '这字……哪国的？收的时候没细看。' }], () => this.coinUI('flip'), 'P3 · 锈迹擦净');
    }

    private drawCoin() {
        if (!this.coin) return;
        const g = this.coin.getContext('2d')!; g.clearRect(0, 0, 640, 640);
        g.save(); g.translate(320 + this.pan.x, 320 + this.pan.y); g.scale(this.scale * Math.max(.045, Math.abs(Math.cos(this.yaw))), this.scale);
        const grad = g.createRadialGradient(-60, -90, 10, 0, 0, 175); grad.addColorStop(0, '#bba36b'); grad.addColorStop(.7, '#7e7547'); grad.addColorStop(1, '#303e32');
        g.shadowColor = '#9aab6a'; g.shadowBlur = 20; g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 174, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = '#b7a66c'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 162, 0, Math.PI * 2); g.stroke();
        if (Math.cos(this.yaw) >= 0) {
            // 抽象磨损刻痕占位，不冒充尚待实物核对的八思巴文字形。
            g.strokeStyle = '#414c36'; g.lineWidth = 8;
            for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(-18, -138); g.lineTo(-18, -77); g.lineTo(16, -77); g.moveTo(7, -135); g.lineTo(7, -94); g.lineTo(29, -94); g.stroke(); g.restore(); }
        }
        if (this.stage === 'clean') g.drawImage(this.rust, -200, -200);
        g.clearRect(-26, -26, 52, 52); g.strokeStyle = '#d2bf79'; g.lineWidth = 4; g.strokeRect(-28, -28, 56, 56); g.restore();
        if (this.stage === 'zoom') { g.strokeStyle = '#d1c29466'; g.setLineDash([5, 8]); g.beginPath(); g.arc(320, 320, 96, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
        const status = this.el('ac-coin-status');
        status.textContent = this.stage === 'clean' ? `擦净 ${Math.floor(this.clean * 100)}% / 85%` : this.stage === 'flip' ? (this.sawBack ? '背面是光的。再翻回正面。' : '看看背面。') : `${this.scale.toFixed(1)} 倍 · 把方孔对准光圈`;
        const size = this.root.querySelector('#ac-scale'); if (size) size.textContent = this.scale.toFixed(1) + '×';
    }

    private awake() {
        this.tone(660, .6);
        this.say([{ who: '通宝', text: '哎哟，可算擦干净了。你这手，跟砂纸似的。', face: 0 }, { who: '通宝', text: `${this.player}是吧？我认得你。潘家园东二排，第七个摊。`, face: 0 }, { who: '通宝', text: '你收我的时候花了多少？十块？……你还把我跟一筐假的混一块儿，三个二十五往外卖！', face: 1 }, { who: '通宝', text: '你说说，本宝到底值多少？', face: 0 }], () => this.answer(), 'P4 · 通宝醒来');
    }

    private answer() {
        this.set('answer', 'P4 · 和通宝说话', '选一句回答，或自己写一句');
        this.face = 0;
        this.el('ac-content').innerHTML = `<article class="ac-card ac-answer">${this.portrait()}<p class="ac-kicker">通宝</p><h2>本宝到底值多少？</h2><button id="ac-a0">十块，不能再多了</button><button id="ac-a1">你是真的？</button><button id="ac-a2">钱……钱会说话？</button><label for="ac-answer">自己说一句（最多 60 字）</label><div class="ac-input-row"><input id="ac-answer" maxlength="60" placeholder="说给通宝听"><button id="ac-send">发送</button></div><p id="ac-error" role="alert"></p></article>`;
        this.hint = '选上面任意一句，或输入一句话后点发送。';
        const reply = (index: number, input?: string) => {
            if (this.stage !== 'answer') return;
            const texts = ['十块？本宝在土里埋了几百年，你再添个零！', '你自己看呗。本宝可不是你摊上那些货。', '本宝在土里埋了几百年，什么没见过。倒是你，胆子这么小？'];
            this.say([{ who: this.player, text: input || ['十块，不能再多了', '你是真的？', '钱……钱会说话？'][index] }, { who: '通宝', text: texts[index], face: index === 0 ? 1 : index === 1 ? 2 : 0 }], () => this.finish(true), 'P4 · 首次对话');
        };
        [0, 1, 2].forEach(i => this.button('ac-a' + i, () => reply(i)));
        const send = () => { const input = this.el<HTMLInputElement>('ac-answer').value.trim(); if (!input) { this.el('ac-error').textContent = '写一句话，或选择上方回答。'; return; } reply(0, input); };
        this.button('ac-send', send);
        this.el<HTMLInputElement>('ac-answer').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) send(); };
    }

    private finish(write: boolean) {
        this.face = 4; this.cameraView('cam_main'); this.saveWarning = '';
        if (write) try { sys.localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, player_name: this.player, coin_clean: Math.round(this.clean * 100), coin_awake: true, checkpoint: 'P4' })); } catch (_) { this.saveWarning = '浏览器未允许保存；本次流程已完成，刷新后需重玩。'; }
        this.set('done', 'P4 · 已完成', '第一段可玩流程已打通');
        this.el('ac-content').innerHTML = `<article class="ac-card ac-complete">${this.portrait()}<p class="ac-kicker">通宝已醒来</p><h1>闭馆之后，<br>故事才刚开始。</h1><p id="ac-summary"></p><p id="ac-save"></p><p class="ac-muted">本次试玩到此结束。接下来是 P5：湮来了。</p><button id="ac-replay">重新试玩 P1–P4</button></article>`;
        this.el('ac-summary').textContent = `${this.player}，你完成了登记、试门、擦拭、翻面、缩放和首次对话。`;
        this.el('ac-save').textContent = this.saveWarning || (write ? 'P4 进度已保存在当前浏览器。' : '已读取当前浏览器的 P4 存档。');
        this.button('ac-replay', () => this.startScreen());
    }

    private portrait() { return `<img class="ac-spirit" alt="通宝" ${this.faces[this.face] ? `src="${this.faces[this.face]}"` : ''}>`; }
    private say(lines: Line[], next: () => void, step: string) {
        this.set('dialogue', step); this.lines = lines.slice(); this.next = next; this.showLine();
    }
    private showLine() {
        const line = this.lines[0]; this.shown = 0; this.textTime = 0;
        this.root.classList.toggle('ac-speaking', line.who === '通宝');
        if (line.face !== undefined) this.face = line.face;
        this.el('ac-content').innerHTML = `<div class="ac-dialog-wrap">${line.who === '通宝' ? this.portrait() : ''}<button id="ac-dialog" aria-label="继续对话"><span id="ac-who"></span><span id="ac-text" aria-live="polite"></span><small>点击显示全句 / 继续 ▷</small></button></div>`;
        this.el('ac-who').textContent = line.who;
        this.button('ac-dialog', () => {
            if (this.shown < Array.from(line.text).length) { this.shown = Array.from(line.text).length; this.el('ac-text').textContent = line.text; return; }
            this.lines.shift(); if (this.lines.length) this.showLine(); else { const next = this.next; this.next = () => {}; next(); }
        });
    }

    private frame(t: number) {
        if (this.destroyed) return;
        const dt = this.lastFrame ? Math.min((t - this.lastFrame) / 1000, .1) : 0; this.lastFrame = t;
        const editing = ['INPUT', 'TEXTAREA'].indexOf(document.activeElement?.tagName || '') >= 0;
        if (!document.hidden && !editing) this.idle += dt;
        this.tick += dt;
        if (this.stage === 'dialogue' && this.lines.length) {
            this.textTime += dt;
            const count = Math.floor(this.textTime * 20);
            if (count > this.shown) { this.shown = count; this.el('ac-text').textContent = Array.from(this.lines[0].text).slice(0, count).join(''); }
        }
        if (this.stage === 'door') {
            const p = new Vec3(); this.camera.worldToScreen(new Vec3(-3.2, 1.4, -5.8), p);
            const canvas = game.canvas!; const rect = canvas.getBoundingClientRect();
            const button = this.el('ac-door');
            button.style.left = `${Math.max(65, Math.min(innerWidth - 65, rect.left + p.x / canvas.width * rect.width))}px`;
            button.style.top = `${Math.max(130, Math.min(innerHeight - 130, rect.top + (1 - p.y / canvas.height) * rect.height))}px`;
            button.classList.toggle('ac-emphasis', this.idle >= 12);
        }
        if (this.coin) this.drawCoin();
        if (this.stage === 'zoom') {
            if (!document.hidden && !this.pointers.size && this.scale >= 2 && Math.hypot(this.pan.x, this.pan.y) <= 96) this.hold += dt; else this.hold = 0;
            if (this.hold >= .3) this.awake();
        }
        const threshold = this.stage === 'clean' ? 6 : this.stage === 'zoom' ? 8 : 12;
        if (['door', 'clean', 'flip', 'zoom', 'answer'].indexOf(this.stage) >= 0 && this.idle >= threshold) this.el('ac-hint').textContent = (this.idle >= threshold + 20 ? '提示：' : '') + this.hint;
        this.raf = requestAnimationFrame(n => this.frame(n));
    }

    private unlockAudio() {
        try { if (!this.audio) this.audio = new AudioContext(); if (this.audio.state === 'suspended') this.audio.resume(); } catch (_) { /* 静音设备不影响流程 */ }
    }
    private tone(freq: number, seconds: number) {
        if (!this.audio) return;
        const o = this.audio.createOscillator(), g = this.audio.createGain();
        o.frequency.value = freq; o.type = 'sine'; g.gain.setValueAtTime(.035, this.audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, this.audio.currentTime + seconds);
        o.connect(g); g.connect(this.audio.destination); o.start(); o.stop(this.audio.currentTime + seconds);
    }
}

const STYLE = `
#ac-prologue{position:fixed;inset:0;z-index:20;color:#e8dfc7;font:16px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;pointer-events:none;isolation:isolate}
#ac-prologue *{box-sizing:border-box}#ac-prologue .ac-shade{position:absolute;inset:0;z-index:-1;background:linear-gradient(#050a0bd9,transparent 30%,transparent 60%,#050a0be8)}
#ac-prologue header{position:absolute;top:max(20px,env(safe-area-inset-top));left:5%;right:5%;display:flex;justify-content:space-between;gap:16px;font-size:14px;letter-spacing:2px;color:#c5b994}
#ac-prologue header small{display:block;font-size:10px;letter-spacing:3px;color:#9caa9c}#ac-prologue #ac-step{font-size:12px;text-align:right}
#ac-prologue #ac-goal{position:absolute;top:100px;left:8%;right:8%;text-align:center;letter-spacing:2px;text-shadow:0 2px 8px #000}
#ac-prologue #ac-content{position:absolute;inset:0}#ac-prologue button,#ac-prologue input{font:inherit;pointer-events:auto}
#ac-prologue button{cursor:pointer;border:1px solid #a69c6f80;border-radius:3px;background:#20342eeb;color:#eee5cc;padding:12px 20px;min-height:46px;transition:background .15s}
#ac-prologue button:hover{background:#395044}#ac-prologue button:focus-visible,#ac-prologue input:focus-visible{outline:2px solid #e5cd8d;outline-offset:3px}
#ac-prologue .ac-card{pointer-events:auto;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,90vw);max-height:calc(100dvh - 170px);overflow:auto;padding:28px;background:linear-gradient(135deg,#142420f5,#0d1716f5);border:1px solid #a3966e66;box-shadow:0 20px 80px #0008}
#ac-prologue h1{font-family:"Songti SC",serif;font-size:34px;line-height:1.45;letter-spacing:4px;font-weight:400;margin:16px 0}#ac-prologue h2{font-weight:400;margin:8px 0 20px;font-size:24px}
#ac-prologue p{margin:12px 0}#ac-prologue .ac-kicker{font-size:11px;letter-spacing:4px;color:#bcac80}#ac-prologue .ac-muted{font-size:13px;color:#a6b2a7}
#ac-prologue .ac-card>button{display:block;width:100%;margin:10px 0}#ac-prologue small{display:block;color:#a4afa3;font-size:11px}#ac-prologue .ac-secondary{background:transparent;color:#c7cbb7;border-color:#71887566}
#ac-prologue label{display:block;font-size:13px;margin:12px 0 6px}#ac-prologue input{min-width:0;width:100%;padding:12px;color:#f4ecd4;background:#080f0e;border:1px solid #718875;border-radius:3px}
#ac-prologue #ac-error{color:#edb49c;min-height:20px;font-size:13px}#ac-prologue #ac-door{position:absolute;transform:translate(-50%,-50%);background:#101c18b8;white-space:nowrap;font-size:13px;box-shadow:0 0 25px #a6bb7155}
#ac-prologue #ac-door span{display:block;font-size:24px;color:#e2ce8d}#ac-prologue .ac-emphasis{animation:ac-pulse 1.5s infinite}
#ac-prologue .ac-dialog-wrap{position:absolute;left:5%;right:5%;bottom:max(55px,calc(env(safe-area-inset-bottom) + 35px));max-width:850px;margin:auto}
#ac-prologue #ac-dialog{width:100%;min-height:160px;text-align:left;background:#0d1917f2;border-left:3px solid #ad9d69;padding:20px 24px}
#ac-prologue #ac-who{display:block;font-size:13px;color:#d6bd83;letter-spacing:3px;margin-bottom:10px}#ac-prologue #ac-text{display:block;min-height:52px;font-size:17px}#ac-prologue #ac-dialog small{text-align:right;margin-top:10px}
#ac-prologue .ac-spirit{display:block;width:145px;height:145px;object-fit:contain;filter:drop-shadow(0 0 24px #a5ac6855);margin:-10px auto 0}#ac-prologue .ac-spirit:not([src]){visibility:hidden}
#ac-prologue .ac-dialog-wrap>.ac-spirit{margin:0 0 -10px 12px;width:180px;height:180px}#ac-prologue .ac-input-row{display:flex;gap:8px}#ac-prologue .ac-input-row button{flex-shrink:0}
#ac-prologue .ac-answer{padding:20px 26px}#ac-prologue .ac-answer .ac-spirit{height:100px;width:100px}#ac-prologue .ac-answer h2{font-size:20px;margin:4px 0 12px}#ac-prologue .ac-answer>button{padding:8px 12px}
#ac-prologue .ac-inspect{position:absolute;inset:150px 0 110px;display:flex;flex-direction:column;align-items:center;justify-content:center}
#ac-prologue #ac-coin{display:block;flex-shrink:1;min-height:0;width:min(80vw,430px,55dvh);height:auto;aspect-ratio:1;touch-action:none;pointer-events:auto;filter:drop-shadow(0 8px 35px #000)}
#ac-prologue #ac-coin-status{font-size:13px;color:#d0ccaa;margin:0 0 8px}#ac-prologue .ac-tools{display:flex;align-items:center;gap:10px;margin-bottom:8px}#ac-prologue .ac-tools button{padding:5px 14px}#ac-prologue .ac-tools span{min-width:45px;text-align:center}
#ac-prologue #ac-help{padding:6px 16px;font-size:12px}#ac-prologue #ac-hint{position:absolute;bottom:max(48px,calc(env(safe-area-inset-bottom) + 35px));left:6%;right:6%;text-align:center;font-size:13px;color:#e0d3a7;text-shadow:0 2px 6px #000}
#ac-prologue footer{position:absolute;bottom:max(12px,env(safe-area-inset-bottom));width:100%;text-align:center;font-size:10px;color:#8c9c8e;letter-spacing:1px}
#ac-prologue .ac-complete{text-align:center}#ac-prologue .ac-complete h1{font-size:28px}#ac-prologue .ac-complete p{font-size:13px}
@keyframes ac-pulse{50%{box-shadow:0 0 35px #d9c47d99}}@keyframes ac-shiver{25%{translate:3px 0}75%{translate:-3px 0}}#ac-prologue .ac-shiver{animation:ac-shiver .18s 2}
@media(max-height:650px){#ac-prologue header{top:10px}#ac-prologue #ac-goal{top:65px;font-size:13px}#ac-prologue .ac-card{max-height:calc(100dvh - 115px);padding:18px}#ac-prologue h1{font-size:26px}#ac-prologue .ac-inspect{inset:100px 0 90px}#ac-prologue .ac-answer .ac-spirit{height:55px}#ac-prologue .ac-dialog-wrap>.ac-spirit{height:100px}#ac-prologue #ac-dialog{min-height:125px}}
@media(prefers-reduced-motion:reduce){#ac-prologue .ac-emphasis,#ac-prologue .ac-shiver{animation:none}}

/* 构图调整：把舞台交给场景与文物；只改变布局，不改变手势坐标和判定。 */
#ac-prologue header{left:6%;right:6%;top:max(28px,env(safe-area-inset-top));color:#d2c5a5}
#ac-prologue .ac-shade{background:linear-gradient(180deg,#050b0bc9 0%,#050b0b08 24%,#050b0b12 46%,#050b0bd9 80%,#050b0bf5 100%)}
#ac-prologue .ac-intro{top:auto;bottom:max(100px,13dvh);left:8%;transform:none;width:min(430px,84vw);max-height:calc(100dvh - 170px);padding:0;background:none;border:0;box-shadow:none;overflow:auto}
#ac-prologue .ac-intro h1{font-size:clamp(32px,5.5vw,47px);line-height:1.5;letter-spacing:5px;margin:16px 0 20px;text-shadow:0 3px 24px #000}
#ac-prologue .ac-intro p:not(.ac-kicker){font-size:14px;line-height:1.9;color:#c5c6b6;margin-bottom:24px}
#ac-prologue .ac-intro>button{width:min(290px,100%);text-align:left;padding:12px 20px;border-color:#b9a77799;background:#354238d9}
#ac-prologue .ac-intro>.ac-secondary{font-size:12px;background:#101c1780;border-color:#8b977b44;color:#b5beac}
#ac-prologue .ac-intro small{margin-top:18px;letter-spacing:2px}
#ac-prologue .ac-register{left:8%;top:auto;bottom:100px;transform:none;width:min(370px,84vw);background:#101c18ed;border-color:#8d98725c}
#ac-prologue #ac-goal{top:115px;font-size:15px;font-weight:400;letter-spacing:3px;color:#d9d3bd}
#ac-prologue .ac-dialog-wrap{left:7%;right:7%;bottom:max(76px,calc(env(safe-area-inset-bottom) + 54px));max-width:760px}
#ac-prologue #ac-dialog{min-height:142px;padding:20px 26px;background:linear-gradient(110deg,#101e19f5,#101d19e8);border:1px solid #a4976c44;border-left:2px solid #b9a36b;box-shadow:0 12px 40px #0003}
#ac-prologue #ac-text{font-size:16px;line-height:1.9;letter-spacing:.5px}
#ac-prologue #ac-dialog small{color:#819184;letter-spacing:1px}
#ac-prologue[data-view=coin] .ac-shade{background:radial-gradient(ellipse at 50% 45%,#1d3028ce 0%,#0a1713ed 52%,#050e0afa 100%);backdrop-filter:blur(16px) saturate(.45);-webkit-backdrop-filter:blur(16px) saturate(.45)}
#ac-prologue[data-view=coin] #ac-goal{top:125px;font-family:"Songti SC",serif;font-size:17px;letter-spacing:3px}
#ac-prologue .ac-inspect{inset:155px 0 125px;display:block}
#ac-prologue .ac-inspect:before{content:"";position:absolute;left:50%;top:43%;translate:-50% -50%;width:min(66vw,370px,43dvh);aspect-ratio:1;border:1px solid #b7a6771a;border-radius:50%;box-shadow:0 0 100px #8c9f5b0a;pointer-events:none}
#ac-prologue #ac-coin{position:absolute;left:50%;top:43%;transform:translate(-50%,-50%);width:min(116vw,660px,68dvh);height:auto;flex:none;max-width:none;filter:drop-shadow(0 18px 38px #0009)}
#ac-prologue #ac-coin-status{position:absolute;bottom:72px;left:0;width:100%;text-align:center;font-size:12px;letter-spacing:2px;color:#a9b69c;margin:0}
#ac-prologue .ac-tools{position:absolute;bottom:28px;left:50%;transform:translateX(-50%);gap:14px;margin:0;white-space:nowrap}
#ac-prologue .ac-tools button{background:#1b2b224d;border-color:#8c9d6d44;border-radius:24px;padding:5px 15px}
#ac-prologue #ac-help{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);border:0;background:none;color:#a9b49d;font-size:11px;letter-spacing:2px;text-decoration:underline;text-underline-offset:5px}
#ac-prologue #ac-hint{bottom:max(65px,calc(env(safe-area-inset-bottom) + 45px));max-width:580px;margin:auto;font-size:12px;line-height:1.7;color:#b3c1a5}
#ac-prologue footer{font-size:9px;letter-spacing:1px;color:#718273}
#ac-prologue.ac-speaking .ac-dialog-wrap>.ac-spirit{position:absolute;left:50%;bottom:calc(100% + 30px);transform:translateX(-50%);margin:0;width:230px;height:230px;filter:drop-shadow(0 0 46px #adc77733)}
#ac-prologue .ac-answer{background:#101e19f2;border-color:#a4976c44;box-shadow:0 20px 70px #0005}
@media(min-width:1000px){#ac-prologue .ac-intro{left:10%;bottom:15dvh}#ac-prologue .ac-register{left:10%;bottom:14dvh}#ac-prologue header{left:5%;right:5%}#ac-prologue .ac-inspect{inset:130px 0 115px}}
@media(max-height:650px){#ac-prologue header{top:14px}#ac-prologue #ac-goal,#ac-prologue[data-view=coin] #ac-goal{top:78px;font-size:14px}#ac-prologue .ac-intro{bottom:65px;max-height:calc(100dvh - 135px)}#ac-prologue .ac-intro h1{font-size:28px;margin:8px 0}#ac-prologue .ac-intro p:not(.ac-kicker){margin-bottom:12px}#ac-prologue .ac-register{bottom:65px}#ac-prologue .ac-inspect{inset:105px 0 70px}#ac-prologue #ac-coin{top:35%;width:min(110vw,44dvh)}#ac-prologue .ac-inspect:before{top:35%;width:27dvh}#ac-prologue .ac-dialog-wrap{bottom:58px}#ac-prologue #ac-dialog{min-height:118px;padding:12px 20px}#ac-prologue.ac-speaking .ac-dialog-wrap>.ac-spirit{width:140px;height:140px;bottom:calc(100% + 12px)}#ac-prologue #ac-hint{bottom:44px}}
`;
