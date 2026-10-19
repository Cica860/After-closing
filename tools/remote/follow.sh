#!/bin/bash
# 用法: follow.sh "追加提示词"  在当前对话里用图像生成追加一轮
C=/tmp/ac/ctl.sh; $C front; $C key esc; sleep 1; $C click 573 950; sleep 1.5; $C click 800 906; sleep 0.5
$C text "$1"; sleep 1; $C click 1356 950; sleep ${WAIT:-80}; $C shot
