# 外部素材清单

> 原件不进 git，用脚本重新下载。新增素材必须在这里登记来源和授权。

## 视频（Pixabay，`blender/scripts/fetch_pixabay.py` 下载到 `视频/`，需要环境变量 `PIXABAY_KEY`）

授权：[Pixabay Content License](https://pixabay.com/service/license-summary/)，可商用、免署名；不得把原片单独转售。

| ID | 文件名 | 画面 | 打算的用途 |
|---|---|---|---|
| [42157](https://pixabay.com/videos/id-42157/) | 墨迹洇开_白底 | 白底墨迹洇开 | P5 说明牌字迹晕开；"湮"扩散遮罩 |
| [42151](https://pixabay.com/videos/id-42151/) | 墨花绽开_黑底 | 黑底墨花 | "湮"漫开转场遮罩 |
| [17613](https://pixabay.com/videos/id-17613/) | 墨线爬开 | 墨线从中心爬开 | "湮"爬上文物的纹路 |
| [19427](https://pixabay.com/videos/id-19427/) | 笔刷转场 | 黑白笔刷 | 场景转场 |
| [69066](https://pixabay.com/videos/id-69066/) | 烟雾_黑底 | 灰烟 | 墨雾叠加层 |
| [9552](https://pixabay.com/videos/id-9552/) | 烟带_横向 | 流动烟带 | 贴地墨雾 |
| [335197](https://pixabay.com/videos/id-335197/) | 烟柱_竖版循环 | 竖版烟柱 | P4 通宝从方孔涌出 |
| [3227](https://pixabay.com/videos/id-3227/) | 浮尘_黑底 | 浮尘 | 空气浮尘叠加 |

游戏里不直接播 mp4（Cocos 的 VideoPlayer 在网页上是盖在画布上面的独立层，没法和场景混合）：用 ffmpeg 抽帧拼成序列帧图集，做成叠加 / 遮罩材质循环播放，微信小游戏也能用。

## 3D 扫描（史密森尼 CC0）

见 `art_ref/scans/README.md`。

## 贴图（Poly Haven CC0）

`blender/scripts/fetch_textures.py` 下载到 `blender/textures/`：granite_tile_03、clay_plaster、dark_wood、velour_velvet、metal_plate。

## 音效（Kenney，CC0，已入库 `音效/`）

impact-sounds、interface-sounds、rpg-audio 三个包，各自目录里有 License.txt。序章对应：

| 声音 | 文件 |
|---|---|
| 敲青铜 | impactBell_heavy_*、impactMetal_* |
| 敲树脂（仿品） | impactSoft_*、impactPlate_* |
| 推门 / 锁门 | rpg-audio 的 doorOpen_* / doorClose_* |
| 擦钱币 | scratch_* |
| 名签飞入 / 贴签 / 按入 | select_*、drop_*、click_* |
| 翻卡片 | bookFlip* |
| 湮语失真 | glitch_* |
| 脚步 | footstep_concrete_* |

还缺：空展厅环境音、三段配乐（安静 / 不安 / 舒展）——Pixabay 音乐没有接口，另找或手动下载。

## 道具模型（Poly Haven，CC0）

`blender/scripts/fetch_models.py` 下载到 `blender/models/`（不进 git）：antique_ceramic_vase_01（青花瓶）、brass_vase_01、carved_wooden_plate、tea_set_01、magnifying_glass_01、round_spectacles、desk_lamp_arm_01（染深色）、clipboard、office_notepads、stationery_supplies、chinese_stool。摆放见 `sc1_bake.py` 的"鉴定长桌"一节。
