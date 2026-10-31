/**
 * 大堂氛围层（对照 art_ref/style/风格定稿.png）
 * - 后处理泛光 + 线性雾
 * - 赭石壁画墙（resources/textures/mural_far、mural_right，GPT 生成；缺失时用程序画的占位）
 * - 应急灯光晕与地面倒影、射灯光柱、浮尘、贴地墨雾
 * - 两侧远柜亮起来并摆背景文物、长桌上发光的铜钱（占位，等大元通宝 3D）
 * 贴图全部运行时用 canvas 画：浏览器可用；微信小游戏要换成 wx.createCanvas 或正式贴图
 * 坐标：Cocos Y 向上，等于 Blender 的 (x, z, -y)
 * @author xiaming
 */
import {
    _decorator, Component, Node, Camera, Color, director, Material, MeshRenderer, Texture2D, ImageAsset,
    utils, primitives, Vec3, Vec4, Quat, SphereLight, resources, instantiate, Prefab, Mesh,
} from 'cc';
const { ccclass } = _decorator;

/** 可复现的伪随机，截图每次一样 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, h = size): Texture2D {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = h;
    // Cocos 里 canvas 贴图的 V 方向和画布相反：先上下翻转再画，保证"画布上方 = 贴图上方"
    const g = c.getContext('2d')!;
    g.translate(0, h);
    g.scale(1, -1);
    draw(g, size, h);
    const tex = new Texture2D();
    tex.image = new ImageAsset(c);
    return tex;
}

/** 柔边圆点：光晕、浮尘 */
function dotTex(): Texture2D {
    return canvasTex(64, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.25, 'rgba(255,255,255,0.45)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, w, w);
    });
}

