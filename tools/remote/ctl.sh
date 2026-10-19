#!/bin/bash
# 远端控制工具：click x y | text "中文" | img 文件 | key return/esc | front | shot
export LANG=en_US.UTF-8
case $1 in
  click) osascript -l JavaScript /tmp/ac/click.js $2 $3;;
  text) printf '%s' "$2" | pbcopy; osascript -e 'tell application "System Events" to keystroke "v" using command down';;
  img) osascript -e "set the clipboard to (read (POSIX file \"$2\") as «class PNGf»)"; osascript -e 'tell application "System Events" to keystroke "v" using command down';;
  key) case $2 in return) osascript -e 'tell application "System Events" to key code 36';; esc) osascript -e 'tell application "System Events" to key code 53';; esac;;
  front) osascript -e 'tell application "Doubao" to activate';;
  shot) screencapture -x /tmp/s.png;;
esac
