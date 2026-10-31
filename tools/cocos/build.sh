#!/bin/bash
# 本地改 game/assets → 同步到开发机 → Cocos 命令行构建 web-mobile → 产物和新生成的 meta 拉回本地
# 用法: SSHPASS=<密码> tools/cocos/build.sh [输出目录，默认 game/build/web-mobile]
# 密码不写进仓库；HOST / REMOTE 可用环境变量覆盖
# @author xiaming
set -e
HOST=${HOST:-liuxiafei@192.168.150.47}
REMOTE=${REMOTE:-'~/Desktop/ai_vibe/After-closing/game'}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${1:-$ROOT/game/build/web-mobile}
START_SCENE=3a7b41b2-0208-4254-8e22-9f7d2ff4042b   # assets/scenes/main.scene
CC=/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator
S="sshpass -e"

$S rsync -a --delete -e ssh "$ROOT/game/assets/" "$HOST:$REMOTE/assets/"
# Cocos 构建成功的退出码是 36
$S ssh "$HOST" "cd $REMOTE && $CC --project \"\$PWD\" --build 'platform=web-mobile;debug=true;startScene=$START_SCENE' > /tmp/ac_build.log 2>&1; c=\$?; grep -E '^Error' /tmp/ac_build.log | head -20; [ \$c = 36 ] && echo 构建成功 || { echo 构建失败 exit=\$c; tail -30 /tmp/ac_build.log; exit 1; }"
# 拉回编辑器新生成的 meta（只补不删）
$S rsync -a --include='*/' --include='*.meta' --exclude='*' -e ssh "$HOST:$REMOTE/assets/" "$ROOT/game/assets/"
mkdir -p "$OUT"
$S rsync -a --delete -e ssh "$HOST:$REMOTE/build/web-mobile/" "$OUT/"
echo "产物: $OUT"
