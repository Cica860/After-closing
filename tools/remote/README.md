# 远程操控搭档 Mac 的小工具

Claude 通过 SSH 操作搭档那台 Mac（豆包生图、Tripo、Blender）时用的脚本。只用系统自带的 AppleScript / JXA，不在对方电脑上安装任何东西。

**密码不写进仓库**。下面的 `$PW` 由使用者在当次会话里提供。

## 前提（对方电脑上一次性设置）

1. 系统设置 → 通用 → 共享 → 打开「远程登录」
2. 系统设置 → 隐私与安全性 → 「屏幕与系统音频录制」和「辅助功能」里各点 + ，⌘⇧G 输入 `/usr/libexec/sshd-keygen-wrapper` 添加
3. Claude Code 若开着 auto mode，会拦截远程点击：在 `/permissions` 里放行 `Bash(sshpass -p <密码> ssh <用户>@<IP>:*)` 和 `Bash(sshpass -p <密码> scp:*)`

## 部署（每次新会话或对方重启后，/tmp 会被清空）

```bash
sshpass -p "$PW" ssh <用户>@<IP> 'mkdir -p /tmp/ac'
sshpass -p "$PW" scp tools/remote/*.js tools/remote/*.sh <用户>@<IP>:/tmp/ac/
sshpass -p "$PW" ssh <用户>@<IP> 'chmod +x /tmp/ac/*.sh'
```

## 脚本

| 脚本 | 用法 | 说明 |
|---|---|---|
| `ctl.sh` | `click x y` / `text "中文"` / `img 文件.png` / `key return\|esc` / `front` / `shot` | 基础操作。坐标是逻辑坐标（搭档 Mac 为 1710×1107）；`text` 走剪贴板粘贴，中文没问题；`img` 把 PNG 放进剪贴板再粘贴；`front` 把豆包切到前台；`shot` 截屏到 `/tmp/s.png` |
| `click.js` / `scroll.js` | `osascript -l JavaScript click.js x y`、`scroll.js x y 行数` | CoreGraphics 鼠标点击 / 滚轮 |
| `gen.sh` | `WAIT=90 gen.sh "提示词" 图1.png 图2.png` | 豆包：新对话 → 图像生成 → 贴参考图 → 贴提示词 → 发送 → 等待 → 截屏 |
| `follow.sh` | `follow.sh "追加提示词"` | 豆包：在当前对话里用图像生成再来一轮 |
| `dl.sh` | `dl.sh x y` | 豆包：点开对话里 (x,y) 处的图 → 下载 → 拷到 `/tmp/ac/out.img` |

## 截屏查看（在 Claude 这边执行）

```bash
sshpass -p "$PW" ssh <用户>@<IP> 'screencapture -x /tmp/s.png'
sshpass -p "$PW" scp <用户>@<IP>:/tmp/s.png ./r.png
sips -z 1107 1710 r.png   # 缩到逻辑分辨率，图上像素 = 点击坐标
```

## 已知的界面坐标（2026-10-18，界面改版后要重新截图确认）

- 豆包：新对话 (67,184)；图像生成 (573,950)；输入框 (800,906)；发送 (1356,950)；大图下载按钮 (1646,117)
- Tripo Studio（Chrome）：多视图模式 (167,310)；上传格 前 (141,385) 左 (240,385) 右 (141,485) 后 (240,485)；四边面 (133,806)；生成 (190,953)；导出 (1148,960) → 格式下拉 (1147,677) → GLB (1027,608) → 2k (1184,790) → 导出 (1196,892)
- 文件选择框：⌘⇧G → 粘贴路径 → 回车 → 回车
