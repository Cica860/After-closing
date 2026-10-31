#!/bin/bash
# 本机 Cocos 命令行构建 web-mobile
# 用法: tools/cocos/build.sh [输出目录，默认 game/build/web-mobile]
#   CLEAN=1  先清 library/temp 缓存再构建
#   CC=...   覆盖编辑器路径
# 前提：Cocos Dashboard 已登录（登录过期时命令行构建会丢掉全部资源导入器，把 meta 写成 "*"）
# @author xiaming
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
PROJ="$ROOT/game"
OUT=${1:-$PROJ/build/web-mobile}
START_SCENE=3a7b41b2-0208-4254-8e22-9f7d2ff4042b   # assets/scenes/main.scene
CC=${CC:-/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator}
LOG=${TMPDIR:-/tmp}/ac_build.log

[ "$CLEAN" = 1 ] && rm -rf "$PROJ/library" "$PROJ/temp"
set +e
"$CC" --project "$PROJ" --build "platform=web-mobile;debug=true;startScene=$START_SCENE" > "$LOG" 2>&1
c=$?
set -e
grep -E '^Error' "$LOG" | head -20
# Cocos 构建成功的退出码是 36
if [ $c != 36 ]; then
    echo "构建失败 exit=$c，日志 $LOG"
    tail -30 "$LOG"
    exit 1
fi
# 导入器丢失时构建也会"成功"，这里兜底检查
if grep -q '"importer": "\*"' "$PROJ/assets/scenes/main.scene.meta"; then
    echo "构建失败：场景 meta 被写成 \"*\"，Cocos 大概率没登录。确认 Dashboard 登录后：git checkout game/assets 的 meta，再 CLEAN=1 重试"
    exit 1
fi
if [ "$OUT" != "$PROJ/build/web-mobile" ]; then
    mkdir -p "$OUT"
    rsync -a --delete "$PROJ/build/web-mobile/" "$OUT/"
fi
echo "构建成功，产物: $OUT"