/** 云团：墨雾 */
function cloudTex(): Texture2D {
    const rand = rng(7);
    return canvasTex(256, (g, w) => {
        for (let i = 0; i < 40; i++) {
            const x = w / 2 + (rand() - 0.5) * w * 0.55;
            const y = w / 2 + (rand() - 0.5) * w * 0.3;
            const r = w * (0.08 + rand() * 0.2);
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(255,255,255,${0.10 + rand() * 0.12})`);
            gr.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = gr;
            g.fillRect(0, 0, w, w);
        }
    });
}

/** 竖直光柱：上亮下暗、两边虚 */
function beamTex(): Texture2D {
    return canvasTex(64, (g, w, h) => {
        const v = g.createLinearGradient(0, 0, 0, h);
        v.addColorStop(0, 'rgba(255,255,255,0.9)');
        v.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = v;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'destination-in';
        const s = g.createLinearGradient(0, 0, w, 0);
        s.addColorStop(0, 'rgba(0,0,0,0)');
        s.addColorStop(0.5, 'rgba(0,0,0,1)');
        s.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = s;
        g.fillRect(0, 0, w, h);
    }, 256);
}

/** 壁画占位：赭石底 + 上下纹带 + 剪影式人物/神兽块面（GPT 贴图到了就替换） */
function muralTex(): Texture2D {
    const rand = rng(11);
    return canvasTex(1024, (g, w, h) => {
        g.fillStyle = '#7a3f22';
        g.fillRect(0, 0, w, h);
        // 斑驳
        for (let i = 0; i < 260; i++) {
            const x = rand() * w, y = rand() * h, r = 10 + rand() * 60;
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            const dark = rand() < 0.5;
            gr.addColorStop(0, dark ? 'rgba(40,18,8,0.18)' : 'rgba(170,110,60,0.14)');
            gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = gr;
            g.fillRect(0, 0, w, h);
        }
        // 上下纹带：回纹
        g.strokeStyle = 'rgba(200,160,95,0.75)';
        g.lineWidth = 4;
        for (const y0 of [h * 0.06, h * 0.86]) {
            g.strokeRect(0, y0, w, h * 0.08);
            for (let x = 8; x < w; x += 48) {
                g.beginPath();
                g.moveTo(x, y0 + h * 0.065);
                g.lineTo(x, y0 + h * 0.015);
                g.lineTo(x + 30, y0 + h * 0.015);
                g.lineTo(x + 30, y0 + h * 0.05);
                g.lineTo(x + 14, y0 + h * 0.05);
                g.stroke();
            }
        }
        // 人物剪影：一排立人
        g.fillStyle = 'rgba(205,165,100,0.55)';
        for (let i = 0; i < 6; i++) {
            const cx = w * (0.1 + i * 0.16), base = h * 0.82, hh = h * (0.34 + rand() * 0.06);
            g.beginPath();
            g.moveTo(cx - 34, base);
            g.lineTo(cx - 20, base - hh * 0.75);
            g.lineTo(cx + 20, base - hh * 0.75);
            g.lineTo(cx + 34, base);
            g.fill();
            g.beginPath();
            g.arc(cx, base - hh * 0.84, 16, 0, Math.PI * 2);
            g.fill();
        }
        // 神兽剪影：上层
        g.fillStyle = 'rgba(35,70,60,0.55)';
        for (let i = 0; i < 3; i++) {
            const cx = w * (0.18 + i * 0.32), cy = h * 0.3;
            g.beginPath();
            g.ellipse(cx, cy, 70, 26, 0, 0, Math.PI * 2);
            g.fill();
            g.fillRect(cx - 55, cy + 10, 10, 50);
            g.fillRect(cx + 45, cy + 10, 10, 50);
            g.beginPath();
            g.moveTo(cx + 60, cy - 10);
            g.lineTo(cx + 95, cy - 45);
            g.lineTo(cx + 100, cy - 20);
            g.fill();
        }
    });
}

interface Drift {
    node: Node;
    vel: Vec3;
    spin: number;
    base: Vec3;
    phase: number;
}

@ccclass('Atmosphere')
export class Atmosphere extends Component {
    private camera: Camera | null = null;
    // 字段初始化里不调引擎 API：@ccclass 注册时会先实例化一次取默认值（编辑器进程里也会跑），网格在 init 里建
    private quad: Mesh | null = null;
    private mists: Drift[] = [];
    private motes: Drift[] = [];
    private billboards: Node[] = [];
    private beams: Node[] = [];
    private t = 0;

    /** 由 Boot 在场景加载后调用；k 是 URL 调参函数 */
    init(lobby: Node, camera: Camera, k: (key: string) => number) {
        this.camera = camera;
        this.quad = utils.MeshUtils.createMesh(primitives.quad());
        this.setupPost(camera, k('bloom'));
        this.setupFog(k('fog'));
        this.tuneMaterials(lobby);
        this.setupMurals();
        this.setupGlows(lobby);
        this.setupBeam();
        this.setupMist(k('mist'));
        this.setupMotes();
        this.setupSideCases();
        this.setupCoin();
    }

    // ---------- 材质工厂 ----------

    /** 无光照材质：technique 1 = 半透明，2 = 叠加 */
    private unlit(tex: Texture2D, color: Color, additive: boolean): Material {
        const m = new Material();
        m.initialize({ effectName: 'builtin-unlit', technique: additive ? 2 : 1, defines: { USE_TEXTURE: true } });
        m.setProperty('mainTexture', tex);
        m.setProperty('mainColor', color);
        return m;
    }

    private card(name: string, mat: Material, parent: Node = director.getScene()!): Node {
        const n = new Node(name);
        parent.addChild(n);
        const mr = n.addComponent(MeshRenderer);
        mr.mesh = this.quad;
        mr.setSharedMaterial(mat, 0);
        mr.shadowCastingMode = 0;
        return n;
    }

    // ---------- 各层 ----------

    /**
     * 泛光：用相机上的 BuiltinPipelineSettings（内置脚本，按类名取）
     * 3.8.8 的 cc.PostProcess/cc.Bloom 是隐藏模块，构建时会被剔除，别用
     */
    private setupPost(camera: Camera, strength: number) {
        const s = camera.node.getComponent('BuiltinPipelineSettings') as any;
        if (!s) return;
        s.bloomEnable = strength > 0;
        s.bloomThreshold = 0.8;
        s.bloomIntensity = 0.9 * strength;
    }

    private setupFog(k: number) {
        const fog = director.getScene()!.globals.fog;
        fog.enabled = k > 0;
        fog.type = 0; // LINEAR
        fog.fogColor = new Color(8, 11, 13, 255);
        fog.fogStart = 3;
        fog.fogEnd = 3 + 16 / Math.max(k, 0.01);
    }

    /** 地面抛光、应急灯自发光加强（glTF 的 emissive_strength 没导进来） */
    private tuneMaterials(root: Node) {
        for (const mr of root.getComponentsInChildren(MeshRenderer)) {
            for (const m of mr.sharedMaterials) {
                if (!m) continue;
                if (m.name.includes('地_深色石材')) {
                    m.setProperty('roughness', 0.18);
                    m.setProperty('metallic', 0.1);
                } else if (m.name.includes('应急灯_绿')) {
                    m.setProperty('emissiveScale', new Vec3(6, 6, 6));
                } else if (m.name.includes('柜顶灯箱')) {
                    m.setProperty('emissiveScale', new Vec3(1.5, 1.5, 1.5));
                } else if (m.name.includes('墙_暗橄榄灰')) {
                    m.setProperty('roughness', 0.9);
                }
            }
        }
    }

    /**
     * 远墙门右侧、右墙各一幅壁画（GPT 生成，art_ref/壁画/）；贴图缺失时用程序画的占位
     * 用标准材质让灯能照到，同一张图再当弱自发光，模拟洗墙灯
     */
    private setupMurals() {
        // flip：card 网格的 V 和图片相反；程序占位图画的时候已翻过，真图片要在材质里翻
        const make = (tex: Texture2D, flip: boolean) => {
            const m = new Material();
            m.initialize({ effectName: 'builtin-standard', defines: { USE_ALBEDO_MAP: true, USE_EMISSIVE_MAP: true } });
            m.setProperty('mainTexture', tex);
            m.setProperty('emissiveMap', tex);
            m.setProperty('emissiveScale', new Vec3(0.14, 0.14, 0.14));
            m.setProperty('roughness', 0.85);
            m.setProperty('metallic', 0);
            if (flip) m.setProperty('tilingOffset', new Vec4(1, -1, 0, 1));
            return m;
        };
        const load = (path: string, place: (m: Material) => void) =>
            resources.load(path, Texture2D, (err, tex) => place(err ? make(muralTex(), false) : make(tex, true)));
        // 远墙：门在 x -4.4 ~ -2.0、应急灯在 x -1.16，壁画放 x -0.8 ~ 5.6，高 0.5 ~ 3.6；墙厚 0.2，内表面在 ±5.9
        load('textures/mural_far/texture', (m) => {
            const far = this.card('壁画_远墙', m);
            far.setPosition(2.4, 2.05, -5.88);
            far.setScale(6.4, 3.2, 1);
        });
        // 右墙：面朝 -X
        load('textures/mural_right/texture', (m) => {
            const right = this.card('壁画_右墙', m);
            right.setPosition(5.88, 2.05, -1.5);
            right.setRotationFromEuler(0, -90, 0);
            right.setScale(6.4, 3.2, 1);
        });
    }

    /** 应急灯：灯牌光晕 + 地面竖条倒影（风格定稿里最显眼的绿光） */
    private setupGlows(root: Node) {
        const dot = dotTex();
        const halo = this.unlit(dot, new Color(60, 255, 120, 150), true);
        const streak = this.unlit(beamTex(), new Color(40, 220, 100, 70), true);
        // 灯牌网格的原点不在灯上（Blender 里应用过变换），位置取同号的灯光空节点 应急光_N
        for (const lamp of root.children) {
            if (!lamp.name.startsWith('应急光_')) continue;
            const p = lamp.worldPosition;
            const h = this.card('光晕_' + lamp.name, halo);
            h.setWorldPosition(p);
            h.setScale(0.7, 0.7, 1);
            this.billboards.push(h);
            // 倒影：贴地，从墙根朝镜头方向拉长；卡片 +Y 端（亮端）对着灯
            const cam = this.camera!.node.worldPosition;
            const d = new Vec3(p.x - cam.x, 0, p.z - cam.z).normalize();
            const yaw = Math.atan2(-d.x, -d.z);
            const q = new Quat();
            Quat.fromAxisAngle(q, Vec3.UNIT_Y, yaw);
            const tilt = new Quat();
            Quat.fromAxisAngle(tilt, Vec3.UNIT_X, -Math.PI / 2);
            Quat.multiply(q, q, tilt);
            const s = this.card('倒影_' + lamp.name, streak);
            s.setWorldPosition(p.x - d.x * 1.2, 0.006, p.z - d.z * 1.2);
            s.setWorldRotation(q);
            s.setScale(0.4, 2.4, 1);
        }
    }

    /** 展柜射灯光柱：一张叠加卡片，update 里绕竖轴转向镜头 */
    private setupBeam() {
        const m = this.unlit(beamTex(), new Color(255, 205, 140, 38), true);
        const b = this.card('射灯光柱', m);
        b.setPosition(1.7, 1.62, -1);
        b.setScale(0.75, 1.25, 1);
        this.beams.push(b);
    }

    /** 贴地墨雾：水平云团卡片缓慢漂移、旋转 */
    private setupMist(k: number) {
        if (k <= 0) return;
        const m = this.unlit(cloudTex(), new Color(95, 108, 118, Math.min(255, Math.round(26 * k))), false);
        const rand = rng(3);
        for (let i = 0; i < 34; i++) {
            const n = this.card('墨雾', m);
            const base = new Vec3(-5 + rand() * 10, 0.04 + rand() * 0.3, -5 + rand() * 9);
            n.setPosition(base);
            const s = 2 + rand() * 3;
            n.setScale(s, s * 0.7, 1);
            n.setRotationFromEuler(-90, rand() * 360, 0);
            this.mists.push({ node: n, base, vel: new Vec3(0.05 + rand() * 0.08, 0, (rand() - 0.5) * 0.04), spin: (rand() - 0.5) * 6, phase: rand() * 100 });
        }
    }

    /** 浮尘：展柜光柱里多一些，房间里零星几颗 */
    private setupMotes() {
        const m = this.unlit(dotTex(), new Color(255, 225, 180, 200), true);
        const rand = rng(5);
        for (let i = 0; i < 70; i++) {
            const inBeam = i < 40;
            const base = inBeam
                ? new Vec3(1.7 + (rand() - 0.5) * 0.6, 1.15 + rand() * 1.0, -1 + (rand() - 0.5) * 0.6)
                : new Vec3(-4 + rand() * 8, 0.5 + rand() * 2.5, -4 + rand() * 7);
            const n = this.card('浮尘', m);
            const s = inBeam ? 0.012 + rand() * 0.012 : 0.02 + rand() * 0.02;
            n.setScale(s, s, 1);
            n.setPosition(base);
            this.motes.push({ node: n, base, vel: new Vec3((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.03, (rand() - 0.5) * 0.04), spin: 0, phase: rand() * 100 });
            this.billboards.push(n);
        }
    }

    /** 左墙两个远柜：正面加亮的柜窗 + 背景文物（先用伯矩鬲占位，Tripo 背景文物到了再换） */
    private setupSideCases() {
        const glowMat = new Material();
        glowMat.initialize({ effectName: 'builtin-unlit', technique: 0 });
        glowMat.setProperty('mainColor', new Color(118, 108, 92, 255));
        for (const z of [1.0, -1.5]) {
            const win = this.card('远柜柜窗', glowMat);
            win.setPosition(-5.29, 1.25, z);
            win.setRotationFromEuler(0, 90, 0);
            win.setScale(1.5, 0.9, 1);
            const l = new Node('远柜灯');
            director.getScene()!.addChild(l);
            l.setPosition(-4.9, 1.6, z);
            const sl = l.addComponent(SphereLight);
            sl.color = new Color(255, 215, 160, 255);
            sl.luminance = 18;
            sl.range = 1.6;
            // 远柜是实心方块：柜窗前加一块搁板放文物
            const shelf = new Node('远柜搁板');
            director.getScene()!.addChild(shelf);
            shelf.setPosition(-5.1, 0.78, z);
            const smr = shelf.addComponent(MeshRenderer);
            smr.mesh = utils.MeshUtils.createMesh(primitives.box({ width: 0.4, height: 0.04, length: 1.4 }));
            smr.setSharedMaterial(this.shelfMat(), 0);
        }
        resources.load('models/bojuli/bojuli', Prefab, (err, prefab) => {
            if (err) return;
            for (const [z, ry] of [[1.0, 90], [-1.5, 70]] as const) {
                const n = instantiate(prefab);
                director.getScene()!.addChild(n);
                n.setPosition(-5.1, 0.8, z);
                n.setRotationFromEuler(0, ry, 0);
                n.setScale(0.9, 0.9, 0.9);
            }
        });
    }

    private _shelf: Material | null = null;
    private shelfMat(): Material {
        if (!this._shelf) {
            this._shelf = new Material();
            this._shelf.initialize({ effectName: 'builtin-standard' });
            this._shelf.setProperty('mainColor', new Color(170, 160, 145, 255));
            this._shelf.setProperty('roughness', 0.6);
        }
        return this._shelf;
    }

    /** 长桌上的铜钱：金色圆片 + 暖光晕 + 一盏小点光（P1 擦钱币的视觉焦点） */
    private setupCoin() {
        const coin = new Node('铜钱_占位');
        director.getScene()!.addChild(coin);
        coin.setPosition(-1.05, 0.79, 2.25);
        const mr = coin.addComponent(MeshRenderer);
        mr.mesh = utils.MeshUtils.createMesh(primitives.cylinder(0.04, 0.04, 0.006, { radialSegments: 32 }));
        const m = new Material();
        m.initialize({ effectName: 'builtin-standard' });
        m.setProperty('mainColor', new Color(150, 120, 60, 255));
        m.setProperty('metallic', 0.9);
        m.setProperty('roughness', 0.35);
        m.setProperty('emissive', new Color(255, 190, 90, 255));
        m.setProperty('emissiveScale', new Vec3(0.2, 0.2, 0.2));
        mr.setSharedMaterial(m, 0);
        const halo = this.card('铜钱光晕', this.unlit(dotTex(), new Color(255, 200, 110, 40), true));
        halo.setPosition(-1.05, 0.8, 2.25);
        halo.setRotationFromEuler(-90, 0, 0);
        halo.setScale(0.45, 0.45, 1);
        const l = new Node('铜钱微光');
        director.getScene()!.addChild(l);
        l.setPosition(-1.05, 0.95, 2.25);
        const sl = l.addComponent(SphereLight);
        sl.color = new Color(255, 200, 120, 255);
        sl.luminance = 4;
        sl.range = 0.7;
        this.coinHalo = halo;
    }

    private coinHalo: Node | null = null;

    update(dt: number) {
        this.t += dt;
        const camRot = this.camera?.node.worldRotation;
        for (const d of this.mists) {
            const p = d.node.position;
            let x = p.x + d.vel.x * dt;
            if (x > 6) x -= 12;
            d.node.setPosition(x, d.base.y, p.z + d.vel.z * dt);
            d.node.setRotationFromEuler(-90, d.phase * 3.6 + this.t * d.spin, 0);
        }
        for (const d of this.motes) {
            const s = d.phase + this.t;
            d.node.setPosition(
                d.base.x + Math.sin(s * 0.31) * 0.08 + d.vel.x * Math.sin(s * 0.11) * 3,
                d.base.y + Math.sin(s * 0.23) * 0.06,
                d.base.z + Math.cos(s * 0.27) * 0.08,
            );
        }
        if (camRot) for (const b of this.billboards) b.setWorldRotation(camRot);
        // 光柱绕竖轴朝向镜头
        if (this.camera) {
            const c = this.camera.node.worldPosition;
            const yaw = Math.atan2(c.x - 1.7, c.z + 1) * 180 / Math.PI;
            this.beams.forEach((b) => b.setRotationFromEuler(0, yaw, 0));
        }
        // 铜钱呼吸光
        if (this.coinHalo) {
            const s = 0.28 + Math.sin(this.t * 1.6) * 0.03;
            this.coinHalo.setScale(s, s, 1);
        }
    }
}
