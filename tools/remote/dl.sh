#!/bin/bash
# 用法: dl.sh x y  点开对话里的图→下载→拷到 /tmp/ac/out.img
C=/tmp/ac/ctl.sh; touch /tmp/ac/mark2; $C click $1 $2; sleep 2; $C click 1646 117; sleep 5; $C key esc
f=$(find ~/Downloads -maxdepth 1 -newer /tmp/ac/mark2 -type f | head -1); cp "$f" /tmp/ac/out.img && echo "$f"
