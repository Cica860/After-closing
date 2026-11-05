/**
 * 启动脚本：场景全部由代码搭建（不在编辑器里摆节点）
 * - 加载 Blender 导出的 sc1_lobby.glb（预制体）
 * - 按 GLB 里的 cam_main / cam_close 设固定机位
 * - glTF 灯光 Cocos 不导入，这里按同名空节点补灯
 * - 氛围层见 Atmosphere.ts；镜头轻微呼吸
 * - URL 参数 ?cam=main|close 切机位；?sph=&spot=&amb=&dir= 调灯光倍率；?bloom=&fog=&mist= 调氛围（0 关闭）；?still=1 关镜头呼吸（截图对比用）
 * @author xiaming
 */
import { _decorator, Component, Node, Prefab, instantiate, resources, director, Camera, Color, SphereLight, SpotLight, DirectionalLight, Vec3, Quat, sys, MeshRenderer, Material, profiler } from 'cc';
import { Atmosphere } from './Atmosphere';
import { Prologue } from './Prologue';
const { ccclass } = _decorator;

/** glTF 里相机的竖直视场角（弧度），来自 sc1_lobby.glb 的 cameras */
const CAM_YFOV: Record<string, number> = {
    cam_main: 1.2870022,
    cam_close: 0.9500216,
};

/** 运行时机位：主视角构图覆盖与额外特写；位置、注视点、竖直视场角（度）。 */
const CAM_PRESET: Record<string, { pos: Vec3; look: Vec3; fov: number }> = {
    cam_main: { pos: new Vec3(-0.6, 1.65, 4.8), look: new Vec3(0, 0.05, -1.8), fov: 64 }, // 收少量天花板，门和展柜成为画面主体
    cam_coin: { pos: new Vec3(-1.05, 1.25, 2.62), look: new Vec3(-1.05, 0.79, 2.22), fov: 40 },  // P3 擦钱币：长桌桌面
    cam_plate: { pos: new Vec3(1.55, 1.28, 0.6), look: new Vec3(1.55, 1.05, -0.05), fov: 42 },   // P5/P9 说明牌
    cam_door: { pos: new Vec3(-3.0, 1.6, -2.4), look: new Vec3(-3.2, 1.45, -5.9), fov: 55 },      // P2 玻璃门
};

@ccclass('Boot')
export class Boot extends Component {
    private prologue: Prologue | null = null;

    onDestroy() { this.prologue?.destroy(); }
    private camera: Camera | null = null;
    private lobby: Node | null = null;
    private camBasePos = new Vec3();
    private camBaseRot = new Quat();
    private t = 0;

    /** 镜头呼吸：幅度很小，只为画面不像一张死图 */
    update(dt: number) {
        if (!this.lobby || !this.camera || this.param('still')) return;
        this.t += dt;
        const q = new Quat();
        Quat.fromEuler(q, Math.sin(this.t * 0.23) * 0.25, Math.sin(this.t * 0.31) * 0.35, 0);
        Quat.multiply(q, this.camBaseRot, q);
        this.camera.node.setWorldRotation(q);
        this.camera.node.setWorldPosition(this.camBasePos.x, this.camBasePos.y + Math.sin(this.t * 0.5) * 0.006, this.camBasePos.z);
    }

    start() {
        // 调试包默认带帧率面板，截图和出底稿时碍事：?stats=1 才显示
        if (this.param('stats') !== '1') profiler.hideStats();
        this.setupCamera();
        this.setupAmbient();
        resources.load('models/sc1_lobby/sc1_lobby', Prefab, (err, prefab) => {
            if (err) {
                console.error('[Boot] 加载 sc1_lobby 失败', err);
                return;
            }
            this.lobby = instantiate(prefab);
            director.getScene()!.addChild(this.lobby);
            this.setupLights(this.lobby);
            this.fixGlass(this.lobby);
            this.useBaked(this.lobby);
            this.useCam(this.camName());
            this.node.addComponent(Atmosphere).init(this.lobby, this.camera!, (key) => this.k(key));
            console.log('[Boot] ready');
            (window as any).__acReady = true;
            // 带 cam 参数保留原来的纯场景截图模式；默认进入 H5 序章试玩。
            if (sys.isBrowser && !this.param('cam') && this.param('play') !== '0') {
                this.prologue = new Prologue(this.camera!, name => this.useCam(name));
            }
        });
    }

    /** 从 URL 读机位名，默认 cam_main */
    private camName(): string {
        const q = this.param('cam');
        return q ? `cam_${q}` : 'cam_main';
    }

    private param(key: string): string | null {
        if (!sys.isBrowser) return null;
        return new URLSearchParams(window.location.search).get(key);
    }

    /** 灯光倍率，默认 1 */
    private k(key: string): number {
        const v = parseFloat(this.param(key) ?? '');
        return isNaN(v) ? 1 : v;
    }

