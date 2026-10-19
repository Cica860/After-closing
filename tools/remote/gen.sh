#!/bin/bash
# 用法: gen.sh "提示词" [图1 图2 ...]  新对话→图像生成→贴图→贴字→发送→等待→截屏
C=/tmp/ac/ctl.sh; t="$1"; shift
$C front; sleep 1; $C click 67 184; sleep 2; $C click 573 950; sleep 1.5; $C click 800 906; sleep 0.5
for f in "$@"; do $C img "$f"; sleep 3; done
$C text "$t"; sleep 1; touch /tmp/ac/mark; $C click 1356 950; sleep ${WAIT:-80}; $C shot
