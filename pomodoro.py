#!/usr/bin/env python3
"""
Local Pomodoro timer for macOS.

It does not rely on Notification Center for the important alert path:
when a session ends, it shows a modal dialog, raises audio volume
temporarily, plays a system sound synchronously, and uses `say`.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import shutil
import signal
import subprocess
import sys
import time


DEFAULT_SOUND = "/System/Library/Sounds/Basso.aiff"
DEFAULT_MESSAGE = "番茄钟时间到，休息一下。"
DEFAULT_ALERT_VOLUME = 75


running = True


def handle_stop(_signum: int, _frame: object) -> None:
    global running
    running = False


def run_quietly(command: list[str]) -> None:
    try:
        subprocess.Popen(
            command,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except OSError:
        pass


def run_sync(command: list[str], timeout: float | None = None) -> bool:
    try:
        result = subprocess.run(
            command,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=timeout,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False

    return result.returncode == 0


def osascript_command(lines: list[str]) -> list[str]:
    command = ["osascript"]
    for line in lines:
        command.extend(["-e", line])
    return command


def notify(title: str, message: str) -> None:
    if shutil.which("osascript") is None:
        return

    script = f'display notification "{escape_osascript(message)}" with title "{escape_osascript(title)}"'
    run_quietly(["osascript", "-e", script])


def modal_alert(title: str, message: str, timeout_seconds: int) -> None:
    if shutil.which("osascript") is None:
        return

    title = escape_osascript(title)
    message = escape_osascript(message)
    timeout_seconds = max(5, timeout_seconds)
    run_quietly(
        osascript_command(
            [
                f'display alert "{title}" message "{message}" as critical '
                f'buttons {{"知道了"}} default button "知道了" giving up after {timeout_seconds}',
            ]
        )
    )


def escape_osascript(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def read_output_settings() -> tuple[int, bool] | None:
    if shutil.which("osascript") is None:
        return None

    try:
        result = subprocess.run(
            osascript_command(
                [
                    "set s to get volume settings",
                    'return (output volume of s as text) & "," & (output muted of s as text)',
                ]
            ),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=3,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None

    if result.returncode != 0:
        return None

    volume_text, _, muted_text = result.stdout.strip().partition(",")
    try:
        volume = int(volume_text)
    except ValueError:
        return None

    return volume, muted_text.strip().lower() == "true"


def set_output_settings(volume: int | None = None, muted: bool | None = None) -> None:
    if shutil.which("osascript") is None:
        return

    lines: list[str] = []
    if volume is not None:
        volume = max(0, min(100, volume))
        lines.append(f"set volume output volume {volume}")
    if muted is not None:
        lines.append("set volume with output muted" if muted else "set volume without output muted")

    if lines:
        run_sync(osascript_command(lines), timeout=3)


def play_alert(sound: str, message: str, repeat_sound: int, use_voice: bool) -> None:
    if shutil.which("afplay") and os.path.exists(sound):
        for _ in range(max(1, repeat_sound)):
            run_sync(["afplay", "-v", "1.0", sound])
            time.sleep(0.2)
    else:
        for _ in range(max(1, repeat_sound)):
            print("\a", end="", flush=True)
            time.sleep(0.35)

    if use_voice and shutil.which("say"):
        run_sync(["say", message])


def format_remaining(seconds: int) -> str:
    minutes, rest = divmod(max(0, seconds), 60)
    return f"{minutes:02d}:{rest:02d}"


def wait_for_session(seconds: int, cycle: int) -> bool:
    started = time.monotonic()
    deadline = started + seconds

    while running:
        remaining = int(round(deadline - time.monotonic()))
        if remaining <= 0:
            return True

        now = dt.datetime.now().strftime("%H:%M:%S")
        print(f"\r第 {cycle} 个番茄钟 | 剩余 {format_remaining(remaining)} | {now}", end="", flush=True)
        time.sleep(min(1, remaining))

    return False


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="本地番茄钟，默认每 25 分钟提醒一次。")
    parser.add_argument("-m", "--minutes", type=float, default=25, help="每轮分钟数，默认 25。")
    parser.add_argument("-c", "--cycles", type=int, default=0, help="运行轮数，0 表示一直运行。")
    parser.add_argument("--message", default=DEFAULT_MESSAGE, help="提醒时语音播报的内容。")
    parser.add_argument("--sound", default=DEFAULT_SOUND, help="提醒声音文件路径。")
    parser.add_argument("--repeat-sound", type=int, default=5, help="声音重复次数，默认 5。")
    parser.add_argument("--force-volume", type=int, default=DEFAULT_ALERT_VOLUME, help="提醒时临时设置输出音量，0 表示不调整，默认 75。")
    parser.add_argument("--dialog-timeout", type=int, default=120, help="弹窗自动关闭秒数，默认 120。")
    parser.add_argument("--no-dialog", action="store_true", help="关闭模态弹窗。")
    parser.add_argument("--no-voice", action="store_true", help="关闭语音播报，只播放声音。")
    parser.add_argument("--no-notification", action="store_true", help="关闭桌面通知。")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.minutes <= 0:
        print("分钟数必须大于 0。", file=sys.stderr)
        return 2

    seconds = int(args.minutes * 60)
    signal.signal(signal.SIGINT, handle_stop)
    signal.signal(signal.SIGTERM, handle_stop)

    print("本地番茄钟已启动。按 Ctrl+C 停止。")
    print("提醒会弹出窗口，并临时拉高音量播放声音/语音，勿扰模式下也能用。")

    cycle = 1
    while running and (args.cycles == 0 or cycle <= args.cycles):
        finished = wait_for_session(seconds, cycle)
        print()
        if not finished:
            break

        title = "番茄钟"
        message = args.message
        print(f"[{dt.datetime.now().strftime('%H:%M:%S')}] {message}")

        original_output = None
        if args.force_volume > 0:
            original_output = read_output_settings()
            if original_output is not None:
                set_output_settings(args.force_volume, muted=False)

        if not args.no_dialog:
            modal_alert(title, message, args.dialog_timeout)
        if not args.no_notification:
            notify(title, message)
        try:
            play_alert(args.sound, message, args.repeat_sound, not args.no_voice)
        finally:
            if original_output is not None:
                original_volume, original_muted = original_output
                set_output_settings(original_volume, original_muted)

        cycle += 1

    print("番茄钟已停止。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
