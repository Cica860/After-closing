/** 仅供独立 H5 预览的最小适配；正式 Cocos 工程仍从 cc 导入。@author xiaming */
export const game = { get canvas() { return document.querySelector<HTMLCanvasElement>('#scene')!; } };
export class Vec3 { constructor(public x = 0, public y = 0, public z = 0) {} }
export class Camera { worldToScreen(_p: Vec3, _out: Vec3): void {} }
export class ImageAsset { nativeUrl = ''; }
export const resources = { load(name: string, _type: typeof ImageAsset, cb: (err: Error | null, asset: ImageAsset) => void) { cb(null, { nativeUrl: `./assets/tongbao/${name.split('/').pop()}.png` }); } };
export const sys = { get localStorage() { return window.localStorage; } };
