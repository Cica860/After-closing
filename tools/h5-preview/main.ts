/** 预览宿主：显示仓库大堂 GLB，交互逻辑与 Cocos 共用。@author xiaming */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Prologue } from '../../game/assets/scripts/Prologue';
import { dressHall, museumSurface } from './HallAtmosphere';
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const status = document.querySelector('#load-status')!;
try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .95;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x080e0c);
    const camera = new THREE.PerspectiveCamera(74, 1, .1, 100);
    const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
    resize(); window.addEventListener('resize', resize);
    new GLTFLoader().load('./assets/sc1_lobby.glb', gltf => {
        scene.add(gltf.scene);
        gltf.scene.traverse((n: any) => {
            if (n.isLight) n.intensity *= .008;
            if (!n.isMesh) return;
            const fix = (m: any) => {
                if (m.name.startsWith('baked_')) {
                    const color = m.color.clone();
                    if (m.name.indexOf('顶') >= 0) color.multiplyScalar(.48);
                    if (m.name.indexOf('说明牌') >= 0) color.multiply(new THREE.Color(0xb6a88a));
                    const surface = new THREE.MeshBasicMaterial({ map: m.map, color, side: m.side });
                    if (m.name.indexOf('墙') >= 0) { surface.color.multiply(new THREE.Color(0xb4b09d)); return museumSurface(surface, .12); }
                    if (m.name.indexOf('地面') >= 0) { surface.color.multiply(new THREE.Color(0xa8aaa0)); return museumSurface(surface, .10); }
                    return surface;
                }
                if (m.name.startsWith('tripo_mat')) { m.color.set(0x71816b); m.metalness = .42; m.roughness = .78; }
                if (m.name === '灯带') { m.color.set(0xb9a884); m.emissive.set(0xd5bb81); m.emissiveIntensity = .45; }
                if (m.name === '柜顶灯箱') { m.color.set(0x8e896e); m.emissiveIntensity = .12; }
                if (m.name.indexOf('玻璃') >= 0 || m.name.indexOf('镜片') >= 0) { m.transparent = true; m.opacity = .035; m.depthWrite = false; m.roughness = .08; }
                return m;
            };
            n.material = Array.isArray(n.material) ? n.material.map(fix) : fix(n.material);
        });
        scene.add(new THREE.HemisphereLight(0x798a9a, 0x161c13, .32));
        const lamp = new THREE.PointLight(0xffd19b, 7, 5); lamp.position.set(1.5, 2, -.3); scene.add(lamp);
        const animateHall = dressHall(scene);
        const useCam = (name: string) => {
            const custom: Record<string, number[]> = { cam_main: [-.6, 1.65, 4.8, 0, .05, -1.8, 64], cam_door: [-3, 1.6, -2.4, -3.2, 1.45, -5.9, 55], cam_coin: [-1.05, 1.25, 2.62, -1.05, .79, 2.22, 40] };
            const p = custom[name];
            if (p) { camera.position.set(p[0], p[1], p[2]); camera.lookAt(p[3], p[4], p[5]); camera.fov = p[6]; }
            else { const source = gltf.scene.getObjectByName(name) as THREE.PerspectiveCamera; if (source) { source.getWorldPosition(camera.position); source.getWorldQuaternion(camera.quaternion); camera.fov = source.fov || 74; } }
            camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        };
        const adapter: any = { worldToScreen(p: any, out: any) { const v = new THREE.Vector3(p.x, p.y, p.z).project(camera); out.x = (v.x + 1) * canvas.width / 2; out.y = (v.y + 1) * canvas.height / 2; } };
        const play = new Prologue(adapter, useCam);
        window.addEventListener('pagehide', () => play.destroy(), { once: true });
        document.querySelector('#loading')?.remove();
        renderer.setAnimationLoop(time => { animateHall(time); renderer.render(scene, camera); });
    }, event => { status.textContent = event.total ? `展厅加载 ${Math.floor(event.loaded / event.total * 100)}%` : '正在加载展厅模型……'; }, error => { console.error(error); status.textContent = '展厅加载失败，请刷新重试。请通过 HTTP 服务打开本试玩。'; });
} catch (error) { console.error(error); status.textContent = '浏览器未能启动 3D 渲染，请换用支持 WebGL 的浏览器。'; }
