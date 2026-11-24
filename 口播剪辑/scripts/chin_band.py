# -*- coding: utf-8 -*-
"""全屏段胸前字幕带：逐 0.1 秒量下巴，算出字的上沿最高能到哪（用户 11.24：“字幕不要把人脸挡住，最好是放在胸前”）。

近景口播推近（PUNCH / DRIFT）时下巴会往下走 50–100 像素，凭一帧估的位置不可靠（11.24 估 1300，实际 1370–1444）。
做法：从成片（或 1080 草稿）每 0.1 秒抽一帧，Haar 正脸框底边 + 0.12×框高 ≈ 下巴（11.24 画校准图核对过，略偏保守），
只看 project.ts 里 MODES 的全屏段（跳过切换的前 0.6 秒）。

python chin_band.py --video 草稿_1080.mp4 --motion <motion 目录> --out 工作素材/chin.json [--gap 50]

输出 chin.json：[[秒, 下巴y, 脸框x, 脸框宽], ...]（1080×1920 设计坐标），并打印每段全屏的最低下巴和“字上沿 ≥ 下巴 + gap”。
胸前字幕带 = [最低下巴 + gap, 1720]；两行组合放不下就收字号（小字 66、关键词 ~118），别往上挤。
"""
import argparse
import json
import re
import subprocess

import cv2
import numpy as np


def full_segments(project_ts, duration):
    src = open(project_ts, encoding="utf-8").read()
    body = src[src.index("export const MODES"):]
    body = body[: body.index("];")]
    modes = [(float(t), m) for t, m in re.findall(r"t:\s*(-?[\d.]+),\s*mode:\s*\"(full|pip)\"", body)]
    segs, start = [], None
    for t, m in modes:
        if m == "full" and start is None:
            start = max(0.0, t)
        elif m == "pip" and start is not None:
            segs.append((start, t))
            start = None
    if start is not None:
        segs.append((start, duration))
    return segs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--motion", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--gap", type=float, default=50)
    a = ap.parse_args()
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.video], capture_output=True, text=True).stdout)
    segs = full_segments(a.motion + "/src/project.ts", dur)
    F = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml")
    W, H = 540, 960
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-vf", f"fps=10,scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
    n = len(raw) // (W * H)
    fr = np.frombuffer(raw[: n * W * H], np.uint8).reshape(n, H, W)
    res = []
    for i in range(n):
        t = i / 10
        if not any((s + 0.6 <= t or s == 0) and t <= e - 0.05 for s, e in segs):
            continue
        fs = F.detectMultiScale(fr[i][: int(H * 0.72)], 1.08, 5, minSize=(120, 120))
        if len(fs) == 0:
            continue
        x, y, w, h = max(fs, key=lambda r: r[2] * r[3])
        res.append([round(t, 1), round(float((y + h * 1.12) * 2), 1), int(x * 2), int(w * 2)])
    json.dump(res, open(a.out, "w"), indent=0)
    worst = 0
    for s, e in segs:
        v = [c for t, c, _, _ in res if s <= t <= e]
        if v:
            worst = max(worst, max(v))
            print(f"全屏 {s:6.2f}–{e:6.2f}  最低下巴 {max(v):.0f}  中位 {sorted(v)[len(v) // 2]:.0f}  → 字上沿 ≥ {max(v) + a.gap:.0f}")
    print(f"全片胸前字幕带：上沿 ≥ {worst + a.gap:.0f}，下沿 ≤ 1720")


if __name__ == "__main__":
    main()
