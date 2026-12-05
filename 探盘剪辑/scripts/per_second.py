# -*- coding: utf-8 -*-
"""每秒一帧 + 帧下写当时的字幕，逐格对“说到哪、画面是不是哪”。
python scripts/per_second.py <成片.mp4> <输出目录> [--cols 10 --rows 4]"""
import argparse, json, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("video"); ap.add_argument("out")
ap.add_argument("--cols", type=int, default=10); ap.add_argument("--rows", type=int, default=4)
a = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(here, "..", "src", "data", "main.json"), encoding="utf-8"))
os.makedirs(a.out, exist_ok=True)
tmp = tempfile.mkdtemp(dir=a.out)
T = int(d["total"])
W, H = 216, 384
ft = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 17)
cells = []
for t in range(T + 1):
    p = os.path.join(tmp, f"{t:04d}.jpg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t + 0.5), "-i", a.video, "-frames:v", "1", "-vf", f"scale={W}:{H}", p])
    if not os.path.exists(p):
        continue
    sub = next((s["text"] for s in d["subs"] if s["t0"] <= t + 0.5 < s["t1"]), "")
    cells.append((t + 0.5, p, sub))
per = a.cols * a.rows
for k in range(0, len(cells), per):
    grp = cells[k:k + per]
    out = Image.new("RGB", (a.cols * W, a.rows * (H + 46)), "white")
    dr = ImageDraw.Draw(out)
    for i, (t, p, sub) in enumerate(grp):
        x, y = (i % a.cols) * W, (i // a.cols) * (H + 46)
        out.paste(Image.open(p), (x, y))
        dr.text((x + 3, y + H + 2), f"{t:.1f}s", font=ft, fill="black")
        dr.text((x + 3, y + H + 22), sub[:12], font=ft, fill=(180, 0, 0))
    out.save(os.path.join(a.out, f"sec_{k // per + 1:02d}.jpg"), quality=82)
print(len(cells), "帧")
