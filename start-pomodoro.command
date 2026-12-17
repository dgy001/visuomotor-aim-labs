#!/usr/bin/env zsh
cd "$(dirname "$0")" || exit 1
python3 pomodoro.py
echo
echo "按回车关闭窗口。"
read
