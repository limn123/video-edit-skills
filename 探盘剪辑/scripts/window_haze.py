# -*- coding: utf-8 -*-
"""窗外打码（自然版）：逐帧跟踪窗户 → 窗框、栏杆这种又黑又长的线保留，玻璃外面的景糊成发白的过曝亮光。
直接处理代理素材，Remotion 用处理后的文件，不再叠 backdrop-filter 模糊块。

python window_haze.py track            # 跟踪 → window_boxes.json（原片秒数 → 框，1080 坐标）
python window_haze.py render [--4k]    # 按框处理代理 → clips/walk2m.mp4 / walk3m.mp4（4K 用 clips4k，框 ×2、按时间插值）
python window_haze.py check            # 每 4 帧画框拼图 → maskchk/track_*.jpg
"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np

ROOT = os.environ.get("WH_ROOT", "./")  # 这条片子的工程目录（里面有 motion/public/），用环境变量 WH_ROOT 指定
PUB = ROOT + "motion/public/"
# 下面是某一条片子的例子，每条按自己的素材重标：(代理, 起, 止, 种子秒, 种子框[x0,y0,x1,y1]) —— 种子框是在 1080×1920 代理上量的窗框外沿
SPANS = [
    ("walk2", 0.40, 7.30, 3.0, [476, 670, 804, 960]),      # 进门看客厅落地窗
    ("walk2", 7.30, 13.30, 10.0, [240, 750, 636, 1110]),   # 回看落地窗
    ("walk2", 34.95, 37.60, 36.6, [396, 580, 680, 1000]),  # 飘窗卧室（门框扫过前）
    ("walk2", 41.50, 44.40, 43.0, [50, 430, 536, 960]),    # 第二间卧室
    ("walk3", 8.90, 13.30, 11.0, [70, 380, 940, 1180]),    # 走向南阳台的玻璃门
]
FPS = 30


def read_frames(path, a, b, scale=1.0):
    cap = cv2.VideoCapture(path)
    i0, i1 = int(round(a * FPS)), int(round(b * FPS))
    cap.set(cv2.CAP_PROP_POS_FRAMES, i0)
    out = []
    for i in range(i0, i1 + 1):
        ok, fr = cap.read()
        if not ok:
            break
        if scale != 1.0:
            fr = cv2.resize(fr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        out.append((i, fr))
    return out


def step(g0, g1, box):
    """box 在 g0 上，用框周围一圈 + 框内的特征点（窗框、墙角）估计到 g1 的相似变换。"""
    h, w = g0.shape
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    m = np.zeros_like(g0)
    ex = [max(0, int(x0 - 0.35 * bw)), max(0, int(y0 - 0.35 * bh)), min(w, int(x1 + 0.35 * bw)), min(h, int(y1 + 0.35 * bh))]
    if ex[2] - ex[0] < 20 or ex[3] - ex[1] < 20:
        m[:] = 255
    else:
        m[ex[1]:ex[3], ex[0]:ex[2]] = 255
    p0 = cv2.goodFeaturesToTrack(g0, 300, 0.01, 5, mask=m)
    if p0 is None or len(p0) < 12:
        p0 = cv2.goodFeaturesToTrack(g0, 400, 0.01, 6)
    p1, st, _ = cv2.calcOpticalFlowPyrLK(g0, g1, p0, None, winSize=(21, 21), maxLevel=3)
    good0, good1 = p0[st == 1], p1[st == 1]
    if len(good0) < 8:
        return box
    M, _ = cv2.estimateAffinePartial2D(good0, good1, method=cv2.RANSAC, ransacReprojThreshold=2.0)
    if M is None:
        return box
    pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], np.float32)
    q = cv2.transform(pts[None], M)[0]
    return [float(q[:, 0].min()), float(q[:, 1].min()), float(q[:, 0].max()), float(q[:, 1].max())]


def track():
    res = []
    for clip, a, b, ts, box in SPANS:
        S = 0.5   # 半分辨率跟踪
        frs = read_frames(PUB + f"clips/{clip}.mp4", a, b, S)
        idx = [i for i, _ in frs]
        g = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for _, f in frs]
        k = idx.index(int(round(ts * FPS)))
        boxes = {k: [v * S for v in box]}
        for j in range(k + 1, len(g)):
            boxes[j] = step(g[j - 1], g[j], boxes[j - 1])
        for j in range(k - 1, -1, -1):
            boxes[j] = step(g[j + 1], g[j], boxes[j + 1])
        keys = [[round(idx[j] / FPS, 4), [round(v / S, 1) for v in boxes[j]]] for j in range(len(g))]
        res.append({"clip": clip, "a": a, "b": b, "keys": keys})
        print(clip, a, b, len(keys))
    json.dump(res, open(ROOT + "window_boxes.json", "w"), indent=0)


def box_at(seg, t):
    ks = seg["keys"]
    if t <= ks[0][0]:
        return ks[0][1]
    for (ta, ba), (tb, bb) in zip(ks, ks[1:]):
        if ta <= t <= tb:
            u = (t - ta) / (tb - ta) if tb > ta else 0
            return [x + (y - x) * u for x, y in zip(ba, bb)]
    return ks[-1][1]


def haze(fr, box, sc, refl=False):
    """box：1080 坐标；sc：画面倍数（4K=2）。refl=True 时顺带把地砖上的窗外倒影也淡掉。"""
    fr = _haze(fr, box, sc, 1.0)
    if refl:
        x0, y0, x1, y1 = box
        fr = _haze(fr, [x0, y1 + 6, x1, y1 + 0.9 * (y1 - y0)], sc, 0.75, mix=0.55)
    return fr


def _haze(fr, box, sc, strength, mix=0.7):
    h, w = fr.shape[:2]
    pad = 12 * sc
    x0, y0, x1, y1 = [int(round(v * sc)) for v in box]
    x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)
    if x1 - x0 < 8 * sc or y1 - y0 < 8 * sc:
        return fr
    m = 40 * sc   # 处理区域外扩一圈，羽化用
    X0, Y0, X1, Y1 = max(0, x0 - m), max(0, y0 - m), min(w, x1 + m), min(h, y1 + m)
    roi = fr[Y0:Y1, X0:X1].astype(np.float32)
    g = cv2.cvtColor(fr[Y0:Y1, X0:X1], cv2.COLOR_BGR2GRAY)
    # 窗框 / 栏杆：暗、而且是长直线（远处楼上的小窗户是短的，会被开运算去掉）
    dark = (g < 95).astype(np.uint8) * 255
    L = int(38 * sc)
    lines = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, L))) | \
        cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (L, 1)))
    lines = cv2.dilate(lines, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    area = np.zeros(g.shape, np.float32)
    area[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = 1.0
    area = cv2.GaussianBlur(area, (0, 0), 9 * sc) * strength            # 框边羽化，不留硬边
    # 手、门框木头、红色装饰：偏红偏暖的像素不动（窗外的楼和天偏灰偏蓝）
    b_, g_, r_ = [roi[..., i] for i in range(3)]
    warm = ((r_ > 95) & (r_ - b_ > 38) & (r_ - g_ > 14)).astype(np.uint8) * 255
    warm = cv2.morphologyEx(warm, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    prot = cv2.dilate(lines | warm, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    keep = cv2.GaussianBlur(prot.astype(np.float32) / 255, (0, 0), 1.2 * sc)
    alpha = np.clip(area * (1 - keep), 0, 1)[..., None]
    bl = cv2.GaussianBlur(roi, (0, 0), 24 * sc)
    white = np.array([250, 250, 248], np.float32)                      # BGR，偏一点暖白，像过曝的天光
    hz = bl * (1 - mix) + white * mix
    out = roi * (1 - alpha) + hz * alpha
    fr = fr.copy()
    fr[Y0:Y1, X0:X1] = np.clip(out, 0, 255).astype(np.uint8)
    return fr


def render(k4=False):
    segs = json.load(open(ROOT + "window_boxes.json"))
    sc = 2 if k4 else 1
    d = "clips4k" if k4 else "clips"
    for clip in ("walk2", "walk3"):
        src = PUB + f"{d}/{clip}.mp4"
        cap = cv2.VideoCapture(src)
        fps = cap.get(cv2.CAP_PROP_FPS)
        w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        enc = ["-c:v", "h264_nvenc", "-cq", "17" if k4 else "18", "-preset", "p5"]
        p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", f"{fps}", "-i", "-",
                              *enc, "-g", "30", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                              PUB + f"{d}/{clip}m.mp4"], stdin=subprocess.PIPE)
        mine = [s for s in segs if s["clip"] == clip]
        i = 0
        while True:
            ok, fr = cap.read()
            if not ok:
                break
            t = i / fps
            for s in mine:
                if s["a"] <= t <= s["b"] + 1e-6:
                    fr = haze(fr, box_at(s, t), sc, refl=(s["clip"] == "walk2" and s["b"] < 14))
            p.stdin.write(fr.tobytes())
            i += 1
        p.stdin.close()
        p.wait()
        print(clip, i, "frames")


def check():
    from PIL import Image, ImageDraw, ImageFont
    segs = json.load(open(ROOT + "window_boxes.json"))
    ft = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
    for n, s in enumerate(segs):
        cells = []
        for t, b in s["keys"][::4]:
            frs = read_frames(PUB + f"clips/{s['clip']}m.mp4", t, t)
            if not frs:
                continue
            im = Image.fromarray(cv2.cvtColor(frs[0][1], cv2.COLOR_BGR2RGB)).resize((216, 384))
            d = ImageDraw.Draw(im)
            d.text((4, 4), f"{t:.2f}", fill="red", font=ft)
            cells.append(im)
        cols = 12
        rows = (len(cells) + cols - 1) // cols
        sh = Image.new("RGB", (cols * 216, rows * 384), "white")
        for i, c in enumerate(cells):
            sh.paste(c, ((i % cols) * 216, (i // cols) * 384))
        sh.save(ROOT + f"maskchk/track_{n}.jpg", quality=85)
        print(n, s["clip"], len(cells))


if __name__ == "__main__":
    {"track": track, "render": lambda: render("--4k" in sys.argv), "check": check}[sys.argv[1]]()
