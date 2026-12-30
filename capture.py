"""Ctrl+Alt+S invokes Windows' own region selector."""

import argparse
import ctypes
import io
import os
import time
from ctypes import wintypes

from PIL import Image, ImageGrab

from main import LIMIT, Card, Course, attach, create, db, index, now, one


def save(data, course=None, target=None, topic="待整理"):
    if len(data) > LIMIT:
        raise ValueError("图片超过 64 MiB")
    content = index("capture.png", data)
    title = "截图 " + now()[:19].replace("T", " ")
    with db(True) as c:
        if target:
            item = one(c, target)
        else:
            if not course:
                row = c.execute(
                    """select id from items where kind='course' and json_extract(body,'$.title')='截图收件箱' and json_extract(body,'$.archived')=0"""
                ).fetchone()
                course = (
                    row[0]
                    if row
                    else create(c, Course(kind="course", title="截图收件箱"), None)[
                        "id"
                    ]
                )
            if one(c, course)["archived"]:
                raise ValueError("课程已归档")
            item = create(
                c,
                Card(kind="mistake", title=title, topic=topic, question=content),
                course,
            )
        attach(c, item["id"], title.replace(":", "-") + ".png", data, content)
        return item


def snip():
    u = ctypes.windll.user32
    initial = u.GetClipboardSequenceNumber()
    os.startfile("ms-screenclip:")
    for _ in range(300):
        time.sleep(0.1)
        if u.GetAsyncKeyState(0x1B) & 0x8000:
            return
        if initial != u.GetClipboardSequenceNumber():
            if not (
                u.IsClipboardFormatAvailable(8) or u.IsClipboardFormatAvailable(17)
            ):
                return
            try:
                im = ImageGrab.grabclipboard()
            except OSError:
                continue
            if isinstance(im, Image.Image):
                buf = io.BytesIO()
                im.save(buf, "PNG")
                return buf.getvalue()
            return


def listen():
    parser = argparse.ArgumentParser()
    parser.add_argument("--topic", default="待整理")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--course")
    group.add_argument("--target", help="将图片直接追加到已有记录")
    args = parser.parse_args()
    if args.course or args.target:
        with db() as c:
            dest = one(c, args.course or args.target)
            if args.course and dest["kind"] != "course":
                parser.error("需要课程 ID")
            print("保存到", dest["title"])
    u = ctypes.windll.user32
    for name, key in [("Ctrl+Alt+S", ord("S")), ("Ctrl+Alt+F8", 119)]:
        if u.RegisterHotKey(None, 1, 0x4003, key):
            break
    else:
        raise SystemExit("Ctrl+Alt+S 和 Ctrl+Alt+F8 均被占用")
    print(f"{name} 选区，Esc 取消。关闭窗口或 Ctrl+C 停止。", flush=True)
    msg = wintypes.MSG()
    try:
        while True:
            if u.PeekMessageW(ctypes.byref(msg), None, 0x312, 0x312, 1):
                try:
                    data = snip()
                    if data:
                        item = save(data, **vars(args))
                        print("已保存", item["title"], item["id"], flush=True)
                    else:
                        print("未保存图片")
                except Exception as exc:
                    print("截图失败", exc)
            time.sleep(0.08)
    finally:
        u.UnregisterHotKey(None, 1)


if __name__ == "__main__":
    listen()
