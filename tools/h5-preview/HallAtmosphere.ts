/** H5 大堂氛围：复用项目壁画，保留暗夜层次。@author xiaming */
import * as THREE from 'three';

/** 统一烘焙材质与壁画的色彩响应，保留原贴图中的光照和细节。 */
export function museumSurface(material: THREE.MeshBasicMaterial, saturation: number) {
    material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            float museumLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            diffuseColor.rgb = mix(vec3(museumLuma), diffuseColor.rgb, ${saturation.toFixed(3)});
            diffuseColor.rgb *= vec3(1.0, 0.975, 0.91);
        `);
    };
    material.customProgramCacheKey = () => 'museum-surface-' + saturation;
    return material;
}

export function dressHall(scene: THREE.Scene) {
    scene.fog = new THREE.FogExp2(0x101812, .028);
    const loader = new THREE.TextureLoader();
    const mural = (file: string, position: number[], rotation = 0) => {
        loader.load(`./assets/textures/${file}.jpg`, texture => {
            texture.colorSpace = THREE.SRGBColorSpace;
            const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 2.15), museumSurface(new THREE.MeshBasicMaterial({ map: texture, color: 0x918a76 }), .20));
            panel.position.set(position[0], position[1], position[2]); panel.rotation.y = rotation;
            scene.add(panel);
        }, undefined, error => console.warn('壁画未加载，保留原场景墙面', error));
    };
    mural('mural_far', [2.4, 2.15, -5.855]);
    mural('mural_right', [5.855, 2.15, -1.5], -Math.PI / 2);

    // 壁画作为嵌墙陈设：统一窄边框和下部护墙线，避免图像像一块贴上去的墙纸。
    const trim = new THREE.MeshBasicMaterial({ color: 0x303129 });
    const edge = new THREE.MeshBasicMaterial({ color: 0x5c5948 });
    const inset = (x: number, z: number, rotation: number) => {
        const group = new THREE.Group(); group.position.set(x, 2.15, z); group.rotation.y = rotation;
        const surround = new THREE.Mesh(new THREE.PlaneGeometry(6.12, 2.27), trim); surround.position.z = -.012; group.add(surround);
        const baseLine = new THREE.Mesh(new THREE.PlaneGeometry(6.4, .025), edge); baseLine.position.set(0, -1.44, .005); group.add(baseLine);
        scene.add(group);
    };
    inset(2.4, -5.855, 0); inset(5.855, -1.5, -Math.PI / 2);

    // 柜内暖光照文物，门外冷光只勾轮廓，不把夜景整体照亮。
    const key = new THREE.SpotLight(0xd4c49c, 11, 6, Math.PI / 5, .8, 2);
    key.position.set(1.5, 2.8, .5); key.target.position.set(1.5, .95, -.2);
    scene.add(key, key.target);
    const door = new THREE.PointLight(0x749ca7, 1.8, 4); door.position.set(-3.2, 1.5, -5.2); scene.add(door);

    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d')!;
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(225,192,126,.24)'); gradient.addColorStop(.4, 'rgba(170,157,91,.08)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gradient; g.fillRect(0, 0, 128, 128);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(1.5, .012, .5); scene.add(pool);

    let seed = 124;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const vertices = new Float32Array(120 * 3);
    for (let i = 0; i < vertices.length; i += 3) { vertices[i] = random() * 7 - 3.5; vertices[i + 1] = random() * 2.8 + .3; vertices[i + 2] = random() * 6 - 4; }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    const dust = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xc2c79d, size: .012, transparent: true, opacity: .14, depthWrite: false }));
    scene.add(dust);
    return (time: number) => { dust.position.y = Math.sin(time * .00012) * .04; };
}