    /** 相机节点写在 main.scene 里（挂着 BuiltinPipelineSettings：泛光、色调映射、FXAA） */
    private setupCamera() {
        const cam = director.getScene()!.getChildByName('MainCamera')!.getComponent(Camera)!;
        cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        cam.clearColor = new Color(6, 8, 10, 255);
        cam.near = 0.1;
        cam.far = 100;
        cam.fovAxis = Camera.FOVAxis.VERTICAL;
        this.camera = cam;
    }

    /** 夜间闭馆：环境光压得很低 */
    private setupAmbient() {
        const g = director.getScene()!.globals;
        g.ambient.skyColor = new Color(40, 48, 56, 255);
        g.ambient.groundAlbedo = new Color(12, 12, 12, 255);
        g.ambient.skyIllum = 4000 * this.k('amb');
        g.skybox.enabled = false;
    }

    /** 把相机挪到 GLB 里同名节点的世界位姿 */
    private useCam(name: string) {
        const preset = CAM_PRESET[name];
        if (preset && this.camera) {
            const n = this.camera.node;
            n.setWorldPosition(preset.pos);
            n.lookAt(preset.look);
            this.camera.fov = preset.fov;
            this.camBasePos.set(n.worldPosition);
            this.camBaseRot.set(n.worldRotation);
            return;
        }
        const ref = this.lobby?.getChildByName(name);
        if (!ref || !this.camera) {
            console.warn('[Boot] 找不到机位', name);
            return;
        }
        const pos = new Vec3();
        const rot = new Quat();
        ref.getWorldPosition(pos);
        ref.getWorldRotation(rot);
        this.camera.node.setWorldPosition(pos);
        this.camera.node.setWorldRotation(rot);
        this.camBasePos.set(pos);
        this.camBaseRot.set(rot);
        this.camera.fov = (CAM_YFOV[name] ?? 1.0) * 180 / Math.PI;
    }

    /**
     * Blender 烘焙过的物体（材质名 baked_*）：光照已经画进贴图，换成无光照材质直接显示，
     * 否则会被实时灯再照一遍。堇鼎、玻璃等没烘焙的继续用实时光照
     */
    private useBaked(root: Node) {
        let n = 0;
        for (const mr of root.getComponentsInChildren(MeshRenderer)) {
            mr.sharedMaterials.forEach((m, i) => {
                if (!m || !m.name.startsWith('baked_')) return;
                const tex = m.getProperty('mainTexture');
                if (!tex) return;
                const u = new Material();
                u.initialize({ effectName: 'builtin-unlit', technique: 0, defines: { USE_TEXTURE: true } });
                u.setProperty('mainTexture', tex);
                mr.setSharedMaterial(u, i);
                n++;
            });
        }
        console.log('[Boot] 烘焙材质', n);
    }

    /** glTF 的透明材质导进来是不透明的：玻璃、镜片换成半透明材质 */
    private fixGlass(root: Node) {
        const glass = new Material();
        glass.initialize({ effectName: 'builtin-standard', technique: 1 });
        glass.setProperty('mainColor', new Color(200, 225, 235, 28));
        glass.setProperty('roughness', 0.05);
        glass.setProperty('metallic', 0.0);
        let n = 0;
        for (const mr of root.getComponentsInChildren(MeshRenderer)) {
            mr.sharedMaterials.forEach((m, i) => {
                if (m && (m.name.includes('玻璃') || m.name.includes('镜片'))) {
                    mr.setSharedMaterial(glass, i);
                    n++;
                }
            });
        }
        console.log('[Boot] 玻璃材质替换', n);
    }

    /** glTF 灯光扩展 Cocos 不支持，按节点名补上 */
    private setupLights(root: Node) {
        for (const child of root.children) {
            const n = child.name;
            if (n.startsWith('应急光_')) {
                const l = child.addComponent(SphereLight);
                l.color = new Color(38, 255, 90, 255);
                l.luminance = 30 * this.k('sph');
                l.size = 0.05;
                l.range = 3.5;
            } else if (n.startsWith('柜内射灯')) {
                const l = child.addComponent(SpotLight);
                l.color = new Color(255, 199, 128, 255);
                l.luminance = 220 * this.k('spot');
                l.size = 0.05;
                l.range = 3;
                l.spotAngle = 45;
            } else if (n === '桌面反光') {
                // 展柜方向打到长桌上的一点暖光
                const l = child.addComponent(SphereLight);
                l.color = new Color(255, 205, 140, 255);
                l.luminance = 15 * this.k('spot');
                l.range = 2.5;
            } else if (n === '柜内补光') {
                const l = child.addComponent(SphereLight);
                l.color = new Color(255, 220, 180, 255);
                l.luminance = 25 * this.k('spot');
                l.range = 2;
            }
        }
        // 夜间余光：门外冷色微光，用一盏很弱的平行光代替 Blender 的面光
        const moon = new Node('夜间余光_dir');
        root.addChild(moon);
        moon.setRotationFromEuler(-35, 150, 0);
        const d = moon.addComponent(DirectionalLight);
        d.color = new Color(120, 150, 190, 255);
        d.illuminance = 0.45 * this.k('dir');
    }
}
